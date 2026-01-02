"use strict";
/**
 * Artifact storage and logging utilities
 * @module narrative/multi-provider-retrieval/storage
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.storeArtifact = storeArtifact;
exports.getCachedArtifact = getCachedArtifact;
exports.logProviderAttempt = logProviderAttempt;
const utils_1 = require("../../utils");
const rtdb_utils_1 = require("../rtdb-utils");
const artifact_schemas_1 = require("../artifact-schemas");
// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT STORAGE
// ═══════════════════════════════════════════════════════════════════════════════
async function storeArtifact(artifact, context) {
    const db = (0, utils_1.getDb)();
    const date = new Date().toISOString().split('T')[0];
    const path = artifact.scope === 'global'
        ? (0, artifact_schemas_1.getArtifactKey)(artifact.artifactType, 'global', undefined, undefined, 'daily', date)
        : artifact.scope === 'region'
            ? (0, artifact_schemas_1.getArtifactKey)(artifact.artifactType, 'region', context.region)
            : (0, artifact_schemas_1.getArtifactKey)(artifact.artifactType, 'market', context.region, context.marketId);
    // CRITICAL: Strip undefined values before RTDB write
    await db.ref(path).set((0, rtdb_utils_1.stripUndefinedDeep)(artifact));
}
// ═══════════════════════════════════════════════════════════════════════════════
// CACHE RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════
async function getCachedArtifact(task, context) {
    const db = (0, utils_1.getDb)();
    const date = new Date().toISOString().split('T')[0];
    const path = task.scope === 'global'
        ? (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'global', undefined, undefined, 'daily', date)
        : task.scope === 'region'
            ? (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'region', context.region)
            : (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'market', context.region, context.marketId);
    const snapshot = await db.ref(path).once('value');
    if (!snapshot.exists())
        return null;
    const artifact = snapshot.val();
    if (task.ttlDays !== null) {
        const daysDiff = (Date.now() - new Date(artifact.asOf).getTime()) / (1000 * 60 * 60 * 24);
        if (daysDiff > task.ttlDays)
            return null;
    }
    return artifact;
}
// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDER ATTEMPT LOGGING
// ═══════════════════════════════════════════════════════════════════════════════
async function logProviderAttempt(context, task, providerName, result) {
    const db = (0, utils_1.getDb)();
    const runId = `attempt_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    const logEntry = {
        runId,
        timestamp: new Date().toISOString(),
        marketId: context.marketId,
        region: context.region,
        artifactType: task.artifactType,
        provider: providerName,
        success: result.success,
        durationMs: result.durationMs
    };
    if (result.error)
        logEntry.error = result.error;
    await db.ref(`narratives/retrieval_logs/${context.region}/${context.marketId}/${runId}`).set((0, rtdb_utils_1.stripUndefinedDeep)(logEntry));
}
//# sourceMappingURL=storage.js.map