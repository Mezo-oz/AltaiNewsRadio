"use strict";
/**
 * Auto-Update World Model Orchestrator
 * Main Cloud Function that monitors world events and updates structured data
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkDataIntegrity = exports.getUpdateHistory = exports.reviewPatchBatch = exports.getPendingPatches = exports.manualUpdateCheck = exports.autoUpdateWorldModel = void 0;
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
// DO NOT import from 'express' - causes type conflicts with firebase-functions
// import { Response } from 'express';  // ← REMOVED
const params_1 = require("firebase-functions/params");
const admin = __importStar(require("firebase-admin"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const news_fetcher_1 = require("./news-fetcher");
const change_detector_1 = require("./change-detector");
const patch_utils_1 = require("./patch-utils");
const schemas_1 = require("./schemas");
// ============================================================================
// SECRETS
// ============================================================================
const openaiApiKey = (0, params_1.defineSecret)('OPENAI_API_KEY');
const newsApiKey = (0, params_1.defineSecret)('NEWS_API_KEY');
const bingApiKey = (0, params_1.defineSecret)('BING_API_KEY');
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
function loadRegionData(region) {
    try {
        const actors = JSON.parse(fs.readFileSync(path.join(DATA_BASE_PATH, 'actors', `${region}.json`), 'utf-8'));
        const indicators = JSON.parse(fs.readFileSync(path.join(DATA_BASE_PATH, 'indicators', `${region}.json`), 'utf-8'));
        const timelines = JSON.parse(fs.readFileSync(path.join(DATA_BASE_PATH, 'timelines', `${region}.json`), 'utf-8'));
        const scenarios = JSON.parse(fs.readFileSync(path.join(DATA_BASE_PATH, 'scenarios', `${region}.json`), 'utf-8'));
        return { actors, indicators, timelines, scenarios };
    }
    catch (error) {
        console.error(`Error loading data for region ${region}:`, error);
        return null;
    }
}
/**
 * Load a specific data file
 */
function loadDataFile(filePath) {
    try {
        const fullPath = path.join(DATA_BASE_PATH, filePath);
        return JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
    }
    catch (error) {
        console.error(`Error loading file ${filePath}:`, error);
        return null;
    }
}
/**
 * Save a data file
 */
function saveDataFile(filePath, data) {
    try {
        const fullPath = path.join(DATA_BASE_PATH, filePath);
        fs.writeFileSync(fullPath, JSON.stringify(data, null, 2), 'utf-8');
        return true;
    }
    catch (error) {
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
async function applyApprovedPatches(patches, region) {
    var _a, _b;
    const applied = [];
    const failed = [];
    // Group patches by file
    const patchesByFile = new Map();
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
        await (0, patch_utils_1.archiveVersion)(region, fileType, data);
        // Apply each patch
        for (const patch of filePatches) {
            const result = (0, patch_utils_1.applyPatch)(data, patch);
            if (result.success) {
                // Validate the modified data
                const validation = (0, schemas_1.validateData)(filePath, data);
                if (validation.valid) {
                    applied.push(patch);
                    await (0, patch_utils_1.logUpdate)(patch, region, 'applied');
                }
                else {
                    failed.push({
                        patch,
                        error: `Validation failed: ${(_a = validation.errors) === null || _a === void 0 ? void 0 : _a.join(', ')}`
                    });
                    await (0, patch_utils_1.logUpdate)(patch, region, 'rejected', (_b = validation.errors) === null || _b === void 0 ? void 0 : _b.join(', '));
                }
            }
            else {
                failed.push({ patch, error: result.error || 'Unknown error' });
                await (0, patch_utils_1.logUpdate)(patch, region, 'rejected', result.error);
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
exports.autoUpdateWorldModel = (0, scheduler_1.onSchedule)({
    schedule: 'every 3 hours',
    timeoutSeconds: 540,
    memory: '1GiB',
    secrets: [openaiApiKey, newsApiKey, bingApiKey],
}, async (event) => {
    const apiKey = openaiApiKey.value();
    const newsKey = newsApiKey.value();
    const bingKey = bingApiKey.value();
    if (!apiKey) {
        console.error('OPENAI_API_KEY not configured');
        return;
    }
    const results = [];
    for (const region of REGIONS) {
        console.log(`\n=== Processing region: ${region} ===`);
        try {
            // Step 1: Fetch news
            const news = await (0, news_fetcher_1.fetchAllNews)(region, {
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
            const patchBatch = await (0, change_detector_1.runChangeDetectionPipeline)(region, news, currentData, apiKey, {
                requireHighConfidence: false, // Allow medium confidence for review
                autoApply: false, // Require review for all changes
            });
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
                await (0, patch_utils_1.savePendingPatchBatch)(Object.assign(Object.assign({}, patchBatch), { patches: reviewPatches }));
            }
            results.push({
                region,
                newsCount: news.length,
                patchesDetected: patchBatch.patches.length,
                patchesApproved: appliedCount,
                patchesNeedReview: reviewPatches.length,
                errors: [],
            });
        }
        catch (error) {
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
});
// ============================================================================
// MANUAL TRIGGER FUNCTION
// ============================================================================
/**
 * HTTP function to manually trigger update check for a region
 */
exports.manualUpdateCheck = (0, https_1.onRequest)({
    timeoutSeconds: 300,
    memory: '512MiB',
    secrets: [openaiApiKey, newsApiKey, bingApiKey],
}, async (req, res) => {
    const region = req.query.region;
    const hours = parseInt(req.query.hours) || 24;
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
        const news = await (0, news_fetcher_1.fetchAllNews)(region, {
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
        const patchBatch = await (0, change_detector_1.runChangeDetectionPipeline)(region, news, currentData, apiKey, { autoApply: false });
        // Save for review if any patches
        if (patchBatch.patches.length > 0) {
            const batchId = await (0, patch_utils_1.savePendingPatchBatch)(patchBatch);
            res.json({
                region,
                newsCount: news.length,
                patches: patchBatch.patches,
                batchId,
                message: `Found ${patchBatch.patches.length} potential updates. Review at /admin/patches/${batchId}`,
            });
        }
        else {
            res.json({
                region,
                newsCount: news.length,
                patches: [],
                message: 'No updates detected',
            });
        }
    }
    catch (error) {
        console.error('Manual update check error:', error);
        res.status(500).json({ error: String(error) });
    }
});
// ============================================================================
// REVIEW & APPLY FUNCTIONS
// ============================================================================
/**
 * HTTP function to get pending patches for review
 */
exports.getPendingPatches = (0, https_1.onRequest)(async (req, res) => {
    const region = req.query.region;
    const db = admin.firestore();
    let query = db.collection('pending_patches').where('status', '==', 'pending');
    if (region) {
        query = query.where('region', '==', region);
    }
    const snapshot = await query.orderBy('createdAt', 'desc').limit(50).get();
    const batches = snapshot.docs.map(doc => (Object.assign({ batchId: doc.id }, doc.data())));
    res.json({ batches });
});
/**
 * HTTP function to approve or reject a patch batch
 */
exports.reviewPatchBatch = (0, https_1.onRequest)(async (req, res) => {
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
    const batch = batchDoc.data();
    if (approved) {
        // Apply selected patches (or all if none specified)
        const patchesToApply = selectedPatches
            ? batch.patches.filter((_, i) => selectedPatches.includes(i))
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
    }
    else {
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
exports.getUpdateHistory = (0, https_1.onRequest)(async (req, res) => {
    const region = req.query.region;
    const limit = parseInt(req.query.limit) || 50;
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
const integrity_check_1 = require("./integrity-check");
/**
 * HTTP function to run integrity check on structured data
 */
exports.checkDataIntegrity = (0, https_1.onRequest)(async (req, res) => {
    try {
        const report = (0, integrity_check_1.runIntegrityCheck)(DATA_BASE_PATH);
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
    }
    catch (error) {
        res.status(500).json({ error: String(error) });
    }
});
//# sourceMappingURL=orchestrator.js.map