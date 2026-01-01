"use strict";
/**
 * ARTIFACT RETRIEVER V2 — Provider-Ready
 *
 * Retrieves factual artifacts using query templates and blueprints.
 * Designed with provider interface so Valyu can be plugged in later.
 *
 * ARCHITECTURE:
 * 1. Take tasks from blueprint
 * 2. Compile queries from templates
 * 3. Retrieve via provider (LLM for now, Valyu later)
 * 4. Extract structured facts into typed artifact values
 * 5. Validate with Zod
 * 6. Write to RTDB
 *
 * @version 2.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.storeArtifact = exports.retrieveArtifacts = exports.ManualDataProvider = exports.ValyuRetrievalProvider = exports.LLMRetrievalProvider = void 0;
exports.getProvider = getProvider;
exports.executeTask = executeTask;
exports.executeAllTasks = executeAllTasks;
exports.storeArtifactV2 = storeArtifactV2;
exports.getCachedArtifact = getCachedArtifact;
exports.containsForbiddenContent = containsForbiddenContent;
const firebase_functions_1 = require("firebase-functions");
const params_1 = require("firebase-functions/params");
const utils_1 = require("../utils");
const rtdb_utils_1 = require("./rtdb-utils");
const artifact_schemas_1 = require("./artifact-schemas");
const information_blueprints_1 = require("./information-blueprints");
const query_templates_1 = require("./query-templates");
const geminiApiKey = (0, params_1.defineSecret)('GEMINI_API_KEY');
// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDERS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * LLM-based retrieval provider (default)
 * Uses Gemini to search and extract facts
 */
class LLMRetrievalProvider {
    constructor() {
        this.name = 'llm';
    }
    async retrieve(query, constraints) {
        var _a, _b, _c, _d, _e;
        try {
            const apiKey = geminiApiKey.value();
            const systemPrompt = `You are a research assistant retrieving factual information.

RULES:
1. Return ONLY factual information from reliable sources
2. Do NOT include predictions, forecasts, or probability estimates
3. Do NOT use words like "likely", "unlikely", "expected to", "on track to"
4. Include source attribution for each fact
5. Prefer recent information within the last ${constraints.recencyDays} days
6. Prioritize sources from: ${constraints.preferredTiers.join(', ')} tier

EXTRACTION HINTS:
${constraints.extractionHints.map(h => `- ${h}`).join('\n')}

OUTPUT FORMAT:
Return a JSON object with:
{
  "facts": [
    {
      "fact": "...",
      "source": "...",
      "date": "YYYY-MM-DD",
      "confidence": "high|medium|low"
    }
  ],
  "summary": "Brief factual summary"
}`;
            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{
                            role: 'user',
                            parts: [{ text: `${systemPrompt}\n\nQuery: ${query}` }]
                        }],
                    generationConfig: {
                        temperature: 0.1,
                        maxOutputTokens: 2048
                    }
                })
            });
            if (!response.ok) {
                return {
                    success: false,
                    sources: [],
                    error: `API error: ${response.status}`
                };
            }
            const data = await response.json();
            const text = ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
            // Parse JSON from response
            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (!jsonMatch) {
                return {
                    success: false,
                    sources: [],
                    error: 'No valid JSON in response'
                };
            }
            const parsed = JSON.parse(jsonMatch[0]);
            // Convert to source documents - avoid undefined values
            const sources = (parsed.facts || []).map((fact) => {
                const doc = {
                    content: fact.fact || '',
                    tier: fact.confidence === 'high' ? 'A' : fact.confidence === 'medium' ? 'B' : 'C'
                };
                if (fact.source)
                    doc.publisher = fact.source;
                if (fact.date)
                    doc.publishedAt = fact.date;
                return doc;
            });
            // Add summary as a source
            if (parsed.summary) {
                sources.unshift({
                    content: parsed.summary,
                    tier: 'B'
                });
            }
            return {
                success: true,
                sources
            };
        }
        catch (error) {
            firebase_functions_1.logger.error('[LLMProvider] Retrieval failed:', error.message);
            return {
                success: false,
                sources: [],
                error: error.message
            };
        }
    }
}
exports.LLMRetrievalProvider = LLMRetrievalProvider;
/**
 * Valyu retrieval provider (placeholder)
 * TODO: Implement when Valyu keys are available
 */
class ValyuRetrievalProvider {
    constructor() {
        this.name = 'valyu';
    }
    async retrieve(query, constraints) {
        // Placeholder - swap in actual Valyu API when ready
        firebase_functions_1.logger.warn('[ValyuProvider] Not implemented, falling back to LLM');
        const llmProvider = new LLMRetrievalProvider();
        return llmProvider.retrieve(query, constraints);
    }
}
exports.ValyuRetrievalProvider = ValyuRetrievalProvider;
/**
 * Manual data provider (for testing/seeding)
 */
class ManualDataProvider {
    constructor() {
        this.name = 'manual';
        this.data = new Map();
    }
    setData(query, sources) {
        this.data.set(query, sources);
    }
    async retrieve(query, constraints) {
        const sources = this.data.get(query);
        if (sources) {
            return { success: true, sources };
        }
        return {
            success: false,
            sources: [],
            error: 'No manual data for query'
        };
    }
}
exports.ManualDataProvider = ManualDataProvider;
// Provider registry
const PROVIDERS = {
    llm: new LLMRetrievalProvider(),
    valyu: new ValyuRetrievalProvider(),
    manual: new ManualDataProvider()
};
/**
 * Get a retrieval provider by name
 */
function getProvider(name) {
    const provider = PROVIDERS[name];
    if (!provider) {
        firebase_functions_1.logger.warn(`[Retriever] Unknown provider ${name}, using llm`);
        return PROVIDERS.llm;
    }
    return provider;
}
// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Extract structured artifact from sources using LLM
 */
async function extractArtifact(task, sources, context) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j;
    try {
        const apiKey = geminiApiKey.value();
        const sourcesText = sources.map((s, i) => `Source ${i + 1}: ${s.publisher || 'Unknown'} (${s.publishedAt || 'Unknown date'})\n${s.content}`).join('\n\n');
        const extractionPrompt = `Extract structured data for artifact type: ${task.artifactType}

SOURCES:
${sourcesText}

RULES:
1. Extract ONLY facts present in sources
2. Do NOT add information not in sources
3. Do NOT use probability language
4. Use ISO date format (YYYY-MM-DD)
5. Return valid JSON matching the artifact schema

Return a JSON object with the extracted value for this artifact type.`;
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{
                        role: 'user',
                        parts: [{ text: extractionPrompt }]
                    }],
                generationConfig: {
                    temperature: 0.1,
                    maxOutputTokens: 2048
                }
            })
        });
        if (!response.ok) {
            return { error: `Extraction API error: ${response.status}` };
        }
        const data = await response.json();
        const text = ((_e = (_d = (_c = (_b = (_a = data.candidates) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.content) === null || _c === void 0 ? void 0 : _c.parts) === null || _d === void 0 ? void 0 : _d[0]) === null || _e === void 0 ? void 0 : _e.text) || '';
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
            return { error: 'No valid JSON in extraction response' };
        }
        const extractedValue = JSON.parse(jsonMatch[0]);
        // Build artifact envelope WITHOUT undefined values
        const now = new Date().toISOString();
        const artifact = {
            artifactType: task.artifactType,
            scope: task.scope,
            asOf: ((_f = sources[0]) === null || _f === void 0 ? void 0 : _f.publishedAt) || now,
            retrievedAt: now,
            ttlDays: task.ttlDays,
            source: {
                provider: 'llm',
                tier: ((_g = sources[0]) === null || _g === void 0 ? void 0 : _g.tier) || 'C'
            },
            extraction: {
                method: 'llm_extract',
                extractorModel: 'gemini-2.0-flash'
            },
            value: extractedValue
        };
        // CRITICAL: Only add region/marketId for non-global scope
        if (task.scope !== 'global') {
            artifact.region = context.region;
            if (task.scope === 'market')
                artifact.marketId = context.marketId;
        }
        // Add optional source fields only if present
        if ((_h = sources[0]) === null || _h === void 0 ? void 0 : _h.publisher)
            artifact.source.publisher = sources[0].publisher;
        if ((_j = sources[0]) === null || _j === void 0 ? void 0 : _j.publishedAt)
            artifact.source.publishedAt = sources[0].publishedAt;
        // Validate
        const validation = (0, artifact_schemas_1.validateArtifactV2)(task.artifactType, artifact);
        if (!validation.valid) {
            firebase_functions_1.logger.warn(`[Retriever] Artifact validation warnings:`, validation.errors);
            // Continue anyway - validation warnings don't block
        }
        return { artifact: artifact };
    }
    catch (error) {
        firebase_functions_1.logger.error('[Retriever] Extraction failed:', error.message);
        return { error: error.message };
    }
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN RETRIEVAL FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Execute a single retrieval task
 */
async function executeTask(task, context, providerName = 'llm') {
    const startTime = Date.now();
    try {
        // Compile query
        const params = task.getParams(context);
        const { query, template } = (0, query_templates_1.compileQuery)(task.queryTemplateId, params);
        firebase_functions_1.logger.info(`[Retriever] Executing task ${task.artifactType} with query: ${query.substring(0, 100)}...`);
        // Get provider
        const provider = getProvider(providerName);
        // Build constraints
        const constraints = {
            maxSources: template.maxSources,
            preferredTiers: task.tierPreferences,
            domainAllowlist: template.domainAllowlist,
            domainBlocklist: template.domainBlocklist,
            recencyDays: template.defaultRecencyDays,
            extractionHints: template.extractionHints
        };
        // Retrieve
        const response = await provider.retrieve(query, constraints);
        if (!response.success || response.sources.length === 0) {
            return {
                task,
                success: false,
                missing: {
                    artifactType: task.artifactType,
                    scope: task.scope,
                    region: context.region,
                    marketId: context.marketId,
                    status: 'UNRETRIEVABLE',
                    required: task.required,
                    reason: response.error || 'No sources found',
                    whyItMatters: task.whyItMatters,
                    lastAttemptedAt: new Date().toISOString()
                },
                error: response.error,
                durationMs: Date.now() - startTime
            };
        }
        // Extract artifact
        const { artifact, error: extractionError } = await extractArtifact(task, response.sources, context);
        if (!artifact) {
            return {
                task,
                success: false,
                missing: {
                    artifactType: task.artifactType,
                    scope: task.scope,
                    region: context.region,
                    marketId: context.marketId,
                    status: 'UNRETRIEVABLE',
                    required: task.required,
                    reason: extractionError || 'Extraction failed',
                    whyItMatters: task.whyItMatters,
                    lastAttemptedAt: new Date().toISOString()
                },
                error: extractionError,
                durationMs: Date.now() - startTime
            };
        }
        // Store artifact
        await storeArtifactV2(artifact, context);
        firebase_functions_1.logger.info(`[Retriever] Successfully retrieved ${task.artifactType}`);
        return {
            task,
            success: true,
            artifact,
            durationMs: Date.now() - startTime
        };
    }
    catch (error) {
        firebase_functions_1.logger.error(`[Retriever] Task ${task.artifactType} failed:`, error.message);
        return {
            task,
            success: false,
            missing: {
                artifactType: task.artifactType,
                scope: task.scope,
                region: context.region,
                marketId: context.marketId,
                status: 'UNRETRIEVABLE',
                required: task.required,
                reason: error.message,
                whyItMatters: task.whyItMatters,
                lastAttemptedAt: new Date().toISOString()
            },
            error: error.message,
            durationMs: Date.now() - startTime
        };
    }
}
/**
 * Execute all retrieval tasks for an event class
 */
async function executeAllTasks(context, options = {}) {
    const { providerName = 'llm', skipCached = true, requiredOnly = false } = options;
    const startTime = Date.now();
    const blueprint = (0, information_blueprints_1.getBlueprintV2)(context.eventClass);
    let tasks = blueprint.retrievalTasks;
    if (requiredOnly) {
        tasks = tasks.filter(t => t.required);
    }
    const results = [];
    let skipped = 0;
    for (const task of tasks) {
        // Check cache if skipCached
        if (skipCached) {
            const cached = await getCachedArtifact(task, context);
            if (cached) {
                firebase_functions_1.logger.info(`[Retriever] Using cached ${task.artifactType}`);
                results.push({
                    task,
                    success: true,
                    artifact: cached,
                    durationMs: 0
                });
                skipped++;
                continue;
            }
        }
        // Execute task
        const result = await executeTask(task, context, providerName);
        results.push(result);
        // Rate limit between tasks
        await new Promise(resolve => setTimeout(resolve, 500));
    }
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    // Log retrieval
    await logRetrievalRun(context, results);
    return {
        marketContext: context,
        eventClass: context.eventClass,
        results,
        summary: {
            total: tasks.length,
            successful,
            failed,
            skipped
        },
        durationMs: Date.now() - startTime
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Store artifact to RTDB
 */
async function storeArtifactV2(artifact, context) {
    const db = (0, utils_1.getDb)();
    let path;
    if (artifact.scope === 'global') {
        // Global artifacts use daily bucket
        const date = new Date().toISOString().split('T')[0];
        path = (0, artifact_schemas_1.getArtifactKey)(artifact.artifactType, 'global', undefined, undefined, 'daily', date);
    }
    else if (artifact.scope === 'region') {
        path = (0, artifact_schemas_1.getArtifactKey)(artifact.artifactType, 'region', context.region);
    }
    else {
        path = (0, artifact_schemas_1.getArtifactKey)(artifact.artifactType, 'market', context.region, context.marketId);
    }
    await db.ref(path).set((0, rtdb_utils_1.stripUndefinedDeep)(artifact));
    firebase_functions_1.logger.info(`[Retriever] Stored artifact at ${path}`);
}
/**
 * Get cached artifact if fresh
 */
async function getCachedArtifact(task, context) {
    const db = (0, utils_1.getDb)();
    let path;
    if (task.scope === 'global') {
        // Check latest daily bucket
        const date = new Date().toISOString().split('T')[0];
        path = (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'global', undefined, undefined, 'daily', date);
    }
    else if (task.scope === 'region') {
        path = (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'region', context.region);
    }
    else {
        path = (0, artifact_schemas_1.getArtifactKey)(task.artifactType, 'market', context.region, context.marketId);
    }
    const snapshot = await db.ref(path).once('value');
    if (!snapshot.exists()) {
        return null;
    }
    const artifact = snapshot.val();
    // Check freshness
    if (task.ttlDays !== null) {
        const asOf = new Date(artifact.asOf);
        const now = new Date();
        const daysDiff = (now.getTime() - asOf.getTime()) / (1000 * 60 * 60 * 24);
        if (daysDiff > task.ttlDays) {
            return null; // Stale
        }
    }
    return artifact;
}
/**
 * Log retrieval run for audit
 */
async function logRetrievalRun(context, results) {
    const db = (0, utils_1.getDb)();
    const runId = `run_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const logEntry = {
        runId,
        marketId: context.marketId,
        region: context.region,
        eventClass: context.eventClass,
        timestamp: new Date().toISOString(),
        results: results.map(r => {
            const entry = {
                artifactType: r.task.artifactType,
                success: r.success,
                durationMs: r.durationMs
            };
            // Only add error if present
            if (r.error)
                entry.error = r.error;
            return entry;
        }),
        summary: {
            total: results.length,
            successful: results.filter(r => r.success).length,
            failed: results.filter(r => !r.success).length
        }
    };
    await db.ref(`narratives/retrieval_logs/${context.region}/${context.marketId}/${runId}`).set((0, rtdb_utils_1.stripUndefinedDeep)(logEntry));
}
// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════
/** @deprecated Use executeAllTasks instead */
exports.retrieveArtifacts = executeAllTasks;
/** @deprecated Use storeArtifactV2 instead */
exports.storeArtifact = storeArtifactV2;
/** Check if content contains forbidden language */
function containsForbiddenContent(text) {
    const forbiddenPatterns = [
        { pattern: /\b(?:will|would|shall)\s+(?:likely|probably|definitely|certainly)\b/i, name: 'prediction language' },
        { pattern: /\b(?:guaranteed|certain|inevitable)\b/i, name: 'certainty language' },
        { pattern: /\bprediction[s]?\b/i, name: 'prediction term' },
        { pattern: /\bforecast[s]?\b/i, name: 'forecast term' },
        { pattern: /\b(?:we predict|we forecast|we expect)\b/i, name: 'predictive assertion' }
    ];
    const violations = [];
    for (const { pattern, name } of forbiddenPatterns) {
        if (pattern.test(text)) {
            violations.push(`Contains ${name}`);
        }
    }
    return {
        forbidden: violations.length > 0,
        violations
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS (all items exported inline above)
// ═══════════════════════════════════════════════════════════════════════════════
//# sourceMappingURL=artifact-retriever.js.map