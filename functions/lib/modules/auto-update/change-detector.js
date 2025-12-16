"use strict";
/**
 * LLM-Based Change Detection
 * Analyzes news against current data to detect required updates
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectChanges = detectChanges;
exports.verifyPatch = verifyPatch;
exports.calculateSourceConfidence = calculateSourceConfidence;
exports.processRegionPatches = processRegionPatches;
exports.runChangeDetectionPipeline = runChangeDetectionPipeline;
const openai_1 = __importDefault(require("openai"));
const news_fetcher_1 = require("./news-fetcher");
// ============================================================================
// CONFIGURATION
// ============================================================================
const CHANGE_DETECTION_SYSTEM_PROMPT = `You are a world-state change detector for a geopolitical intelligence system.

Your job is to analyze recent news and determine if any CONFIRMED, FACTUAL changes have occurred that require updating our structured data files.

ONLY output changes that are:
1. CONFIRMED by the news (not speculation or predictions)
2. SIGNIFICANT (leadership changes, major events, territorial changes, etc.)
3. FACTUAL (verifiable events that have already happened)

DO NOT output changes for:
- Speculation or predictions
- Opinion pieces
- Minor events that don't affect the data model
- Events that are already in the data

You will receive:
1. Recent news items with titles, sources, and dates
2. The current structured data for the region

Output a JSON array of patch operations. Each patch must include:
- file: The file to update (e.g., "actors/russia.json")
- operation: "update", "append", "append_event", "update_indicator", or "remove"
- path: The JSON path to modify (e.g., "leaders[0].name" or "events")
- oldValue: The current value (for update operations)
- newValue: The new value
- reason: A clear explanation citing specific sources
- sources: Array of source names that confirm this
- confidence: "high" (2+ trusted sources), "medium" (1 trusted source), or "low" (no trusted sources)

If no updates are needed, output an empty array: []

IMPORTANT:
- Be CONSERVATIVE - only output changes you are CERTAIN about
- Leadership changes require explicit confirmation (not just "expected" or "likely")
- Deaths require explicit confirmation
- For scores/indicators, only update if there's clear evidence of significant change
- Always prefer NO CHANGE over UNCERTAIN CHANGE`;
const VERIFICATION_SYSTEM_PROMPT = `You are a fact-checker for a geopolitical intelligence system.

You will receive a proposed update to our structured data along with the news that supposedly supports it.

Your job is to VERIFY that:
1. The change is ACTUALLY supported by the news provided
2. The news sources are credible and consistent
3. The event has ACTUALLY occurred (not predicted/expected)
4. The change is correctly formatted

Output a JSON object with:
{
  "verified": true/false,
  "confidence": "high"/"medium"/"low",
  "issues": ["list of any problems found"],
  "recommendation": "apply"/"reject"/"needs_review"
}

Be STRICT. If there's ANY doubt, recommend "reject" or "needs_review".`;
// ============================================================================
// CHANGE DETECTION
// ============================================================================
/**
 * Detect changes needed based on news
 */
async function detectChanges(region, news, currentData, openaiApiKey) {
    var _a, _b, _c;
    const openai = new openai_1.default({ apiKey: openaiApiKey });
    // Prepare news summary
    const newsSummary = news.map(n => ({
        title: n.title,
        source: n.source,
        date: n.publishedAt,
        url: n.url,
    }));
    // Create the prompt
    const userPrompt = `
REGION: ${region}

RECENT NEWS (${news.length} items):
${JSON.stringify(newsSummary, null, 2)}

CURRENT DATA:

ACTORS:
${JSON.stringify(currentData.actors, null, 2)}

INDICATORS (summary):
${JSON.stringify({
        political: Object.keys(currentData.indicators.political || {}),
        economic: Object.keys(currentData.indicators.economic || {}),
        military: Object.keys(currentData.indicators.military || {}),
        composite: currentData.indicators.composite,
    }, null, 2)}

RECENT TIMELINE EVENTS (last 5):
${JSON.stringify((_a = currentData.timelines.events) === null || _a === void 0 ? void 0 : _a.slice(-5), null, 2)}

Analyze the news and output ONLY confirmed changes as a JSON array of patch operations.
If no changes are needed, output: []
`;
    try {
        const response = await openai.chat.completions.create({
            model: 'gpt-4o',
            messages: [
                { role: 'system', content: CHANGE_DETECTION_SYSTEM_PROMPT },
                { role: 'user', content: userPrompt },
            ],
            temperature: 0.1, // Low temperature for factual consistency
            response_format: { type: 'json_object' },
        });
        const content = (_c = (_b = response.choices[0]) === null || _b === void 0 ? void 0 : _b.message) === null || _c === void 0 ? void 0 : _c.content;
        if (!content) {
            console.log('No content in LLM response');
            return [];
        }
        // Parse the response
        let parsed;
        try {
            parsed = JSON.parse(content);
        }
        catch (e) {
            console.error('Failed to parse LLM response:', content);
            return [];
        }
        // Handle both array and object with patches key
        const patches = Array.isArray(parsed)
            ? parsed
            : (parsed.patches || []);
        // Validate each patch has required fields
        const validPatches = patches.filter(p => p.file &&
            p.operation &&
            p.path &&
            p.newValue !== undefined &&
            p.reason &&
            Array.isArray(p.sources));
        console.log(`Detected ${validPatches.length} potential changes for ${region}`);
        return validPatches;
    }
    catch (error) {
        console.error('Error in change detection:', error);
        return [];
    }
}
// ============================================================================
// VERIFICATION
// ============================================================================
/**
 * Verify a proposed patch with a second LLM call
 */
async function verifyPatch(patch, news, openaiApiKey) {
    var _a, _b;
    const openai = new openai_1.default({ apiKey: openaiApiKey });
    // Filter news to only relevant items
    const relevantNews = news.filter(n => {
        const text = `${n.title} ${n.description}`.toLowerCase();
        const patchText = `${patch.reason} ${JSON.stringify(patch.newValue)}`.toLowerCase();
        const keywords = patchText.split(/\s+/).filter(w => w.length > 4);
        return keywords.some(kw => text.includes(kw));
    });
    const userPrompt = `
PROPOSED UPDATE:
${JSON.stringify(patch, null, 2)}

SUPPORTING NEWS:
${JSON.stringify(relevantNews.map(n => ({
        title: n.title,
        source: n.source,
        date: n.publishedAt,
    })), null, 2)}

Verify this update and output your assessment as JSON.
`;
    try {
        const response = await openai.chat.completions.create({
            model: 'gpt-4o',
            messages: [
                { role: 'system', content: VERIFICATION_SYSTEM_PROMPT },
                { role: 'user', content: userPrompt },
            ],
            temperature: 0.1,
            response_format: { type: 'json_object' },
        });
        const content = (_b = (_a = response.choices[0]) === null || _a === void 0 ? void 0 : _a.message) === null || _b === void 0 ? void 0 : _b.content;
        if (!content) {
            return {
                verified: false,
                confidence: 'low',
                issues: ['No response from verifier'],
                recommendation: 'reject',
            };
        }
        const result = JSON.parse(content);
        return {
            verified: result.verified === true,
            confidence: result.confidence || 'low',
            issues: result.issues || [],
            recommendation: result.recommendation || 'reject',
        };
    }
    catch (error) {
        console.error('Error in verification:', error);
        return {
            verified: false,
            confidence: 'low',
            issues: [`Verification error: ${error}`],
            recommendation: 'reject',
        };
    }
}
// ============================================================================
// SOURCE CONFIDENCE
// ============================================================================
/**
 * Calculate confidence based on source analysis
 */
function calculateSourceConfidence(patch, news) {
    // Extract keywords from the patch
    const keywords = patch.reason.toLowerCase().split(/\s+/)
        .filter(w => w.length > 4)
        .slice(0, 5);
    // Count trusted sources
    const trustedCount = (0, news_fetcher_1.countTrustedSources)(news, keywords);
    if (trustedCount >= 2)
        return 'high';
    if (trustedCount === 1)
        return 'medium';
    return 'low';
}
// ============================================================================
// BATCH PROCESSING
// ============================================================================
/**
 * Process all patches for a region with verification
 */
async function processRegionPatches(region, patches, news, currentData, openaiApiKey, options = {}) {
    const approved = [];
    const rejected = [];
    const needsReview = [];
    for (const patch of patches) {
        // Calculate source confidence
        const sourceConfidence = calculateSourceConfidence(patch, news);
        patch.confidence = sourceConfidence;
        // Skip low confidence if required
        if (options.requireHighConfidence && sourceConfidence !== 'high') {
            rejected.push(patch);
            continue;
        }
        // Verify with second LLM call
        const verification = await verifyPatch(patch, news, openaiApiKey);
        if (!verification.verified) {
            rejected.push(patch);
            continue;
        }
        // Route based on recommendation
        switch (verification.recommendation) {
            case 'apply':
                if (verification.confidence === 'high' || options.autoApply) {
                    approved.push(patch);
                }
                else {
                    needsReview.push(patch);
                }
                break;
            case 'needs_review':
                needsReview.push(patch);
                break;
            case 'reject':
            default:
                rejected.push(patch);
                break;
        }
    }
    console.log(`Processed ${patches.length} patches: ${approved.length} approved, ${rejected.length} rejected, ${needsReview.length} need review`);
    return { approved, rejected, needsReview };
}
// ============================================================================
// FULL PIPELINE
// ============================================================================
/**
 * Run the full change detection and verification pipeline
 */
async function runChangeDetectionPipeline(region, news, currentData, openaiApiKey, options = {}) {
    // Step 1: Detect potential changes
    const patches = await detectChanges(region, news, currentData, openaiApiKey);
    if (patches.length === 0) {
        return {
            region,
            timestamp: new Date().toISOString(),
            patches: [],
            overallConfidence: 'high',
        };
    }
    // Step 2: Process and verify patches
    const { approved, rejected, needsReview } = await processRegionPatches(region, patches, news, currentData, openaiApiKey, options);
    // Step 3: Determine overall confidence
    const allPatches = [...approved, ...needsReview];
    const confidenceCounts = {
        high: allPatches.filter(p => p.confidence === 'high').length,
        medium: allPatches.filter(p => p.confidence === 'medium').length,
        low: allPatches.filter(p => p.confidence === 'low').length,
    };
    let overallConfidence = 'high';
    if (confidenceCounts.low > 0 || confidenceCounts.medium > confidenceCounts.high) {
        overallConfidence = 'medium';
    }
    if (confidenceCounts.low > confidenceCounts.medium + confidenceCounts.high) {
        overallConfidence = 'low';
    }
    return {
        region,
        timestamp: new Date().toISOString(),
        patches: options.autoApply ? approved : [...approved, ...needsReview],
        overallConfidence,
    };
}
//# sourceMappingURL=change-detector.js.map