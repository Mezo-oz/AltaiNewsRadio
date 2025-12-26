import { onRequest } from "firebase-functions/v2/https";
import { logger, getDb, handleCors } from "../context";

import type { IngestionRun } from "../core/types";
import { SOURCE_REGISTRY } from "../sources/sourceRegistry";
import { TELEGRAM_CHANNELS } from "../sources/telegramRegistry";

import {
  ingestFromRSS,
  ingestFromList,
  ingestFromTelegram
} from "../runners";


/**
 * Global health summary - single glance system status
 */
export const systemHealth = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    const db = getDb();
    
    try {
      const now = Date.now();
      const categories = ['wire', 'news', 'analysis', 'telegram'];
      const failingCategories: string[] = [];
      const categoryStatus: Record<string, any> = {};
      
      // Check each category
      for (const category of categories) {
        const snap = await db.ref(`system/ingestion/lastRunByCategory/${category}`).once('value');
        const data = snap.val();
        
        if (!data) {
          failingCategories.push(category);
          categoryStatus[category] = { status: 'never_run', stale: true };
          continue;
        }
        
        const isStale = (now - data.timestamp) > (data.staleAfterMs || 28 * 60 * 60 * 1000);
        const isFailed = data.status === 'failed' || data.status === 'low_coverage';
        
        categoryStatus[category] = {
          status: data.status,
          lastRun: data.timestamp,
          ageHours: Math.round((now - data.timestamp) / (1000 * 60 * 60) * 10) / 10,
          stale: isStale,
          articlesIngested: data.articlesIngested
        };
        
        if (isStale || isFailed) {
          failingCategories.push(category);
        }
      }
      
      // Check tier1 presence in last 24h
      // Use category heartbeats (wire + analysis) since they contain tier1 sources
      // This is more reliable than looking up by source name which has key format issues
      let tier1Present = false;
      
      const wireStatus = categoryStatus['wire'];
      const analysisStatus = categoryStatus['analysis'];
      
      // Wire services (Reuters, AP) are tier1
      if (wireStatus && 
          wireStatus.status === 'success' && 
          !wireStatus.stale && 
          wireStatus.articlesIngested > 0) {
        tier1Present = true;
      }
      
      // Analysis sources (ISW) are tier1
      if (analysisStatus && 
          analysisStatus.status === 'success' && 
          !analysisStatus.stale && 
          analysisStatus.articlesIngested > 0) {
        tier1Present = true;
      }
      
      if (!tier1Present) {
        failingCategories.push('tier1_missing');
      }
      
      // Get last assessment time
      const assessmentSnap = await db.ref('assessmentHistory').limitToLast(1).once('value');
      const lastAssessment = assessmentSnap.val();
      let lastAssessmentTime: number | null = null;
      if (lastAssessment) {
        const firstRegion = Object.values(lastAssessment)[0] as any;
        if (firstRegion) {
          const firstMarket = Object.values(firstRegion)[0] as any;
          if (firstMarket) {
            const assessments = Object.values(firstMarket) as any[];
            if (assessments.length > 0) {
              lastAssessmentTime = assessments[assessments.length - 1]?.timestamp || null;
            }
          }
        }
      }
      
      // Overall health
      const healthy = failingCategories.length === 0;
      
      // Write summary for Pi - Firebase doesn't accept null, so omit if not present
      const summary: Record<string, any> = {
        healthy,
        timestamp: now,
        failingCategories,
        categoryStatus,
        tier1Present
      };
      
      // Only add lastAssessmentTime if it exists
      if (lastAssessmentTime) {
        summary.lastAssessmentTime = lastAssessmentTime;
      }
      
      await db.ref('system/ingestion/healthSummary/latest').set(summary);
      
      res.json(summary);
      
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
);