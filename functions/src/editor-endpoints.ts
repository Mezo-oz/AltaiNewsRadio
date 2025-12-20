/**
 * Editor Endpoints
 * 
 * Admin-only CRUD for map features with audit logging.
 * All mutations go through Cloud Functions - no direct client writes.
 * 
 * Data split:
 * - map_features/{id} → public summary (markers)
 * - feature_details/{id} → gated details (text, media, sources)
 * - audit_logs/{autoId} → append-only mutation log
 */

import { z } from 'zod';
import * as admin from 'firebase-admin';
import { getFirestore as getFs, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { adminEndpoint } from './middleware/with-security';

// Use the anrai Firestore database (not default)
function getFirestoreDb() {
  return getFs(admin.app(), 'anrai');
}

// ============================================================
// SCHEMAS
// ============================================================

const CoordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180)
});

const SeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);

const RegionSchema = z.enum([
  'ukraine', 'russia', 'israel', 'taiwan', 'korea', 
  'indiapak', 'baltics', 'global'
]);

const EventTypeSchema = z.enum([
  'airstrike', 'artillery', 'missile_strike', 'drone_strike',
  'ground_assault', 'territory_captured', 'territory_lost',
  'equipment_destroyed', 'troop_movement', 'naval_action',
  'breaking_news', 'official_statement', 'analysis',
  'unverified_report', 'osint_report', 'market_event', 'other'
]);

const SourceSchema = z.object({
  url: z.string().url().optional(),
  name: z.string().max(200),
  reliability: z.enum(['tier1', 'tier2', 'tier3', 'unknown']).default('unknown')
});

// Create feature request
const CreateFeatureBodySchema = z.object({
  title: z.string().min(1).max(500),
  coordinates: CoordinatesSchema,
  region: RegionSchema,
  eventType: EventTypeSchema,
  severity: SeveritySchema.default('medium'),
  
  // Optional detail fields
  description: z.string().max(10000).optional(),
  analysis: z.string().max(50000).optional(),
  sources: z.array(SourceSchema).max(20).optional(),
  mediaUrls: z.array(z.string().url()).max(10).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  
  // Optional metadata
  occurredAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime().optional()
}).strict();

// Update feature request
const UpdateFeatureBodySchema = z.object({
  featureId: z.string().min(1).max(100),
  
  // All fields optional for partial update
  title: z.string().min(1).max(500).optional(),
  coordinates: CoordinatesSchema.optional(),
  region: RegionSchema.optional(),
  eventType: EventTypeSchema.optional(),
  severity: SeveritySchema.optional(),
  description: z.string().max(10000).optional(),
  analysis: z.string().max(50000).optional(),
  sources: z.array(SourceSchema).max(20).optional(),
  mediaUrls: z.array(z.string().url()).max(10).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  occurredAt: z.string().datetime().optional(),
  expiresAt: z.string().datetime().optional()
}).strict();

// Delete feature request
const DeleteFeatureBodySchema = z.object({
  featureId: z.string().min(1).max(100),
  reason: z.string().max(500).optional()
}).strict();

// ============================================================
// AUDIT LOGGING
// ============================================================

type AuditAction = 'create_feature' | 'update_feature' | 'delete_feature';

interface AuditEntry {
  type: 'editor_action';
  action: AuditAction;
  featureId: string;
  uid: string;
  eventTimeMs: number;  // Client timestamp for ordering
  diff?: Record<string, { from: unknown; to: unknown }>;
  metadata?: Record<string, unknown>;
}

async function writeAuditLog(entry: AuditEntry): Promise<void> {
  try {
    await getFirestoreDb().collection('audit_logs').add({
      ...entry,
      createdAt: FieldValue.serverTimestamp()
    });
  } catch (error) {
    // Log but don't fail the operation
    console.error('[Audit] Failed to write audit log:', error);
  }
}

function computeDiff(
  before: Record<string, unknown>,
  after: Record<string, unknown>
): Record<string, { from: unknown; to: unknown }> {
  const diff: Record<string, { from: unknown; to: unknown }> = {};
  
  const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);
  
  for (const key of allKeys) {
    const fromVal = before[key];
    const toVal = after[key];
    
    // Skip if both undefined or equal
    if (fromVal === toVal) continue;
    if (JSON.stringify(fromVal) === JSON.stringify(toVal)) continue;
    
    diff[key] = { from: fromVal, to: toVal };
  }
  
  return diff;
}

// ============================================================
// FEATURE ID GENERATION
// ============================================================

function generateFeatureId(region: string, title: string): string {
  const date = new Date().toISOString().split('T')[0];
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 30)
    .replace(/^-|-$/g, '');
  const rand = Math.random().toString(36).slice(2, 6);
  
  return `${region}-${date}-${slug}-${rand}`;
}

// ============================================================
// ENDPOINTS
// ============================================================

/**
 * Create a new map feature
 * 
 * Writes to:
 * - map_features/{id} (public summary)
 * - feature_details/{id} (gated details)
 * - audit_logs (append)
 */
export const createFeature = adminEndpoint({
  methods: ['POST'],
  body: CreateFeatureBodySchema
}, async ({ auth, body, res }) => {
  const featureId = generateFeatureId(body.region, body.title);
  const now = Timestamp.now();
  
  // Check for ID collision (rare but possible)
  const existing = await getFirestoreDb().doc(`map_features/${featureId}`).get();
  if (existing.exists) {
    res.status(409).json({ error: 'ID_CONFLICT', message: 'Feature ID collision, please retry' });
    return;
  }
  
  // Clamp lat/lng precision to 6 decimal places
  const lat = Number(body.coordinates.lat.toFixed(6));
  const lng = Number(body.coordinates.lng.toFixed(6));
  
  // Prepare map_features document (public summary)
  const mapFeature = {
    id: featureId,
    title: body.title,
    lat,
    lng,
    region: body.region,
    eventType: body.eventType,
    severity: body.severity,
    createdAt: now,
    lastUpdated: now,
    createdBy: auth!.uid,
    ...(body.occurredAt && { occurredAt: Timestamp.fromDate(new Date(body.occurredAt)) }),
    ...(body.expiresAt && { expiresAt: Timestamp.fromDate(new Date(body.expiresAt)) })
  };
  
  // Prepare feature_details document (gated)
  const featureDetails = {
    id: featureId,
    description: body.description || '',
    analysis: body.analysis || '',
    sources: body.sources || [],
    mediaUrls: body.mediaUrls || [],
    tags: body.tags || [],
    createdAt: now,
    lastUpdated: now,
    createdBy: auth!.uid
  };
  
  // Write both documents atomically
  const batch = getFirestoreDb().batch();
  batch.set(getFirestoreDb().doc(`map_features/${featureId}`), mapFeature);
  batch.set(getFirestoreDb().doc(`feature_details/${featureId}`), featureDetails);
  
  await batch.commit();
  
  // Write audit log
  await writeAuditLog({
    type: 'editor_action',
    action: 'create_feature',
    featureId,
    uid: auth!.uid,
    eventTimeMs: Date.now(),
    metadata: {
      region: body.region,
      eventType: body.eventType,
      severity: body.severity
    }
  });
  
  res.status(201).json({
    success: true,
    featureId,
    message: 'Feature created successfully'
  });
});

/**
 * Update an existing map feature
 * 
 * Supports partial updates.
 * Writes diff to audit log.
 */
export const updateFeature = adminEndpoint({
  methods: ['POST', 'PUT', 'PATCH'],
  body: UpdateFeatureBodySchema
}, async ({ auth, body, res }) => {
  const { featureId, ...updates } = body;
  
  // Fetch current state for diff
  const mapFeatureRef = getFirestoreDb().doc(`map_features/${featureId}`);
  const detailsRef = getFirestoreDb().doc(`feature_details/${featureId}`);
  
  const [mapSnap, detailsSnap] = await Promise.all([
    mapFeatureRef.get(),
    detailsRef.get()
  ]);
  
  if (!mapSnap.exists) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Feature not found' });
    return;
  }
  
  const oldMapData = mapSnap.data() || {};
  const oldDetailsData = detailsSnap.data() || {};
  
  // Split updates into map vs details
  const mapUpdates: Record<string, unknown> = {
    lastUpdated: FieldValue.serverTimestamp()
  };
  const detailUpdates: Record<string, unknown> = {
    lastUpdated: FieldValue.serverTimestamp()
  };
  
  // Map-level fields
  if (updates.title !== undefined) mapUpdates.title = updates.title;
  if (updates.coordinates !== undefined) {
    mapUpdates.lat = Number(updates.coordinates.lat.toFixed(6));
    mapUpdates.lng = Number(updates.coordinates.lng.toFixed(6));
  }
  if (updates.region !== undefined) mapUpdates.region = updates.region;
  if (updates.eventType !== undefined) mapUpdates.eventType = updates.eventType;
  if (updates.severity !== undefined) mapUpdates.severity = updates.severity;
  if (updates.occurredAt !== undefined) {
    mapUpdates.occurredAt = Timestamp.fromDate(new Date(updates.occurredAt));
  }
  if (updates.expiresAt !== undefined) {
    mapUpdates.expiresAt = Timestamp.fromDate(new Date(updates.expiresAt));
  }
  
  // Detail-level fields
  if (updates.description !== undefined) detailUpdates.description = updates.description;
  if (updates.analysis !== undefined) detailUpdates.analysis = updates.analysis;
  if (updates.sources !== undefined) detailUpdates.sources = updates.sources;
  if (updates.mediaUrls !== undefined) detailUpdates.mediaUrls = updates.mediaUrls;
  if (updates.tags !== undefined) detailUpdates.tags = updates.tags;
  
  // Write updates
  const batch = getFirestoreDb().batch();
  
  if (Object.keys(mapUpdates).length > 1) { // More than just lastUpdated
    batch.update(mapFeatureRef, mapUpdates);
  }
  
  if (Object.keys(detailUpdates).length > 1) {
    if (detailsSnap.exists) {
      batch.update(detailsRef, detailUpdates);
    } else {
      // Create details doc if it doesn't exist
      batch.set(detailsRef, {
        id: featureId,
        ...detailUpdates,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: auth!.uid
      });
    }
  }
  
  await batch.commit();
  
  // Compute diff for audit
  const oldState = { ...oldMapData, ...oldDetailsData };
  const newState = { ...oldState, ...updates };
  const diff = computeDiff(oldState, newState);
  
  // Write audit log
  await writeAuditLog({
    type: 'editor_action',
    action: 'update_feature',
    featureId,
    uid: auth!.uid,
    eventTimeMs: Date.now(),
    diff: Object.keys(diff).length > 0 ? diff : undefined
  });
  
  res.json({
    success: true,
    featureId,
    message: 'Feature updated successfully',
    fieldsUpdated: Object.keys(diff)
  });
});

/**
 * Delete a map feature
 * 
 * Removes both map_features and feature_details documents.
 * Records deletion in audit log.
 */
export const deleteFeature = adminEndpoint({
  methods: ['POST', 'DELETE'],
  body: DeleteFeatureBodySchema
}, async ({ auth, body, res }) => {
  const { featureId, reason } = body;
  
  const mapFeatureRef = getFirestoreDb().doc(`map_features/${featureId}`);
  const detailsRef = getFirestoreDb().doc(`feature_details/${featureId}`);
  
  // Check existence
  const mapSnap = await mapFeatureRef.get();
  if (!mapSnap.exists) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Feature not found' });
    return;
  }
  
  const oldData = mapSnap.data();
  
  // Delete both documents
  const batch = getFirestoreDb().batch();
  batch.delete(mapFeatureRef);
  batch.delete(detailsRef);
  
  await batch.commit();
  
  // Write audit log
  await writeAuditLog({
    type: 'editor_action',
    action: 'delete_feature',
    featureId,
    uid: auth!.uid,
    eventTimeMs: Date.now(),
    metadata: {
      reason: reason || 'No reason provided',
      deletedData: {
        title: oldData?.title,
        region: oldData?.region,
        eventType: oldData?.eventType
      }
    }
  });
  
  res.json({
    success: true,
    featureId,
    message: 'Feature deleted successfully'
  });
});

/**
 * Get feature details (for editor preview)
 * Admin-only to see full data including audit trail
 */
export const getFeatureDetails = adminEndpoint({
  methods: ['GET'],
  query: z.object({
    featureId: z.string().min(1).max(100)
  }).strict()
}, async ({ query, res }) => {
  const { featureId } = query;
  
  const [mapSnap, detailsSnap] = await Promise.all([
    getFirestoreDb().doc(`map_features/${featureId}`).get(),
    getFirestoreDb().doc(`feature_details/${featureId}`).get()
  ]);
  
  if (!mapSnap.exists) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Feature not found' });
    return;
  }
  
  res.json({
    success: true,
    feature: {
      ...mapSnap.data(),
      details: detailsSnap.exists ? detailsSnap.data() : null
    }
  });
});

/**
 * List recent audit logs (for admin review)
 */
export const getAuditLogs = adminEndpoint({
  methods: ['GET'],
  query: z.object({
    featureId: z.string().max(100).optional(),
    limit: z.coerce.number().min(1).max(100).default(50)
  }).strict()
}, async ({ query, res }) => {
  let logsQuery = getFirestoreDb()
    .collection('audit_logs')
    .orderBy('eventTimeMs', 'desc')
    .limit(query.limit);
  
  if (query.featureId) {
    logsQuery = logsQuery.where('featureId', '==', query.featureId);
  }
  
  const snapshot = await logsQuery.get();
  
  const logs = snapshot.docs.map(doc => ({
    id: doc.id,
    ...doc.data()
  }));
  
  res.json({
    success: true,
    logs,
    count: logs.length
  });
});