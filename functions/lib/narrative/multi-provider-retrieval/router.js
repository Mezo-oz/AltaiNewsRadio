"use strict";
/**
 * Provider routing logic
 * @module narrative/multi-provider-retrieval/router
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROVIDERS = void 0;
exports.routeToProvider = routeToProvider;
exports.executeAllTasksWithRouting = executeAllTasksWithRouting;
const firebase_functions_1 = require("firebase-functions");
const config_1 = require("./config");
const artifact_schemas_1 = require("../artifact-schemas");
const information_blueprints_1 = require("../information-blueprints");
const storage_1 = require("./storage");
const providers_1 = require("./providers");
// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDER REGISTRY (8 CLASSES - NO BING)
// ═══════════════════════════════════════════════════════════════════════════════
exports.PROVIDERS = {
    DirectDataProvider: new providers_1.DirectDataProvider(),
    GovernmentFeedProvider: new providers_1.GovernmentFeedProvider(),
    ISWProvider: new providers_1.ISWProvider(),
    HumanitarianProvider: new providers_1.HumanitarianProvider(),
    ExaProvider: new providers_1.ExaProvider(),
    NewsProvider: new providers_1.NewsProvider(),
    ValyuProvider: new providers_1.ValyuProvider(),
    LLMFallbackProvider: new providers_1.LLMFallbackProvider()
};
// ═══════════════════════════════════════════════════════════════════════════════
// SINGLE TASK ROUTER
// ═══════════════════════════════════════════════════════════════════════════════
async function routeToProvider(task, context) {
    const startTime = Date.now();
    const artifactType = task.artifactType;
    const providerChain = config_1.PROVIDER_MAP[artifactType];
    if (!(providerChain === null || providerChain === void 0 ? void 0 : providerChain.length)) {
        return {
            success: false,
            missing: createMissingArtifact(task, context, 'No providers configured'),
            providersAttempted: [],
            errors: [`No providers for ${artifactType}`],
            durationMs: Date.now() - startTime
        };
    }
    const providersAttempted = [];
    const errors = [];
    let tierASucceeded = false;
    for (const { providerName, required } of providerChain) {
        const provider = exports.PROVIDERS[providerName];
        if (!provider) {
            errors.push(`${providerName} not found`);
            continue;
        }
        // HARD ASSERTION: Valyu forbidden list
        if (providerName === 'ValyuProvider' && config_1.VALYU_FORBIDDEN_ARTIFACTS.includes(artifactType)) {
            const errorMsg = `CRITICAL: Valyu forbidden for artifact ${artifactType}. This is a configuration error.`;
            firebase_functions_1.logger.error('[Router]', errorMsg);
            throw new Error(errorMsg);
        }
        // HARD ASSERTION: LLM fallback only for general_context
        if (providerName === 'LLMFallbackProvider' && artifactType !== 'general_context') {
            const errorMsg = `CRITICAL: LLM fallback only permitted for general_context, not ${artifactType}. This is a configuration error.`;
            firebase_functions_1.logger.error('[Router]', errorMsg);
            throw new Error(errorMsg);
        }
        // RULE: If Tier A succeeded, skip Tier B/C
        if (tierASucceeded && provider.tier !== 'A')
            continue;
        if (!provider.isAvailable()) {
            errors.push(`${providerName}: unavailable`);
            continue;
        }
        providersAttempted.push(providerName);
        const result = await provider.retrieve(task, context);
        await (0, storage_1.logProviderAttempt)(context, task, providerName, result);
        if (result.success && result.artifact) {
            const validation = (0, artifact_schemas_1.validateArtifactV2)(artifactType, result.artifact);
            if (!validation.valid) {
                errors.push(`${providerName}: validation failed`);
                continue;
            }
            if (provider.tier === 'A')
                tierASucceeded = true;
            return { success: true, artifact: result.artifact, providersAttempted, providerUsed: providerName, errors, durationMs: Date.now() - startTime };
        }
        errors.push(`${providerName}: ${result.error}`);
        if (required)
            break;
    }
    return {
        success: false,
        missing: createMissingArtifact(task, context, errors.join('; ')),
        providersAttempted,
        errors,
        durationMs: Date.now() - startTime
    };
}
function createMissingArtifact(task, context, reason) {
    const missing = {
        artifactType: task.artifactType,
        scope: task.scope,
        status: 'UNRETRIEVABLE',
        required: task.required,
        reason,
        whyItMatters: task.whyItMatters,
        lastAttemptedAt: new Date().toISOString()
    };
    if (task.scope !== 'global') {
        missing.region = context.region;
        if (task.scope === 'market')
            missing.marketId = context.marketId;
    }
    return missing;
}
// ═══════════════════════════════════════════════════════════════════════════════
// BATCH RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════
async function executeAllTasksWithRouting(context, options = {}) {
    const { skipCached = true, requiredOnly = false } = options;
    const startTime = Date.now();
    const blueprint = (0, information_blueprints_1.getBlueprintV2)(context.eventClass);
    let tasks = blueprint.retrievalTasks;
    if (requiredOnly)
        tasks = tasks.filter(t => t.required);
    const results = [];
    const artifacts = {};
    const missingArtifacts = [];
    const providersUsed = new Set();
    const providerCounts = {};
    for (const task of tasks) {
        if (skipCached) {
            const cached = await (0, storage_1.getCachedArtifact)(task, context);
            if (cached) {
                artifacts[task.artifactType] = cached;
                results.push({ success: true, artifact: cached, providersAttempted: [], providerUsed: 'cache', errors: [], durationMs: 0 });
                providerCounts['cache'] = (providerCounts['cache'] || 0) + 1;
                continue;
            }
        }
        const result = await routeToProvider(task, context);
        results.push(result);
        if (result.success && result.artifact) {
            artifacts[task.artifactType] = result.artifact;
            if (result.providerUsed) {
                providersUsed.add(result.providerUsed);
                providerCounts[result.providerUsed] = (providerCounts[result.providerUsed] || 0) + 1;
            }
            await (0, storage_1.storeArtifact)(result.artifact, context);
        }
        else if (result.missing) {
            missingArtifacts.push(result.missing);
        }
        await new Promise(r => setTimeout(r, 300));
    }
    return {
        marketContext: context,
        results,
        artifacts,
        missingArtifacts,
        summary: {
            total: tasks.length,
            successful: results.filter(r => r.success).length,
            failed: results.filter(r => !r.success).length,
            providersUsed: Array.from(providersUsed),
            providerCounts
        },
        durationMs: Date.now() - startTime
    };
}
//# sourceMappingURL=router.js.map