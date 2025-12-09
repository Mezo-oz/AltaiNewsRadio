/**
 * Drift Monitor - Tracks divergence between AIE assessments and Polymarket
 * 
 * Key metrics:
 * - Current divergence (AIE prob - Polymarket prob)
 * - Historical divergence trend
 * - Anomaly detection (when divergence exceeds threshold)
 * - "Alpha" detection (when AIE was right and market was wrong)
 */

import * as admin from "firebase-admin";
import { onRequest } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions/v2";

const db = admin.firestore();
const rtdb = admin.database();

// Thresholds
const DIVERGENCE_WARNING_THRESHOLD = 0.10; // 10%
const DIVERGENCE_ALERT_THRESHOLD = 0.15;   // 15%
const DIVERGENCE_CRITICAL_THRESHOLD = 0.25; // 25%

interface DriftRecord {
  marketId: string;
  marketQuestion: string;
  timestamp: number;
  aieProb: number;
  polymarketProb: number;
  divergence: number;        // AIE - Polymarket (positive = AIE higher)
  absDivergence: number;     // Absolute value
  severity: "normal" | "warning" | "alert" | "critical";
  aieSource: "deep" | "shallow" | "manual";
  region?: string;
}

interface DriftSummary {
  totalMarkets: number;
  avgDivergence: number;
  maxDivergence: number;
  criticalCount: number;
  alertCount: number;
  warningCount: number;
  normalCount: number;
  topDivergent: DriftRecord[];
  timestamp: number;
}

/**
 * Calculate drift severity level
 */
function getSeverity(absDivergence: number): DriftRecord["severity"] {
  if (absDivergence >= DIVERGENCE_CRITICAL_THRESHOLD) return "critical";
  if (absDivergence >= DIVERGENCE_ALERT_THRESHOLD) return "alert";
  if (absDivergence >= DIVERGENCE_WARNING_THRESHOLD) return "warning";
  return "normal";
}

/**
 * Fetch current AIE assessments from Realtime Database
 */
async function getAIEAssessments(): Promise<Map<string, { prob: number; source: string; region?: string }>> {
  const assessments = new Map();
  
  try {
    // Get deep assessments
    const deepSnap = await rtdb.ref("deepAssessments").once("value");
    const deepData = deepSnap.val() || {};
    
    for (const [marketId, data] of Object.entries(deepData)) {
      const d = data as any;
      if (d.aieProb !== undefined) {
        assessments.set(marketId, {
          prob: d.aieProb / 100, // Convert to 0-1
          source: "deep",
          region: d.region
        });
      }
    }
    
    // Get shallow assessments (fallback if no deep)
    const shallowSnap = await rtdb.ref("shallowAssessments").once("value");
    const shallowData = shallowSnap.val() || {};
    
    for (const [marketId, data] of Object.entries(shallowData)) {
      if (!assessments.has(marketId)) {
        const d = data as any;
        if (d.aieProb !== undefined) {
          assessments.set(marketId, {
            prob: d.aieProb / 100,
            source: "shallow",
            region: d.region
          });
        }
      }
    }
    
    // Get manual assessments (highest priority)
    const manualSnap = await rtdb.ref("manualAssessments").once("value");
    const manualData = manualSnap.val() || {};
    
    for (const [marketId, data] of Object.entries(manualData)) {
      const d = data as any;
      if (d.probability !== undefined) {
        assessments.set(marketId, {
          prob: d.probability / 100,
          source: "manual",
          region: d.region
        });
      }
    }
    
  } catch (e) {
    logger.error("Failed to fetch AIE assessments:", e);
  }
  
  return assessments;
}

/**
 * Fetch current Polymarket prices
 */
async function getPolymarketPrices(): Promise<Map<string, { prob: number; question: string }>> {
  const prices = new Map();
  
  try {
    const snap = await rtdb.ref("polymarket").once("value");
    const data = snap.val() || {};
    
    for (const [marketId, market] of Object.entries(data)) {
      const m = market as any;
      // Get YES token price (represents probability)
      const yesPrice = m.tokens?.find((t: any) => t.outcome === "Yes")?.price;
      if (yesPrice !== undefined) {
        prices.set(marketId, {
          prob: yesPrice,
          question: m.question || "Unknown"
        });
      }
    }
  } catch (e) {
    logger.error("Failed to fetch Polymarket prices:", e);
  }
  
  return prices;
}

/**
 * Calculate drift for all markets
 */
export async function calculateDrift(): Promise<DriftRecord[]> {
  const aieAssessments = await getAIEAssessments();
  const polymarketPrices = await getPolymarketPrices();
  
  const records: DriftRecord[] = [];
  const timestamp = Date.now();
  
  // Find markets that have both AIE and Polymarket data
  for (const [marketId, aie] of aieAssessments) {
    const poly = polymarketPrices.get(marketId);
    if (!poly) continue;
    
    const divergence = aie.prob - poly.prob;
    const absDivergence = Math.abs(divergence);
    
    records.push({
      marketId,
      marketQuestion: poly.question,
      timestamp,
      aieProb: aie.prob,
      polymarketProb: poly.prob,
      divergence,
      absDivergence,
      severity: getSeverity(absDivergence),
      aieSource: aie.source as any,
      region: aie.region
    });
  }
  
  // Sort by absolute divergence (most divergent first)
  records.sort((a, b) => b.absDivergence - a.absDivergence);
  
  return records;
}

/**
 * Generate drift summary
 */
export function summarizeDrift(records: DriftRecord[]): DriftSummary {
  if (records.length === 0) {
    return {
      totalMarkets: 0,
      avgDivergence: 0,
      maxDivergence: 0,
      criticalCount: 0,
      alertCount: 0,
      warningCount: 0,
      normalCount: 0,
      topDivergent: [],
      timestamp: Date.now()
    };
  }
  
  const avgDivergence = records.reduce((sum, r) => sum + r.absDivergence, 0) / records.length;
  const maxDivergence = Math.max(...records.map(r => r.absDivergence));
  
  return {
    totalMarkets: records.length,
    avgDivergence: Math.round(avgDivergence * 1000) / 1000,
    maxDivergence: Math.round(maxDivergence * 1000) / 1000,
    criticalCount: records.filter(r => r.severity === "critical").length,
    alertCount: records.filter(r => r.severity === "alert").length,
    warningCount: records.filter(r => r.severity === "warning").length,
    normalCount: records.filter(r => r.severity === "normal").length,
    topDivergent: records.slice(0, 5), // Top 5 most divergent
    timestamp: Date.now()
  };
}

/**
 * Store drift snapshot for historical tracking
 */
async function storeDriftSnapshot(records: DriftRecord[], summary: DriftSummary): Promise<void> {
  const timestamp = Date.now();
  const dateKey = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  
  try {
    // Store summary in Firestore (for long-term history)
    await db.collection("drift_history").add({
      ...summary,
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    
    // Store current state in Realtime DB (for live dashboard)
    await rtdb.ref("driftMonitor/current").set({
      summary,
      records: records.slice(0, 20), // Top 20 for dashboard
      updatedAt: timestamp
    });
    
    // Store daily snapshot
    await rtdb.ref(`driftMonitor/daily/${dateKey}`).set({
      summary,
      timestamp
    });
    
    logger.info(`Stored drift snapshot: ${records.length} markets, avg divergence ${(summary.avgDivergence * 100).toFixed(1)}%`);
    
  } catch (e) {
    logger.error("Failed to store drift snapshot:", e);
  }
}

/**
 * Check for alpha opportunities (significant divergence that might indicate AIE edge)
 */
export function detectAlphaOpportunities(records: DriftRecord[]): DriftRecord[] {
  // Alpha = significant divergence where AIE might be right
  // Look for markets where:
  // 1. Divergence > 10%
  // 2. AIE has deep assessment (higher confidence)
  
  return records.filter(r => 
    r.absDivergence >= DIVERGENCE_WARNING_THRESHOLD &&
    r.aieSource === "deep"
  );
}

// ============================================================
// CLOUD FUNCTIONS
// ============================================================

/**
 * Scheduled drift check - runs every 6 hours
 */
export const scheduledDriftCheck = onSchedule({
  schedule: "every 6 hours",
  timeoutSeconds: 120,
  memory: "256MiB"
}, async () => {
  logger.info("Running scheduled drift check");
  
  const records = await calculateDrift();
  const summary = summarizeDrift(records);
  
  await storeDriftSnapshot(records, summary);
  
  // Log alerts
  if (summary.criticalCount > 0) {
    logger.warn(`DRIFT ALERT: ${summary.criticalCount} markets with critical divergence (>25%)`);
  }
  
  const alpha = detectAlphaOpportunities(records);
  if (alpha.length > 0) {
    logger.info(`Potential alpha opportunities: ${alpha.length} markets with significant AIE divergence`);
  }
});

/**
 * Manual drift check endpoint
 */
export const checkAIEPolymarketDrift = onRequest({
  timeoutSeconds: 60,
  memory: "256MiB",
  cors: true
}, async (req, res) => {
  try {
    const records = await calculateDrift();
    const summary = summarizeDrift(records);
    
    // Optionally store snapshot
    if (req.query.store === "true") {
      await storeDriftSnapshot(records, summary);
    }
    
    // Format response
    const response = {
      success: true,
      summary: {
        totalMarkets: summary.totalMarkets,
        avgDivergence: `${(summary.avgDivergence * 100).toFixed(1)}%`,
        maxDivergence: `${(summary.maxDivergence * 100).toFixed(1)}%`,
        byStatus: {
          critical: summary.criticalCount,
          alert: summary.alertCount,
          warning: summary.warningCount,
          normal: summary.normalCount
        }
      },
      topDivergent: summary.topDivergent.map(r => ({
        market: r.marketQuestion.substring(0, 60) + (r.marketQuestion.length > 60 ? "..." : ""),
        aie: `${(r.aieProb * 100).toFixed(1)}%`,
        polymarket: `${(r.polymarketProb * 100).toFixed(1)}%`,
        divergence: `${r.divergence > 0 ? "+" : ""}${(r.divergence * 100).toFixed(1)}%`,
        severity: r.severity,
        source: r.aieSource
      })),
      alphaOpportunities: detectAlphaOpportunities(records).length,
      timestamp: new Date().toISOString()
    };
    
    res.json(response);
    
  } catch (e: any) {
    logger.error("Drift check failed:", e);
    res.status(500).json({ 
      success: false, 
      error: e.message 
    });
  }
});

/**
 * Get drift history
 */
export const getDriftHistory = onRequest({
  timeoutSeconds: 30,
  memory: "256MiB",
  cors: true
}, async (req, res) => {
  try {
    const days = parseInt(req.query.days as string) || 7;
    const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
    
    const snap = await db.collection("drift_history")
      .where("timestamp", ">=", cutoff)
      .orderBy("timestamp", "desc")
      .limit(100)
      .get();
    
    const history = snap.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
    
    res.json({
      success: true,
      days,
      records: history.length,
      history
    });
    
  } catch (e: any) {
    logger.error("Failed to get drift history:", e);
    res.status(500).json({ 
      success: false, 
      error: e.message 
    });
  }
});

/**
 * Get current drift state (for dashboard)
 */
export const getCurrentDrift = onRequest({
  timeoutSeconds: 30,
  memory: "128MiB",
  cors: true
}, async (req, res) => {
  try {
    const snap = await rtdb.ref("driftMonitor/current").once("value");
    const data = snap.val();
    
    if (!data) {
      // No cached data, calculate fresh
      const records = await calculateDrift();
      const summary = summarizeDrift(records);
      
      res.json({
        success: true,
        fresh: true,
        summary,
        records: records.slice(0, 20)
      });
    } else {
      res.json({
        success: true,
        fresh: false,
        ...data
      });
    }
    
  } catch (e: any) {
    logger.error("Failed to get current drift:", e);
    res.status(500).json({ 
      success: false, 
      error: e.message 
    });
  }
});
