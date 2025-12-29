/**
 * Auto-Update World Model Orchestrator
 * Main Cloud Function that monitors world events and updates structured data
 */

import { onSchedule, ScheduledEvent } from 'firebase-functions/v2/scheduler';
import { onRequest } from 'firebase-functions/v2/https';
// DO NOT import from 'express' - causes type conflicts with firebase-functions
// import { Response } from 'express';  // ← REMOVED
import { defineSecret } from 'firebase-functions/params';
import * as admin from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';

import { fetchAllNews, NewsItem } from './news-fetcher';
import { runChangeDetectionPipeline } from './change-detector';
import { 
  PatchBatch, 
  PatchOperation, 
  applyPatch, 
  archiveVersion, 
  logUpdate,
  savePendingPatchBatch,
} from './patch-utils';
import { validateData } from './schemas';

// ============================================================================
// SECRETS
// ============================================================================

const openaiApiKey = defineSecret('OPENAI_API_KEY');
const newsApiKey = defineSecret('NEWS_API_KEY');
const bingApiKey = defineSecret('BING_API_KEY');

// ============================================================================
// CONFIGURATION
// ============================================================================

const REGIONS = [
  'russia',
  'ukraine',
  'china',
  'taiwan',
  'iran',
  'israel',
  'gaza',
  'yemen',
  'venezuela',
  'indiapak',
  'thailand_cambodia',
];

const DATA_BASE_PATH = path.join(__dirname, '../../data');

// ============================================================================
// DATA LOADING
// ============================================================================

/**
 * Load current structured data for a region
 */
function loadRegionData(region: string): {
  actors: any;
  indicators: any;
  timelines: any;
  scenarios: any;
} | null {
  try {
    const actors = JSON.parse(
      fs.readFileSync(path.join(DATA_BASE_PATH, 'actors', `${region}.json`), 'utf-8')
    );
    const indicators = JSON.parse(
      fs.readFileSync(path.join(DATA_BASE_PATH, 'indicators', `${region}.json`), 'utf-8')
    );
    const timelines = JSON.parse(
      fs.readFileSync(path.join(DATA_BASE_PATH, 'timelines', `${region}.json`), 'utf-8')
    );
    const scenarios = JSON.parse(
      fs.readFileSync(path.join(DATA_BASE_PATH, 'scenarios', `${region}.json`), 'utf-8')
    );
    
    return { actors, indicators, timelines, scenarios };
  } catch (error) {
    console.error(`Error loading data for region ${region}:`, error);
    return null;
  }
}

/**
 * Load a specific data file
 */
function loadDataFile(filePath: string): any | null {
  try {
    const fullPath = path.join(DATA_BASE_PATH, filePath);
    return JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
  } catch (error) {
    console.error(`Error loading file ${filePath}:`, error);
    return null;
  }
}

/**
 * Save a data file
 */
function saveDataFile(filePath: string, data: any): boolean {
  try {
    const fullPath = path.join(DATA_BASE_PATH, filePath);
    fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (error) {
    console.error(`Error saving file ${filePath}:`, error);
    return false;
  }
}

// ============================================================================
// PATCH APPLICATION
// ============================================================================

/**
 * Apply approved patches to data files
 */
async function applyApprovedPatches(
  patches: PatchOperation[],
  region: string
): Promise<{
  applied: PatchOperation[];
  failed: { patch: PatchOperation; error: string }[];
}> {
  const applied: PatchOperation[] = [];
  const failed: { patch: PatchOperation; error: string }[] = [];
  
  // Group patches by file
  const patchesByFile = new Map<string, PatchOperation[]>();
  for (const patch of patches) {
    const existing = patchesByFile.get(patch.file) || [];
    existing.push(patch);
    patchesByFile.set(patch.file, existing);
  }
  
  // Apply patches file by file
  for (const [filePath, filePatches] of patchesByFile) {
    // Load current data
    const data = loadDataFile(filePath);
    if (!data) {
      for (const patch of filePatches) {
        failed.push({ patch, error: `Could not load file: ${filePath}` });
      }
      continue;
    }
    
    // Archive before changes
    const fileType = filePath.split('/')[0]; // actors, indicators, etc.
    await archiveVersion(region, fileType, data);
    
    // Apply each patch
    for (const patch of filePatches) {
      const result = applyPatch(data, patch);
      
      if (result.success) {
        // Validate the modified data
        const validation = validateData(filePath, data);
        
        if (validation.valid) {
          applied.push(patch);
          await logUpdate(patch, region, 'applied');
        } else {
          failed.push({ 
            patch, 
            error: `Validation failed: ${validation.errors?.join(', ')}` 
          });
          await logUpdate(patch, region, 'rejected', validation.errors?.join(', '));
        }
      } else {
        failed.push({ patch, error: result.error || 'Unknown error' });
        await logUpdate(patch, region, 'rejected', result.error);
      }
    }
    
    // Save the modified file if any patches were applied
    if (applied.some(p => p.file === filePath)) {
      saveDataFile(filePath, data);
    }
  }
  
  return { applied, failed };
}

// ============================================================================
// SCHEDULED UPDATE FUNCTION
// ============================================================================

/**
 * Scheduled function to check for world updates every 3 hours
 */
export const autoUpdateWorldModel = onSchedule(
  {
    schedule: 'every 3 hours',
    timeoutSeconds: 540,
    memory: '1GiB',
    secrets: [openaiApiKey, newsApiKey, bingApiKey],
  },
  async (event: ScheduledEvent) => {
    const apiKey = openaiApiKey.value();
    const newsKey = newsApiKey.value();
    const bingKey = bingApiKey.value();
    
    if (!apiKey) {
      console.error('OPENAI_API_KEY not configured');
      return;
    }
    
    const results: {
      region: string;
      newsCount: number;
      patchesDetected: number;
      patchesApproved: number;
      patchesNeedReview: number;
      errors: string[];
    }[] = [];
    
    for (const region of REGIONS) {
      console.log(`\n=== Processing region: ${region} ===`);
      
      try {
        // Step 1: Fetch news
        const news = await fetchAllNews(region, {
          newsApiKey: newsKey,
          bingApiKey: bingKey,
          hours: 24, // Last 24 hours
        });
        
        if (news.length === 0) {
          console.log(`No significant news found for ${region}`);
          results.push({
            region,
            newsCount: 0,
            patchesDetected: 0,
            patchesApproved: 0,
            patchesNeedReview: 0,
            errors: [],
          });
          continue;
        }
        
        // Step 2: Load current data
        const currentData = loadRegionData(region);
        if (!currentData) {
          results.push({
            region,
            newsCount: news.length,
            patchesDetected: 0,
            patchesApproved: 0,
            patchesNeedReview: 0,
            errors: ['Failed to load region data'],
          });
          continue;
        }
        
        // Step 3: Run change detection pipeline
        const patchBatch = await runChangeDetectionPipeline(
          region,
          news,
          currentData,
          apiKey,
          {
            requireHighConfidence: false, // Allow medium confidence for review
            autoApply: false, // Require review for all changes
          }
        );
        
        // Step 4: Handle patches based on confidence
        const highConfidencePatches = patchBatch.patches.filter(p => p.confidence === 'high');
        const reviewPatches = patchBatch.patches.filter(p => p.confidence !== 'high');
        
        // Auto-apply high confidence patches
        let appliedCount = 0;
        if (highConfidencePatches.length > 0) {
          const { applied } = await applyApprovedPatches(highConfidencePatches, region);
          appliedCount = applied.length;
        }
        
        // Save medium/low confidence patches for review
        if (reviewPatches.length > 0) {
          await savePendingPatchBatch({
            ...patchBatch,
            patches: reviewPatches,
          });
        }
        
        results.push({
          region,
          newsCount: news.length,
          patchesDetected: patchBatch.patches.length,
          patchesApproved: appliedCount,
          patchesNeedReview: reviewPatches.length,
          errors: [],
        });
        
      } catch (error) {
        console.error(`Error processing region ${region}:`, error);
        results.push({
          region,
          newsCount: 0,
          patchesDetected: 0,
          patchesApproved: 0,
          patchesNeedReview: 0,
          errors: [String(error)],
        });
      }
    }
    
    // Log summary
    console.log('\n=== AUTO-UPDATE SUMMARY ===');
    for (const result of results) {
      console.log(`${result.region}: ${result.newsCount} news, ${result.patchesDetected} patches detected, ${result.patchesApproved} applied, ${result.patchesNeedReview} need review`);
    }
    
    // Store run summary in Firestore
    const db = admin.firestore();
    await db.collection('auto_update_runs').add({
      timestamp: new Date().toISOString(),
      results,
      totalPatchesApplied: results.reduce((sum, r) => sum + r.patchesApproved, 0),
      totalPatchesNeedReview: results.reduce((sum, r) => sum + r.patchesNeedReview, 0),
    });
  }
);

// ============================================================================
// MANUAL TRIGGER FUNCTION
// ============================================================================

/**
 * HTTP function to manually trigger update check for a region
 */
export const manualUpdateCheck = onRequest(
  {
    timeoutSeconds: 300,
    memory: '512MiB',
    secrets: [openaiApiKey, newsApiKey, bingApiKey],
  },
  async (req: any, res: any) => {
    const region = req.query.region as string;
    const hours = parseInt(req.query.hours as string) || 24;
    
    if (!region || !REGIONS.includes(region)) {
      res.status(400).json({ 
        error: 'Invalid region', 
        validRegions: REGIONS 
      });
      return;
    }
    
    const apiKey = openaiApiKey.value();
    if (!apiKey) {
      res.status(500).json({ error: 'OPENAI_API_KEY not configured' });
      return;
    }
    
    try {
      // Fetch news
      const news = await fetchAllNews(region, {
        newsApiKey: newsApiKey.value(),
        bingApiKey: bingApiKey.value(),
        hours,
      });
      
      // Load current data
      const currentData = loadRegionData(region);
      if (!currentData) {
        res.status(500).json({ error: 'Failed to load region data' });
        return;
      }
      
      // Run detection
      const patchBatch = await runChangeDetectionPipeline(
        region,
        news,
        currentData,
        apiKey,
        { autoApply: false }
      );
      
      // Save for review if any patches
      if (patchBatch.patches.length > 0) {
        const batchId = await savePendingPatchBatch(patchBatch);
        res.json({
          region,
          newsCount: news.length,
          patches: patchBatch.patches,
          batchId,
          message: `Found ${patchBatch.patches.length} potential updates. Review at /admin/patches/${batchId}`,
        });
      } else {
        res.json({
          region,
          newsCount: news.length,
          patches: [],
          message: 'No updates detected',
        });
      }
      
    } catch (error) {
      console.error('Manual update check error:', error);
      res.status(500).json({ error: String(error) });
    }
  }
);

// ============================================================================
// REVIEW & APPLY FUNCTIONS
// ============================================================================

/**
 * HTTP function to get pending patches for review
 */
export const getPendingPatches = onRequest(async (req: any, res: any) => {
  const region = req.query.region as string;
  
  const db = admin.firestore();
  let query = db.collection('pending_patches').where('status', '==', 'pending');
  
  if (region) {
    query = query.where('region', '==', region);
  }
  
  const snapshot = await query.orderBy('createdAt', 'desc').limit(50).get();
  
  const batches = snapshot.docs.map(doc => ({
    batchId: doc.id,
    ...doc.data(),
  }));
  
  res.json({ batches });
});

/**
 * HTTP function to approve or reject a patch batch
 */
export const reviewPatchBatch = onRequest(async (req: any, res: any) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  
  const { batchId, approved, reviewedBy, selectedPatches } = req.body;
  
  if (!batchId || approved === undefined || !reviewedBy) {
    res.status(400).json({ error: 'Missing required fields' });
    return;
  }
  
  const db = admin.firestore();
  const batchDoc = await db.collection('pending_patches').doc(batchId).get();
  
  if (!batchDoc.exists) {
    res.status(404).json({ error: 'Batch not found' });
    return;
  }
  
  const batch = batchDoc.data() as PatchBatch & { batchId: string };
  
  if (approved) {
    // Apply selected patches (or all if none specified)
    const patchesToApply = selectedPatches 
      ? batch.patches.filter((_: any, i: number) => selectedPatches.includes(i))
      : batch.patches;
    
    const { applied, failed } = await applyApprovedPatches(patchesToApply, batch.region);
    
    // Update batch status
    await db.collection('pending_patches').doc(batchId).update({
      status: 'approved',
      reviewedBy,
      reviewedAt: new Date().toISOString(),
      appliedCount: applied.length,
      failedCount: failed.length,
    });
    
    res.json({
      message: 'Patches applied',
      applied: applied.length,
      failed: failed.length,
      failedDetails: failed,
    });
  } else {
    // Reject the batch
    await db.collection('pending_patches').doc(batchId).update({
      status: 'rejected',
      reviewedBy,
      reviewedAt: new Date().toISOString(),
    });
    
    res.json({ message: 'Batch rejected' });
  }
});

// ============================================================================
// UPDATE HISTORY FUNCTION
// ============================================================================

/**
 * HTTP function to get update history
 */
export const getUpdateHistory = onRequest(async (req: any, res: any) => {
  const region = req.query.region as string;
  const limit = parseInt(req.query.limit as string) || 50;
  
  const db = admin.firestore();
  let query = db.collection('update_logs').orderBy('timestamp', 'desc').limit(limit);
  
  if (region) {
    query = query.where('region', '==', region);
  }
  
  const snapshot = await query.get();
  
  const logs = snapshot.docs.map(doc => doc.data());
  
  res.json({ logs });
});

// ============================================================================
// INTEGRITY CHECK FUNCTION
// ============================================================================

import { runIntegrityCheck } from './integrity-check';

/**
 * HTTP function to run integrity check on structured data
 */
export const checkDataIntegrity = onRequest(async (req: any, res: any) => {
  try {
    const report = runIntegrityCheck(DATA_BASE_PATH);
    
    res.json({
      valid: report.overallValid,
      summary: {
        totalFiles: report.totalFiles,
        validFiles: report.validFiles,
        invalidFiles: report.invalidFiles,
        errors: report.totalErrors,
        warnings: report.totalWarnings,
      },
      byType: report.summary,
      details: report.results.filter(r => r.errors.length > 0 || r.warnings.length > 0),
    });
  } catch (error) {
    res.status(500).json({ error: String(error) });
  }
});