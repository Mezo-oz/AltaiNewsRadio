"use strict";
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
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAuditLogs = exports.getFeatureDetails = exports.deleteFeature = exports.updateFeature = exports.createFeature = void 0;
const zod_1 = require("zod");
const admin = __importStar(require("firebase-admin"));
const firestore_1 = require("firebase-admin/firestore");
const with_security_1 = require("./middleware/with-security");
// Use the anrai Firestore database (not default)
function getFirestoreDb() {
    return (0, firestore_1.getFirestore)(admin.app(), 'anrai');
}
// ============================================================
// SCHEMAS
// ============================================================
const CoordinatesSchema = zod_1.z.object({
    lat: zod_1.z.number().min(-90).max(90),
    lng: zod_1.z.number().min(-180).max(180)
});
const SeveritySchema = zod_1.z.enum(['low', 'medium', 'high', 'critical']);
const RegionSchema = zod_1.z.enum([
    'ukraine', 'russia', 'israel', 'taiwan', 'korea',
    'indiapak', 'baltics', 'global'
]);
const EventTypeSchema = zod_1.z.enum([
    'airstrike', 'artillery', 'missile_strike', 'drone_strike',
    'ground_assault', 'territory_captured', 'territory_lost',
    'equipment_destroyed', 'troop_movement', 'naval_action',
    'breaking_news', 'official_statement', 'analysis',
    'unverified_report', 'osint_report', 'market_event', 'other'
]);
const SourceSchema = zod_1.z.object({
    url: zod_1.z.string().url().optional(),
    name: zod_1.z.string().max(200),
    reliability: zod_1.z.enum(['tier1', 'tier2', 'tier3', 'unknown']).default('unknown')
});
// Create feature request
const CreateFeatureBodySchema = zod_1.z.object({
    title: zod_1.z.string().min(1).max(500),
    coordinates: CoordinatesSchema,
    region: RegionSchema,
    eventType: EventTypeSchema,
    severity: SeveritySchema.default('medium'),
    // Optional detail fields
    description: zod_1.z.string().max(10000).optional(),
    analysis: zod_1.z.string().max(50000).optional(),
    sources: zod_1.z.array(SourceSchema).max(20).optional(),
    mediaUrls: zod_1.z.array(zod_1.z.string().url()).max(10).optional(),
    tags: zod_1.z.array(zod_1.z.string().max(50)).max(20).optional(),
    // Optional metadata
    occurredAt: zod_1.z.string().datetime().optional(),
    expiresAt: zod_1.z.string().datetime().optional()
}).strict();
// Update feature request
const UpdateFeatureBodySchema = zod_1.z.object({
    featureId: zod_1.z.string().min(1).max(100),
    // All fields optional for partial update
    title: zod_1.z.string().min(1).max(500).optional(),
    coordinates: CoordinatesSchema.optional(),
    region: RegionSchema.optional(),
    eventType: EventTypeSchema.optional(),
    severity: SeveritySchema.optional(),
    description: zod_1.z.string().max(10000).optional(),
    analysis: zod_1.z.string().max(50000).optional(),
    sources: zod_1.z.array(SourceSchema).max(20).optional(),
    mediaUrls: zod_1.z.array(zod_1.z.string().url()).max(10).optional(),
    tags: zod_1.z.array(zod_1.z.string().max(50)).max(20).optional(),
    occurredAt: zod_1.z.string().datetime().optional(),
    expiresAt: zod_1.z.string().datetime().optional()
}).strict();
// Delete feature request
const DeleteFeatureBodySchema = zod_1.z.object({
    featureId: zod_1.z.string().min(1).max(100),
    reason: zod_1.z.string().max(500).optional()
}).strict();
async function writeAuditLog(entry) {
    try {
        await getFirestoreDb().collection('audit_logs').add(Object.assign(Object.assign({}, entry), { createdAt: firestore_1.FieldValue.serverTimestamp() }));
    }
    catch (error) {
        // Log but don't fail the operation
        console.error('[Audit] Failed to write audit log:', error);
    }
}
function computeDiff(before, after) {
    const diff = {};
    const allKeys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of allKeys) {
        const fromVal = before[key];
        const toVal = after[key];
        // Skip if both undefined or equal
        if (fromVal === toVal)
            continue;
        if (JSON.stringify(fromVal) === JSON.stringify(toVal))
            continue;
        diff[key] = { from: fromVal, to: toVal };
    }
    return diff;
}
// ============================================================
// FEATURE ID GENERATION
// ============================================================
function generateFeatureId(region, title) {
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
exports.createFeature = (0, with_security_1.adminEndpoint)({
    methods: ['POST'],
    body: CreateFeatureBodySchema
}, async ({ auth, body, res }) => {
    const featureId = generateFeatureId(body.region, body.title);
    const now = firestore_1.Timestamp.now();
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
    const mapFeature = Object.assign(Object.assign({ id: featureId, title: body.title, lat,
        lng, region: body.region, eventType: body.eventType, severity: body.severity, createdAt: now, lastUpdated: now, createdBy: auth.uid }, (body.occurredAt && { occurredAt: firestore_1.Timestamp.fromDate(new Date(body.occurredAt)) })), (body.expiresAt && { expiresAt: firestore_1.Timestamp.fromDate(new Date(body.expiresAt)) }));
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
        createdBy: auth.uid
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
        uid: auth.uid,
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
exports.updateFeature = (0, with_security_1.adminEndpoint)({
    methods: ['POST', 'PUT', 'PATCH'],
    body: UpdateFeatureBodySchema
}, async ({ auth, body, res }) => {
    const { featureId } = body, updates = __rest(body, ["featureId"]);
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
    const mapUpdates = {
        lastUpdated: firestore_1.FieldValue.serverTimestamp()
    };
    const detailUpdates = {
        lastUpdated: firestore_1.FieldValue.serverTimestamp()
    };
    // Map-level fields
    if (updates.title !== undefined)
        mapUpdates.title = updates.title;
    if (updates.coordinates !== undefined) {
        mapUpdates.lat = Number(updates.coordinates.lat.toFixed(6));
        mapUpdates.lng = Number(updates.coordinates.lng.toFixed(6));
    }
    if (updates.region !== undefined)
        mapUpdates.region = updates.region;
    if (updates.eventType !== undefined)
        mapUpdates.eventType = updates.eventType;
    if (updates.severity !== undefined)
        mapUpdates.severity = updates.severity;
    if (updates.occurredAt !== undefined) {
        mapUpdates.occurredAt = firestore_1.Timestamp.fromDate(new Date(updates.occurredAt));
    }
    if (updates.expiresAt !== undefined) {
        mapUpdates.expiresAt = firestore_1.Timestamp.fromDate(new Date(updates.expiresAt));
    }
    // Detail-level fields
    if (updates.description !== undefined)
        detailUpdates.description = updates.description;
    if (updates.analysis !== undefined)
        detailUpdates.analysis = updates.analysis;
    if (updates.sources !== undefined)
        detailUpdates.sources = updates.sources;
    if (updates.mediaUrls !== undefined)
        detailUpdates.mediaUrls = updates.mediaUrls;
    if (updates.tags !== undefined)
        detailUpdates.tags = updates.tags;
    // Write updates
    const batch = getFirestoreDb().batch();
    if (Object.keys(mapUpdates).length > 1) { // More than just lastUpdated
        batch.update(mapFeatureRef, mapUpdates);
    }
    if (Object.keys(detailUpdates).length > 1) {
        if (detailsSnap.exists) {
            batch.update(detailsRef, detailUpdates);
        }
        else {
            // Create details doc if it doesn't exist
            batch.set(detailsRef, Object.assign(Object.assign({ id: featureId }, detailUpdates), { createdAt: firestore_1.FieldValue.serverTimestamp(), createdBy: auth.uid }));
        }
    }
    await batch.commit();
    // Compute diff for audit
    const oldState = Object.assign(Object.assign({}, oldMapData), oldDetailsData);
    const newState = Object.assign(Object.assign({}, oldState), updates);
    const diff = computeDiff(oldState, newState);
    // Write audit log
    await writeAuditLog({
        type: 'editor_action',
        action: 'update_feature',
        featureId,
        uid: auth.uid,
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
exports.deleteFeature = (0, with_security_1.adminEndpoint)({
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
        uid: auth.uid,
        eventTimeMs: Date.now(),
        metadata: {
            reason: reason || 'No reason provided',
            deletedData: {
                title: oldData === null || oldData === void 0 ? void 0 : oldData.title,
                region: oldData === null || oldData === void 0 ? void 0 : oldData.region,
                eventType: oldData === null || oldData === void 0 ? void 0 : oldData.eventType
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
exports.getFeatureDetails = (0, with_security_1.adminEndpoint)({
    methods: ['GET'],
    query: zod_1.z.object({
        featureId: zod_1.z.string().min(1).max(100)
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
        feature: Object.assign(Object.assign({}, mapSnap.data()), { details: detailsSnap.exists ? detailsSnap.data() : null })
    });
});
/**
 * List recent audit logs (for admin review)
 */
exports.getAuditLogs = (0, with_security_1.adminEndpoint)({
    methods: ['GET'],
    query: zod_1.z.object({
        featureId: zod_1.z.string().max(100).optional(),
        limit: zod_1.z.coerce.number().min(1).max(100).default(50)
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
    const logs = snapshot.docs.map(doc => (Object.assign({ id: doc.id }, doc.data())));
    res.json({
        success: true,
        logs,
        count: logs.length
    });
});
//# sourceMappingURL=editor-endpoints.js.map