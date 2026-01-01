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

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';

// Secrets
const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');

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
function setCorsHeaders(req: any, res: any) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

// ============================================================================
// TYPES
// ============================================================================

export type PatchOperation = 'set' | 'increment' | 'append' | 'remove' | 'delete';
export type PatchPriority = 'low' | 'medium' | 'high' | 'critical';
export type PatchStatus = 'pending' | 'approved' | 'rejected' | 'applied' | 'rolled_back';
export type WorldModelFile = 'actors' | 'indicators' | 'timelines' | 'scenarios' | 'config';

export interface WorldModelPatch {
  id: string;
  region: string;
  file: WorldModelFile;
  path: string;           // Dot-notation path, e.g. "political.regimeStability.score"
  op: PatchOperation;
  oldValue: any;
  newValue: any;
  reason: string;
  
  // Traceability
  sourcePacketIds: string[];  // Intel packets that triggered this
  sourceUrls: string[];       // Direct source URLs
  proposedBy: 'llm' | 'human' | 'system';
  proposedByUserId?: string;
  
  // Metadata
  priority: PatchPriority;
  status: PatchStatus;
  createdAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewNotes?: string;
  appliedAt?: string;
  
  // Version tracking
  worldModelVersion?: number;
  previousVersionId?: string;
}

export interface WorldModelVersion {
  id: string;
  region: string;
  file: WorldModelFile;
  version: number;
  data: any;
  patchId?: string;        // Patch that created this version
  createdAt: string;
  createdBy: string;
}

export interface PatchProposal {
  region: string;
  file: WorldModelFile;
  path: string;
  op: PatchOperation;
  newValue: any;
  reason: string;
  priority: PatchPriority;
  sourcePacketIds?: string[];
  sourceUrls?: string[];
}

// ============================================================================
// DOT-PROP UTILITIES (simple implementation)
// ============================================================================

function getByPath(obj: any, path: string): any {
  return path.split('.').reduce((o, key) => (o && o[key] !== undefined) ? o[key] : undefined, obj);
}

function setByPath(obj: any, path: string, value: any): void {
  const keys = path.split('.');
  const lastKey = keys.pop()!;
  const target = keys.reduce((o, key) => {
    if (o[key] === undefined) o[key] = {};
    return o[key];
  }, obj);
  target[lastKey] = value;
}

function deleteByPath(obj: any, path: string): void {
  const keys = path.split('.');
  const lastKey = keys.pop()!;
  const target = keys.reduce((o, key) => o && o[key], obj);
  if (target) delete target[lastKey];
}

// ============================================================================
// PATCH OPERATIONS
// ============================================================================

/**
 * Create a new patch proposal
 */
export async function createPatch(
  proposal: PatchProposal,
  proposedBy: 'llm' | 'human' | 'system',
  userId?: string
): Promise<WorldModelPatch> {
  const db = getFirestore();
  
  // Get current value from world model
  const worldModelDoc = await db
    .collection('worldModels')
    .doc(proposal.region)
    .collection('files')
    .doc(proposal.file)
    .get();
  
  const currentData = worldModelDoc.exists ? worldModelDoc.data()?.data : {};
  const oldValue = getByPath(currentData, proposal.path);
  
  const patch: WorldModelPatch = {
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
  
  logger.info(`Created patch ${patch.id} for ${proposal.region}/${proposal.file}:${proposal.path}`);
  
  return patch;
}

/**
 * Get all pending patches
 */
export async function getPendingPatches(
  region?: string,
  priority?: PatchPriority
): Promise<WorldModelPatch[]> {
  const db = getFirestore();
  
  let query: FirebaseFirestore.Query = db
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
  const patches: WorldModelPatch[] = [];
  snapshot.forEach(doc => patches.push(doc.data() as WorldModelPatch));
  
  return patches;
}

/**
 * Approve a patch
 */
export async function approvePatch(
  patchId: string,
  reviewerId: string,
  notes?: string
): Promise<{ success: boolean; error?: string }> {
  const db = getFirestore();
  
  // Get the patch
  const patchRef = db.collection('worldModelPatches').doc('pending').collection('patches').doc(patchId);
  const patchDoc = await patchRef.get();
  
  if (!patchDoc.exists) {
    return { success: false, error: 'Patch not found' };
  }
  
  const patch = patchDoc.data() as WorldModelPatch;
  
  // Get current world model
  const wmRef = db.collection('worldModels').doc(patch.region).collection('files').doc(patch.file);
  const wmDoc = await wmRef.get();
  
  let currentData = wmDoc.exists ? wmDoc.data()?.data : {};
  const currentVersion = wmDoc.exists ? (wmDoc.data()?.version || 0) : 0;
  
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
  } as WorldModelVersion);
  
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
        if (idx > -1) removeArr.splice(idx, 1);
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
  const appliedPatch: WorldModelPatch = {
    ...patch,
    status: 'applied',
    reviewedAt: new Date().toISOString(),
    reviewedBy: reviewerId,
    reviewNotes: notes,
    appliedAt: new Date().toISOString(),
    worldModelVersion: currentVersion + 1,
    previousVersionId: versionId
  };
  
  await db.collection('worldModelPatches').doc('applied').collection('patches').doc(patchId).set(appliedPatch);
  await patchRef.delete();
  
  logger.info(`Applied patch ${patchId} to ${patch.region}/${patch.file} (v${currentVersion + 1})`);
  
  return { success: true };
}

/**
 * Reject a patch
 */
export async function rejectPatch(
  patchId: string,
  reviewerId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  const db = getFirestore();
  
  const patchRef = db.collection('worldModelPatches').doc('pending').collection('patches').doc(patchId);
  const patchDoc = await patchRef.get();
  
  if (!patchDoc.exists) {
    return { success: false, error: 'Patch not found' };
  }
  
  const patch = patchDoc.data() as WorldModelPatch;
  
  const rejectedPatch: WorldModelPatch = {
    ...patch,
    status: 'rejected',
    reviewedAt: new Date().toISOString(),
    reviewedBy: reviewerId,
    reviewNotes: reason
  };
  
  await db.collection('worldModelPatches').doc('rejected').collection('patches').doc(patchId).set(rejectedPatch);
  await patchRef.delete();
  
  logger.info(`Rejected patch ${patchId}: ${reason}`);
  
  return { success: true };
}

/**
 * Rollback a patch (restore previous version)
 */
export async function rollbackPatch(
  patchId: string,
  rollbackBy: string
): Promise<{ success: boolean; error?: string }> {
  const db = getFirestore();
  
  // Get applied patch
  const patchRef = db.collection('worldModelPatches').doc('applied').collection('patches').doc(patchId);
  const patchDoc = await patchRef.get();
  
  if (!patchDoc.exists) {
    return { success: false, error: 'Applied patch not found' };
  }
  
  const patch = patchDoc.data() as WorldModelPatch;
  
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
  
  const prevVersion = versionDoc.data() as WorldModelVersion;
  
  // Restore previous version
  const wmRef = db.collection('worldModels').doc(patch.region).collection('files').doc(patch.file);
  const currentWm = await wmRef.get();
  const currentVersion = currentWm.data()?.version || 0;
  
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
  
  logger.info(`Rolled back patch ${patchId}`);
  
  return { success: true };
}

/**
 * Get patch history for a region
 */
export async function getPatchHistory(
  region: string,
  status?: PatchStatus,
  limit: number = 50
): Promise<WorldModelPatch[]> {
  const db = getFirestore();
  const patches: WorldModelPatch[] = [];
  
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
    
    snapshot.forEach(doc => patches.push(doc.data() as WorldModelPatch));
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
export async function proposePatches(
  region: string,
  intelSummary: string,
  currentWorldModel: any
): Promise<PatchProposal[]> {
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
    
    return proposals.map((p: any) => ({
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
    
  } catch (error: any) {
    logger.error('proposePatches error:', error);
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
export const createPatchEndpoint = onRequest({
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
    
    const proposal: PatchProposal = {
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
    
  } catch (error: any) {
    logger.error('createPatch error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Get pending patches
 * GET: /getPendingPatches?region=ukraine&priority=high
 */
export const getPendingPatchesEndpoint = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const { region, priority } = req.query;
    
    const patches = await getPendingPatches(
      region as string,
      priority as PatchPriority
    );
    
    res.json({ ok: true, patches, count: patches.length });
    
  } catch (error: any) {
    logger.error('getPendingPatches error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Approve a patch
 * POST: { patchId, notes? }
 */
export const approvePatchEndpoint = onRequest({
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
    
  } catch (error: any) {
    logger.error('approvePatch error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Reject a patch
 * POST: { patchId, reason }
 */
export const rejectPatchEndpoint = onRequest({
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
    
  } catch (error: any) {
    logger.error('rejectPatch error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Rollback a patch
 * POST: { patchId }
 */
export const rollbackPatchEndpoint = onRequest({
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
    
  } catch (error: any) {
    logger.error('rollbackPatch error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Get patch history
 * GET: /getPatchHistory?region=ukraine&status=applied&limit=20
 */
export const getPatchHistoryEndpoint = onRequest({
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
    
    const patches = await getPatchHistory(
      region as string,
      status as PatchStatus,
      parseInt(limit as string) || 50
    );
    
    res.json({ ok: true, patches, count: patches.length });
    
  } catch (error: any) {
    logger.error('getPatchHistory error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * LLM proposes patches based on intel
 * POST: { region, intelSummary? }
 */
export const proposePatchesEndpoint = onRequest({
  cors: true,
  timeoutSeconds: 120,
  secrets: [OPENAI_API_KEY]
}, async (req, res) => {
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
      indicators: indicatorsDoc.exists ? indicatorsDoc.data()?.data : {},
      actors: actorsDoc.exists ? actorsDoc.data()?.data : {}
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
      
      const packets: any[] = [];
      intelSnapshot.forEach(doc => packets.push(doc.data()));
      
      summary = packets.map(p => `[${p.type}] ${p.title}: ${p.summary || p.text?.slice(0, 200)}`).join('\n');
    }
    
    // Get LLM proposals
    const proposals = await proposePatches(region, summary, currentWorldModel);
    
    // Create patches for each proposal
    const createdPatches: WorldModelPatch[] = [];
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
    
  } catch (error: any) {
    logger.error('proposePatches error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Get or set world model data directly
 * GET: /worldModel?region=ukraine&file=indicators
 * POST: { region, file, data }
 */
export const worldModelEndpoint = onRequest({
  cors: true
}, async (req, res) => {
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
        const doc = await db.collection('worldModels').doc(region as string).collection('files').doc(file as string).get();
        res.json({ 
          ok: true, 
          region, 
          file, 
          data: doc.exists ? doc.data()?.data : null,
          version: doc.exists ? doc.data()?.version : 0
        });
      } else {
        // Get all files for region
        const snapshot = await db.collection('worldModels').doc(region as string).collection('files').get();
        const files: Record<string, any> = {};
        snapshot.forEach(doc => {
          files[doc.id] = doc.data()?.data;
        });
        res.json({ ok: true, region, files });
      }
      
    } else if (req.method === 'POST') {
      const { region, file, data } = req.body;
      
      if (!region || !file || !data) {
        res.status(400).json({ ok: false, error: 'Required: region, file, data' });
        return;
      }
      
      const docRef = db.collection('worldModels').doc(region).collection('files').doc(file);
      const existing = await docRef.get();
      const currentVersion = existing.exists ? (existing.data()?.version || 0) : 0;
      
      await docRef.set({
        data,
        version: currentVersion + 1,
        updatedAt: new Date().toISOString()
      });
      
      res.json({ ok: true, region, file, version: currentVersion + 1 });
      
    } else {
      res.status(405).json({ ok: false, error: 'GET or POST required' });
    }
    
  } catch (error: any) {
    logger.error('worldModel error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});