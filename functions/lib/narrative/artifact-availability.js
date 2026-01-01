"use strict";
/**
 * ARTIFACT AVAILABILITY V2 — TTL and Global Bucket Support
 *
 * Checks artifact availability with:
 * - TTL-based freshness checking
 * - Global bucket support (daily/weekly/monthly)
 * - MissingArtifact record generation with whyItMatters
 *
 * @version 2.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMarketArtifacts = exports.checkAllArtifacts = void 0;
exports.checkArtifactAvailabilityV2 = checkArtifactAvailabilityV2;
exports.checkAllArtifactsV2 = checkAllArtifactsV2;
exports.checkGlobalBuckets = checkGlobalBuckets;
exports.getGlobalArtifact = getGlobalArtifact;
exports.getLatestGlobalArtifact = getLatestGlobalArtifact;
exports.getGlobalArtifactHistory = getGlobalArtifactHistory;
exports.formatMissingDataForNarrative = formatMissingDataForNarrative;
exports.getMarketArtifactsV2 = getMarketArtifactsV2;
exports.clearMarketArtifactsV2 = clearMarketArtifactsV2;
const utils_1 = require("../utils");
const artifact_schemas_1 = require("./artifact-schemas");
const information_blueprints_1 = require("./information-blueprints");
// ═══════════════════════════════════════════════════════════════════════════════
// CORE AVAILABILITY CHECK
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Check availability of a single artifact
 */
async function checkArtifactAvailabilityV2(task, context) {
    const db = (0, utils_1.getDb)();
    // Determine path based on scope
    let artifact = null;
    if (task.scope === 'global') {
        // Check global buckets (daily first, then weekly, then monthly)
        artifact = await checkGlobalBuckets(task.artifactType, ['daily', 'weekly', 'monthly']);
    }
    else if (task.scope === 'region') {
        const path = (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'region', context.region);
        const snapshot = await db.ref(path).once('value');
        if (snapshot.exists()) {
            artifact = snapshot.val();
        }
    }
    else {
        const path = (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'market', context.region, context.marketId);
        const snapshot = await db.ref(path).once('value');
        if (snapshot.exists()) {
            artifact = snapshot.val();
        }
    }
    // Not found
    if (!artifact) {
        return {
            artifactType: task.artifactType,
            scope: task.scope,
            status: 'MISSING',
            ttlDays: task.ttlDays,
            requiresRetrieval: true,
            missing: {
                artifactType: task.artifactType,
                scope: task.scope,
                region: context.region,
                marketId: context.marketId,
                status: 'MISSING',
                required: task.required,
                reason: 'Not found in database',
                whyItMatters: task.whyItMatters
            }
        };
    }
    // Check freshness
    const asOf = artifact.asOf;
    const daysOld = calculateDaysOld(asOf);
    const isStale = task.ttlDays !== null && daysOld > task.ttlDays;
    if (isStale) {
        return {
            artifactType: task.artifactType,
            scope: task.scope,
            status: 'STALE',
            artifact,
            ttlDays: task.ttlDays,
            retrievedAt: artifact.retrievedAt,
            asOf: artifact.asOf,
            daysOld,
            requiresRetrieval: true,
            missing: {
                artifactType: task.artifactType,
                scope: task.scope,
                region: context.region,
                marketId: context.marketId,
                status: 'STALE',
                required: task.required,
                reason: `Data is ${Math.round(daysOld)} days old (TTL: ${task.ttlDays} days)`,
                whyItMatters: task.whyItMatters,
                staleData: artifact
            }
        };
    }
    // Available and fresh
    return {
        artifactType: task.artifactType,
        scope: task.scope,
        status: 'AVAILABLE',
        artifact,
        ttlDays: task.ttlDays,
        retrievedAt: artifact.retrievedAt,
        asOf: artifact.asOf,
        daysOld,
        requiresRetrieval: false
    };
}
/**
 * Check all artifacts for an event class
 */
async function checkAllArtifactsV2(context) {
    const blueprint = (0, information_blueprints_1.getBlueprintV2)(context.eventClass);
    const available = [];
    const stale = [];
    const missing = [];
    const artifacts = {};
    const missingArtifacts = [];
    for (const task of blueprint.retrievalTasks) {
        const result = await checkArtifactAvailabilityV2(task, context);
        switch (result.status) {
            case 'AVAILABLE':
                available.push(result);
                if (result.artifact) {
                    artifacts[task.artifactType] = result.artifact;
                }
                break;
            case 'STALE':
                stale.push(result);
                if (result.artifact) {
                    artifacts[task.artifactType] = result.artifact; // Include stale data
                }
                if (result.missing) {
                    missingArtifacts.push(result.missing);
                }
                break;
            case 'MISSING':
            case 'UNRETRIEVABLE':
                missing.push(result);
                if (result.missing) {
                    missingArtifacts.push(result.missing);
                }
                break;
        }
    }
    const requiresRetrieval = [...stale, ...missing].filter(r => r.requiresRetrieval).length;
    return {
        marketContext: context,
        eventClass: context.eventClass,
        available,
        stale,
        missing,
        summary: {
            total: blueprint.retrievalTasks.length,
            available: available.length,
            stale: stale.length,
            missing: missing.length,
            requiresRetrieval
        },
        artifacts,
        missingArtifacts
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// GLOBAL BUCKET HANDLING
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Check global buckets for freshest artifact
 */
async function checkGlobalBuckets(artifactType, buckets) {
    const db = (0, utils_1.getDb)();
    for (const bucket of buckets) {
        // Get most recent entry in bucket
        const bucketPath = `narratives/artifacts/global/${artifactType}/${bucket}`;
        const snapshot = await db.ref(bucketPath)
            .orderByKey()
            .limitToLast(1)
            .once('value');
        if (snapshot.exists()) {
            const entries = snapshot.val();
            const keys = Object.keys(entries);
            if (keys.length > 0) {
                return entries[keys[0]];
            }
        }
    }
    // Also check legacy path without bucket
    const legacyPath = `narratives/artifacts/global/${artifactType}`;
    const legacySnapshot = await db.ref(legacyPath).once('value');
    if (legacySnapshot.exists()) {
        const val = legacySnapshot.val();
        // Check if it's an artifact (has artifactType) vs a bucket container
        if (val.artifactType) {
            return val;
        }
    }
    return null;
}
/**
 * Get artifact from specific bucket and date
 */
async function getGlobalArtifact(artifactType, bucket, date) {
    const db = (0, utils_1.getDb)();
    const path = (0, artifact_schemas_1.getArtifactKey)(artifactType, 'global', undefined, undefined, bucket, date);
    const snapshot = await db.ref(path).once('value');
    return snapshot.exists() ? snapshot.val() : null;
}
/**
 * Get latest global artifact
 */
async function getLatestGlobalArtifact(artifactType) {
    return checkGlobalBuckets(artifactType, ['daily', 'weekly', 'monthly']);
}
/**
 * Get global artifact history (for trends)
 */
async function getGlobalArtifactHistory(artifactType, bucket, limit = 30) {
    const db = (0, utils_1.getDb)();
    const bucketPath = `narratives/artifacts/global/${artifactType}/${bucket}`;
    const snapshot = await db.ref(bucketPath)
        .orderByKey()
        .limitToLast(limit)
        .once('value');
    if (!snapshot.exists()) {
        return [];
    }
    const entries = snapshot.val();
    return Object.values(entries);
}
// ═══════════════════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Calculate days since asOf date
 */
function calculateDaysOld(asOf) {
    const asOfDate = new Date(asOf);
    const now = new Date();
    return (now.getTime() - asOfDate.getTime()) / (1000 * 60 * 60 * 24);
}
/**
 * Format missing artifacts for narrative missingData field
 */
function formatMissingDataForNarrative(missingArtifacts) {
    return missingArtifacts.map(m => {
        if (m.status === 'STALE') {
            return `${m.artifactType}: ${m.reason} — ${m.whyItMatters}`;
        }
        return `${m.artifactType}: Not available — ${m.whyItMatters}`;
    });
}
/**
 * Get all market artifacts (fresh + stale)
 */
async function getMarketArtifactsV2(region, marketId) {
    const db = (0, utils_1.getDb)();
    const path = `narratives/artifacts/${region}/${marketId}`;
    const snapshot = await db.ref(path).once('value');
    if (!snapshot.exists()) {
        return {};
    }
    return snapshot.val();
}
/**
 * Clear market artifacts (for testing)
 */
async function clearMarketArtifactsV2(region, marketId) {
    const db = (0, utils_1.getDb)();
    const path = `narratives/artifacts/${region}/${marketId}`;
    await db.ref(path).remove();
}
// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════
/** @deprecated Use checkAllArtifactsV2 instead */
exports.checkAllArtifacts = checkAllArtifactsV2;
/** @deprecated Use getMarketArtifactsV2 instead */
exports.getMarketArtifacts = getMarketArtifactsV2;
// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS (all items exported inline above)
// ═══════════════════════════════════════════════════════════════════════════════
//# sourceMappingURL=artifact-availability.js.map