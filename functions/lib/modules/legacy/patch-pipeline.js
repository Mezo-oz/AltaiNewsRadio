"use strict";
/**
 * World Model Patch Pipeline
 *
 * Manages changes to world model JSONs (actors, indicators, timelines, scenarios)
 * with human-in-the-loop approval and full traceability.
 *
 * Flow:
 * 1. Intel or LLM proposes a patch (e.g., "election result changed")
 * 2. Patch stored in /worldModelPatches/pending/{patchId}
 * 3. Admin reviews and approves/rejects
 * 4. On approve: patch applied, moved to /applied, old version archived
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
exports.worldModelEndpoint = exports.proposePatchesEndpoint = exports.getPatchHistoryEndpoint = exports.rollbackPatchEndpoint = exports.rejectPatchEndpoint = exports.approvePatchEndpoint = exports.getPendingPatchesEndpoint = exports.createPatchEndpoint = void 0;
exports.createPatch = createPatch;
exports.getPendingPatches = getPendingPatches;
exports.approvePatch = approvePatch;
exports.rejectPatch = rejectPatch;
exports.rollbackPatch = rollbackPatch;
exports.getPatchHistory = getPatchHistory;
exports.proposePatches = proposePatches;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
// Secrets
const OPENAI_API_KEY = (0, params_1.defineSecret)('OPENAI_API_KEY');
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// Get Firestore instance
function getFirestore() {
    const { getFirestore: getFs } = require('firebase-admin/firestore');
    return getFs(admin.app(), 'anrai');
}
// CORS helper
function setCorsHeaders(req, res) {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}
// ============================================================================
// DOT-PROP UTILITIES (simple implementation)
// ============================================================================
function getByPath(obj, path) {
    return path.split('.').reduce((o, key) => (o && o[key] !== undefined) ? o[key] : undefined, obj);
}
function setByPath(obj, path, value) {
    const keys = path.split('.');
    const lastKey = keys.pop();
    const target = keys.reduce((o, key) => {
        if (o[key] === undefined)
            o[key] = {};
        return o[key];
    }, obj);
    target[lastKey] = value;
}
function deleteByPath(obj, path) {
    const keys = path.split('.');
    const lastKey = keys.pop();
    const target = keys.reduce((o, key) => o && o[key], obj);
    if (target)
        delete target[lastKey];
}
// ============================================================================
// PATCH OPERATIONS
// ============================================================================
/**
 * Create a new patch proposal
 */
async function createPatch(proposal, proposedBy, userId) {
    var _a;
    const db = getFirestore();
    // Get current value from world model
    const worldModelDoc = await db
        .collection('worldModels')
        .doc(proposal.region)
        .collection('files')
        .doc(proposal.file)
        .get();
    const currentData = worldModelDoc.exists ? (_a = worldModelDoc.data()) === null || _a === void 0 ? void 0 : _a.data : {};
    const oldValue = getByPath(currentData, proposal.path);
    const patch = {
        id: `patch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        region: proposal.region,
        file: proposal.file,
        path: proposal.path,
        op: proposal.op,
        oldValue,
        newValue: proposal.newValue,
        reason: proposal.reason,
        sourcePacketIds: proposal.sourcePacketIds || [],
        sourceUrls: proposal.sourceUrls || [],
        proposedBy,
        proposedByUserId: userId,
        priority: proposal.priority,
        status: 'pending',
        createdAt: new Date().toISOString()
    };
    // Store in pending
    await db.collection('worldModelPatches').doc('pending').collection('patches').doc(patch.id).set(patch);
    firebase_functions_1.logger.info(`Created patch ${patch.id} for ${proposal.region}/${proposal.file}:${proposal.path}`);
    return patch;
}
/**
 * Get all pending patches
 */
async function getPendingPatches(region, priority) {
    const db = getFirestore();
    let query = db
        .collection('worldModelPatches')
        .doc('pending')
        .collection('patches')
        .orderBy('createdAt', 'desc');
    if (region) {
        query = query.where('region', '==', region);
    }
    if (priority) {
        query = query.where('priority', '==', priority);
    }
    const snapshot = await query.limit(100).get();
    const patches = [];
    snapshot.forEach(doc => patches.push(doc.data()));
    return patches;
}
/**
 * Approve a patch
 */
async function approvePatch(patchId, reviewerId, notes) {
    var _a, _b;
    const db = getFirestore();
    // Get the patch
    const patchRef = db.collection('worldModelPatches').doc('pending').collection('patches').doc(patchId);
    const patchDoc = await patchRef.get();
    if (!patchDoc.exists) {
        return { success: false, error: 'Patch not found' };
    }
    const patch = patchDoc.data();
    // Get current world model
    const wmRef = db.collection('worldModels').doc(patch.region).collection('files').doc(patch.file);
    const wmDoc = await wmRef.get();
    let currentData = wmDoc.exists ? (_a = wmDoc.data()) === null || _a === void 0 ? void 0 : _a.data : {};
    const currentVersion = wmDoc.exists ? (((_b = wmDoc.data()) === null || _b === void 0 ? void 0 : _b.version) || 0) : 0;
    // Archive current version
    const versionId = `v${currentVersion}_${patch.file}_${Date.now()}`;
    await db.collection('worldModels').doc(patch.region).collection('versions').doc(versionId).set({
        id: versionId,
        region: patch.region,
        file: patch.file,
        version: currentVersion,
        data: currentData,
        createdAt: new Date().toISOString(),
        createdBy: 'patch_system'
    });
    // Apply the patch
    const newData = JSON.parse(JSON.stringify(currentData)); // Deep clone
    switch (patch.op) {
        case 'set':
            setByPath(newData, patch.path, patch.newValue);
            break;
        case 'increment':
            const currentVal = getByPath(newData, patch.path) || 0;
            setByPath(newData, patch.path, currentVal + patch.newValue);
            break;
        case 'append':
            const arr = getByPath(newData, patch.path) || [];
            if (Array.isArray(arr)) {
                arr.push(patch.newValue);
                setByPath(newData, patch.path, arr);
            }
            break;
        case 'remove':
            const removeArr = getByPath(newData, patch.path);
            if (Array.isArray(removeArr)) {
                const idx = removeArr.indexOf(patch.newValue);
                if (idx > -1)
                    removeArr.splice(idx, 1);
                setByPath(newData, patch.path, removeArr);
            }
            break;
        case 'delete':
            deleteByPath(newData, patch.path);
            break;
    }
    // Save updated world model
    await wmRef.set({
        data: newData,
        version: currentVersion + 1,
        updatedAt: new Date().toISOString(),
        lastPatchId: patchId
    });
    // Update patch status and move to applied
    const appliedPatch = Object.assign(Object.assign({}, patch), { status: 'applied', reviewedAt: new Date().toISOString(), reviewedBy: reviewerId, reviewNotes: notes, appliedAt: new Date().toISOString(), worldModelVersion: currentVersion + 1, previousVersionId: versionId });
    await db.collection('worldModelPatches').doc('applied').collection('patches').doc(patchId).set(appliedPatch);
    await patchRef.delete();
    firebase_functions_1.logger.info(`Applied patch ${patchId} to ${patch.region}/${patch.file} (v${currentVersion + 1})`);
    return { success: true };
}
/**
 * Reject a patch
 */
async function rejectPatch(patchId, reviewerId, reason) {
    const db = getFirestore();
    const patchRef = db.collection('worldModelPatches').doc('pending').collection('patches').doc(patchId);
    const patchDoc = await patchRef.get();
    if (!patchDoc.exists) {
        return { success: false, error: 'Patch not found' };
    }
    const patch = patchDoc.data();
    const rejectedPatch = Object.assign(Object.assign({}, patch), { status: 'rejected', reviewedAt: new Date().toISOString(), reviewedBy: reviewerId, reviewNotes: reason });
    await db.collection('worldModelPatches').doc('rejected').collection('patches').doc(patchId).set(rejectedPatch);
    await patchRef.delete();
    firebase_functions_1.logger.info(`Rejected patch ${patchId}: ${reason}`);
    return { success: true };
}
/**
 * Rollback a patch (restore previous version)
 */
async function rollbackPatch(patchId, rollbackBy) {
    var _a;
    const db = getFirestore();
    // Get applied patch
    const patchRef = db.collection('worldModelPatches').doc('applied').collection('patches').doc(patchId);
    const patchDoc = await patchRef.get();
    if (!patchDoc.exists) {
        return { success: false, error: 'Applied patch not found' };
    }
    const patch = patchDoc.data();
    if (!patch.previousVersionId) {
        return { success: false, error: 'No previous version to rollback to' };
    }
    // Get previous version
    const versionDoc = await db
        .collection('worldModels')
        .doc(patch.region)
        .collection('versions')
        .doc(patch.previousVersionId)
        .get();
    if (!versionDoc.exists) {
        return { success: false, error: 'Previous version not found' };
    }
    const prevVersion = versionDoc.data();
    // Restore previous version
    const wmRef = db.collection('worldModels').doc(patch.region).collection('files').doc(patch.file);
    const currentWm = await wmRef.get();
    const currentVersion = ((_a = currentWm.data()) === null || _a === void 0 ? void 0 : _a.version) || 0;
    await wmRef.set({
        data: prevVersion.data,
        version: currentVersion + 1,
        updatedAt: new Date().toISOString(),
        lastPatchId: null,
        rolledBackFrom: patchId
    });
    // Update patch status
    await patchRef.update({
        status: 'rolled_back',
        rolledBackAt: new Date().toISOString(),
        rolledBackBy: rollbackBy
    });
    firebase_functions_1.logger.info(`Rolled back patch ${patchId}`);
    return { success: true };
}
/**
 * Get patch history for a region
 */
async function getPatchHistory(region, status, limit = 50) {
    const db = getFirestore();
    const patches = [];
    const collections = status
        ? [status === 'pending' ? 'pending' : status === 'rejected' ? 'rejected' : 'applied']
        : ['pending', 'applied', 'rejected'];
    for (const coll of collections) {
        const snapshot = await db
            .collection('worldModelPatches')
            .doc(coll)
            .collection('patches')
            .where('region', '==', region)
            .orderBy('createdAt', 'desc')
            .limit(limit)
            .get();
        snapshot.forEach(doc => patches.push(doc.data()));
    }
    // Sort by date and return
    return patches
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, limit);
}
// ============================================================================
// LLM PATCH PROPOSER
// ============================================================================
/**
 * Use LLM to analyze intel and propose patches
 */
async function proposePatches(region, intelSummary, currentWorldModel) {
    const OpenAI = require('openai');
    const openai = new OpenAI();
    const prompt = `You are analyzing intelligence updates for a geopolitical forecasting system.

REGION: ${region}

CURRENT WORLD MODEL STATE:
${JSON.stringify(currentWorldModel, null, 2).slice(0, 3000)}

RECENT INTELLIGENCE SUMMARY:
${intelSummary}

TASK: Identify any updates needed to the world model based on this intelligence.

Only propose patches for CLEAR, VERIFIABLE changes such as:
- Leadership changes (PM resigned, new president elected)
- Policy changes (new sanctions, treaty signed)
- Military movements (troop deployments, exercises)
- Economic shifts (currency crisis, major trade deal)
- Indicator score changes (stability decreased due to protests)

DO NOT propose patches for:
- Speculation or unconfirmed reports
- Minor day-to-day events
- Things already reflected in the current model

Return ONLY valid JSON array (empty array if no patches needed):
[
  {
    "file": "indicators|actors|scenarios|timelines",
    "path": "dot.notation.path.to.field",
    "op": "set|increment",
    "newValue": "new value or number",
    "reason": "1-2 sentence explanation with source",
    "priority": "low|medium|high|critical"
  }
]`;
    try {
        const completion = await openai.chat.completions.create({
            model: 'gpt-4o',
            response_format: { type: 'json_object' },
            messages: [
                {
                    role: 'system',
                    content: 'You output only valid JSON arrays. Be conservative - only propose patches for clear, verified changes. When in doubt, do not propose a patch.'
                },
                { role: 'user', content: prompt }
            ],
            temperature: 0.3
        });
        const result = JSON.parse(completion.choices[0].message.content);
        const proposals = Array.isArray(result) ? result : result.patches || [];
        return proposals.map((p) => ({
            region,
            file: p.file,
            path: p.path,
            op: p.op,
            newValue: p.newValue,
            reason: p.reason,
            priority: p.priority || 'medium',
            sourcePacketIds: [],
            sourceUrls: []
        }));
    }
    catch (error) {
        firebase_functions_1.logger.error('proposePatches error:', error);
        return [];
    }
}
// ============================================================================
// HTTP ENDPOINTS
// ============================================================================
/**
 * Create a patch proposal
 * POST: { region, file, path, op, newValue, reason, priority, sourceUrls? }
 */
exports.createPatchEndpoint = (0, https_1.onRequest)({
    cors: true,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    if (req.method !== 'POST') {
        res.status(405).json({ ok: false, error: 'POST required' });
        return;
    }
    try {
        const { region, file, path, op, newValue, reason, priority, sourceUrls, sourcePacketIds } = req.body;
        if (!region || !file || !path || !newValue || !reason) {
            res.status(400).json({
                ok: false,
                error: 'Required: region, file, path, newValue, reason'
            });
            return;
        }
        const proposal = {
            region,
            file,
            path,
            op: op || 'set',
            newValue,
            reason,
            priority: priority || 'medium',
            sourcePacketIds: sourcePacketIds || [],
            sourceUrls: sourceUrls || []
        };
        const patch = await createPatch(proposal, 'human');
        res.json({ ok: true, patch });
    }
    catch (error) {
        firebase_functions_1.logger.error('createPatch error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get pending patches
 * GET: /getPendingPatches?region=ukraine&priority=high
 */
exports.getPendingPatchesEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { region, priority } = req.query;
        const patches = await getPendingPatches(region, priority);
        res.json({ ok: true, patches, count: patches.length });
    }
    catch (error) {
        firebase_functions_1.logger.error('getPendingPatches error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Approve a patch
 * POST: { patchId, notes? }
 */
exports.approvePatchEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { patchId, notes } = req.body;
        if (!patchId) {
            res.status(400).json({ ok: false, error: 'Required: patchId' });
            return;
        }
        // TODO: Get actual user ID from auth
        const reviewerId = 'admin';
        const result = await approvePatch(patchId, reviewerId, notes);
        if (!result.success) {
            res.status(400).json({ ok: false, error: result.error });
            return;
        }
        res.json({ ok: true, message: 'Patch approved and applied' });
    }
    catch (error) {
        firebase_functions_1.logger.error('approvePatch error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Reject a patch
 * POST: { patchId, reason }
 */
exports.rejectPatchEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { patchId, reason } = req.body;
        if (!patchId || !reason) {
            res.status(400).json({ ok: false, error: 'Required: patchId, reason' });
            return;
        }
        const reviewerId = 'admin';
        const result = await rejectPatch(patchId, reviewerId, reason);
        if (!result.success) {
            res.status(400).json({ ok: false, error: result.error });
            return;
        }
        res.json({ ok: true, message: 'Patch rejected' });
    }
    catch (error) {
        firebase_functions_1.logger.error('rejectPatch error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Rollback a patch
 * POST: { patchId }
 */
exports.rollbackPatchEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { patchId } = req.body;
        if (!patchId) {
            res.status(400).json({ ok: false, error: 'Required: patchId' });
            return;
        }
        const result = await rollbackPatch(patchId, 'admin');
        if (!result.success) {
            res.status(400).json({ ok: false, error: result.error });
            return;
        }
        res.json({ ok: true, message: 'Patch rolled back' });
    }
    catch (error) {
        firebase_functions_1.logger.error('rollbackPatch error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get patch history
 * GET: /getPatchHistory?region=ukraine&status=applied&limit=20
 */
exports.getPatchHistoryEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { region, status, limit } = req.query;
        if (!region) {
            res.status(400).json({ ok: false, error: 'Required: region' });
            return;
        }
        const patches = await getPatchHistory(region, status, parseInt(limit) || 50);
        res.json({ ok: true, patches, count: patches.length });
    }
    catch (error) {
        firebase_functions_1.logger.error('getPatchHistory error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * LLM proposes patches based on intel
 * POST: { region, intelSummary? }
 */
exports.proposePatchesEndpoint = (0, https_1.onRequest)({
    cors: true,
    timeoutSeconds: 120,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    var _a, _b;
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { region, intelSummary } = req.body;
        if (!region) {
            res.status(400).json({ ok: false, error: 'Required: region' });
            return;
        }
        const db = getFirestore();
        // Get current world model
        const indicatorsDoc = await db.collection('worldModels').doc(region).collection('files').doc('indicators').get();
        const actorsDoc = await db.collection('worldModels').doc(region).collection('files').doc('actors').get();
        const currentWorldModel = {
            indicators: indicatorsDoc.exists ? (_a = indicatorsDoc.data()) === null || _a === void 0 ? void 0 : _a.data : {},
            actors: actorsDoc.exists ? (_b = actorsDoc.data()) === null || _b === void 0 ? void 0 : _b.data : {}
        };
        // Use provided summary or fetch recent intel
        let summary = intelSummary;
        if (!summary) {
            // Get recent intel packets
            const intelSnapshot = await db
                .collection('intel')
                .doc(region)
                .collection('packets')
                .orderBy('date', 'desc')
                .limit(10)
                .get();
            const packets = [];
            intelSnapshot.forEach(doc => packets.push(doc.data()));
            summary = packets.map(p => { var _a; return `[${p.type}] ${p.title}: ${p.summary || ((_a = p.text) === null || _a === void 0 ? void 0 : _a.slice(0, 200))}`; }).join('\n');
        }
        // Get LLM proposals
        const proposals = await proposePatches(region, summary, currentWorldModel);
        // Create patches for each proposal
        const createdPatches = [];
        for (const proposal of proposals) {
            const patch = await createPatch(proposal, 'llm');
            createdPatches.push(patch);
        }
        res.json({
            ok: true,
            proposals: proposals.length,
            patches: createdPatches.map(p => ({
                id: p.id,
                file: p.file,
                path: p.path,
                reason: p.reason,
                priority: p.priority
            }))
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('proposePatches error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get or set world model data directly
 * GET: /worldModel?region=ukraine&file=indicators
 * POST: { region, file, data }
 */
exports.worldModelEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    var _a, _b, _c;
    setCorsHeaders(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = getFirestore();
    try {
        if (req.method === 'GET') {
            const { region, file } = req.query;
            if (!region) {
                res.status(400).json({ ok: false, error: 'Required: region' });
                return;
            }
            if (file) {
                // Get specific file
                const doc = await db.collection('worldModels').doc(region).collection('files').doc(file).get();
                res.json({
                    ok: true,
                    region,
                    file,
                    data: doc.exists ? (_a = doc.data()) === null || _a === void 0 ? void 0 : _a.data : null,
                    version: doc.exists ? (_b = doc.data()) === null || _b === void 0 ? void 0 : _b.version : 0
                });
            }
            else {
                // Get all files for region
                const snapshot = await db.collection('worldModels').doc(region).collection('files').get();
                const files = {};
                snapshot.forEach(doc => {
                    var _a;
                    files[doc.id] = (_a = doc.data()) === null || _a === void 0 ? void 0 : _a.data;
                });
                res.json({ ok: true, region, files });
            }
        }
        else if (req.method === 'POST') {
            const { region, file, data } = req.body;
            if (!region || !file || !data) {
                res.status(400).json({ ok: false, error: 'Required: region, file, data' });
                return;
            }
            const docRef = db.collection('worldModels').doc(region).collection('files').doc(file);
            const existing = await docRef.get();
            const currentVersion = existing.exists ? (((_c = existing.data()) === null || _c === void 0 ? void 0 : _c.version) || 0) : 0;
            await docRef.set({
                data,
                version: currentVersion + 1,
                updatedAt: new Date().toISOString()
            });
            res.json({ ok: true, region, file, version: currentVersion + 1 });
        }
        else {
            res.status(405).json({ ok: false, error: 'GET or POST required' });
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('worldModel error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
//# sourceMappingURL=patch-pipeline.js.map