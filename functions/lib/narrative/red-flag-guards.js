"use strict";
/**
 * RED FLAG GUARDS
 *
 * Explicit safeguards against common implementation pitfalls.
 * This module provides validation helpers and constants to prevent:
 *
 * 🚨 Red flag 1: Narrator inventing facts not tied to artifacts
 * 🚨 Red flag 2: Query templates drifting into prediction
 * 🚨 Red flag 3: Artifact values containing interpretation
 * 🚨 Red flag 4: missingData misused for narrative violations
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MISSINGDATA_RULES = exports.ARTIFACT_VALUE_RULES = exports.ARTIFACT_CAREFUL_FIELDS = exports.ARTIFACT_FACTUAL_FIELDS = exports.QUERY_TEMPLATE_RULES = exports.QUERY_FORBIDDEN_WORDS = exports.NARRATOR_FACT_GROUNDING_RULES = exports.FRESHNESS_LANGUAGE = void 0;
exports.validateQueryNoPrediction = validateQueryNoPrediction;
exports.validateMissingDataEntry = validateMissingDataEntry;
exports.checkRedFlags = checkRedFlags;
// ═══════════════════════════════════════════════════════════════════════════════
// RED FLAG 1: NARRATOR FACT INVENTION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Freshness-aware language templates
 *
 * The narrator MUST scale language strength with artifact freshness:
 * - FRESH (within TTL): Can make direct assertions
 * - STALE (past TTL): Must soften with "As of [date]...", "Recent summaries describe..."
 * - MISSING: Must note in missingData, write around it
 */
exports.FRESHNESS_LANGUAGE = {
    // Use when artifact is FRESH (within TTL)
    fresh: {
        battlefield: 'The front line shows...',
        diplomatic: 'Current negotiations involve...',
        economic: 'Prices stand at...',
        domestic: 'Recent events include...'
    },
    // Use when artifact is STALE (past TTL but exists)
    stale: {
        battlefield: 'Available battlefield summaries from [DATE] describe...',
        diplomatic: 'As of the latest available diplomatic reporting...',
        economic: 'The most recent price data available shows...',
        domestic: 'Recent available reporting indicates...'
    },
    // Use when artifact is MISSING
    missing: {
        battlefield: '[Note: Current battlefield data unavailable]',
        diplomatic: '[Note: Recent diplomatic reporting unavailable]',
        economic: '[Note: Current price data unavailable]',
        domestic: '[Note: Recent domestic reporting unavailable]'
    }
};
/**
 * Narrator prompt additions to prevent fact invention
 */
exports.NARRATOR_FACT_GROUNDING_RULES = `
CRITICAL FACT-GROUNDING RULES:

1. EVERY claim in the narrative MUST trace to a specific artifact
2. If an artifact is STALE, soften language: "Available summaries describe..." NOT "The situation is..."
3. If an artifact is MISSING, note it in missingData and write around it
4. NEVER invent facts not present in artifacts
5. When citing battlefield/diplomatic status, reference the artifact date

LANGUAGE STRENGTH SCALING:
- FRESH artifact (within TTL): Direct assertions allowed
  Example: "Front lines show Russian advances near Avdiivka"
  
- STALE artifact (past TTL): Must soften with temporal hedging
  Example: "Available battlefield summaries from mid-December describe advances near Avdiivka"
  
- MISSING artifact: Must note gap and avoid claims
  Example: [omit claims, note in missingData]

FORBIDDEN PATTERNS:
- "The situation remains..." (unless artifact is fresh)
- "Neither side has achieved..." (unless artifact is fresh)
- "Momentum has shifted..." (unless artifact is fresh)
- Any present-tense assertion about dynamic facts without fresh data
`;
// ═══════════════════════════════════════════════════════════════════════════════
// RED FLAG 2: QUERY PREDICTION DRIFT
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Words that should NEVER appear in query templates
 */
exports.QUERY_FORBIDDEN_WORDS = [
    'predict',
    'forecast',
    'will happen',
    'going to',
    'expected outcome',
    'likely result',
    'probable',
    'unlikely',
    'chances of',
    'odds of',
    'future', // "future" is okay in "futures market" but not "future events"
];
/**
 * Validate a query string doesn't contain prediction language
 */
function validateQueryNoPrediction(query) {
    const violations = [];
    const lowerQuery = query.toLowerCase();
    for (const word of exports.QUERY_FORBIDDEN_WORDS) {
        if (lowerQuery.includes(word)) {
            // Exception: "futures" as in commodity futures
            if (word === 'future' && lowerQuery.includes('futures')) {
                continue;
            }
            violations.push(`Query contains forbidden prediction word: "${word}"`);
        }
    }
    return {
        valid: violations.length === 0,
        violations
    };
}
/**
 * Query template guidance
 */
exports.QUERY_TEMPLATE_RULES = `
QUERY TEMPLATE RULES:

Queries must ask WHAT IS, not WHAT WILL HAPPEN.

✓ ALLOWED:
- "Ukraine Russia peace talks status current"
- "Brent crude oil price past 30 days"
- "Russia sanctions new imposed 2024"
- "Battlefield front line territorial changes"

✗ FORBIDDEN:
- "Will there be a ceasefire"
- "Predict oil price movement"
- "Expected outcome of negotiations"
- "Likely result of offensive"

Queries should seek:
- Current status
- Recent events
- Historical data
- Factual statements

NOT:
- Predictions
- Forecasts
- Probability estimates
- Outcome assessments
`;
// ═══════════════════════════════════════════════════════════════════════════════
// RED FLAG 3: ARTIFACT INTERPRETATION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Fields that are ALLOWED in artifact values (factual)
 */
exports.ARTIFACT_FACTUAL_FIELDS = [
    // Data types
    'date',
    'timestamp',
    'asOf',
    'period',
    'window',
    // Numeric data
    'price',
    'avgPrice',
    'lastPrice',
    'range',
    'count',
    'total',
    'value',
    'quantity',
    // Lists
    'events',
    'statements',
    'meetings',
    'incidents',
    'transfers',
    'entries',
    // Descriptive (factual)
    'status', // enum values like "stalled", "active"
    'trend', // observed direction like "rising", "falling"
    'description', // factual description
    'summary', // factual summary
    'source', // attribution
    'quote', // direct quote
    // Entities
    'actors',
    'participants',
    'parties',
    'mediators',
    'targets'
];
/**
 * Fields that need careful handling (can drift into interpretation)
 */
exports.ARTIFACT_CAREFUL_FIELDS = [
    'overallTrend', // Should be factual description, not prediction
    'overallAssessment', // Should summarize observed facts only
    'synthesis', // Should synthesize facts, not analyze
    'significance', // Should describe factual importance
    'keyObstacles', // Should list stated obstacles
    'keyDevelopments' // Should list observed developments
];
/**
 * Guidance for artifact value population
 */
exports.ARTIFACT_VALUE_RULES = `
ARTIFACT VALUE RULES:

Artifact values must contain FACTS, not ANALYSIS.

✓ FACTUAL (allowed):
- Numbers: prices, counts, percentages
- Dates: when events occurred
- Quotes: direct statements with attribution
- Lists: events, actors, incidents
- Status enums: "stalled", "active", "delivered"
- Observed trends: "rising", "falling", "stable"
- Descriptions: what happened (not what it means)

✗ ANALYTICAL (forbidden):
- "This suggests..."
- "The implication is..."
- "This indicates that X will..."
- "The outlook is..."
- Probability estimates
- Predictive conclusions

CAREFUL FIELDS:
- overallTrend: Must describe observed direction, not predict future
  ✓ "Slow Russian advances in Donetsk"
  ✗ "Russia is winning the war"
  
- overallAssessment: Must summarize facts, not analyze implications
  ✓ "Both sides face attrition; front lines largely static"
  ✗ "The war is likely to end in stalemate"
  
- synthesis: Must synthesize historical facts, not draw predictive conclusions
  ✓ "Historical ceasefires in major conflicts range from months to decades"
  ✗ "Based on this, the Ukraine ceasefire will likely last..."
`;
// ═══════════════════════════════════════════════════════════════════════════════
// RED FLAG 4: MISSINGDATA MISUSE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * missingData should ONLY contain artifact gaps
 */
exports.MISSINGDATA_RULES = `
MISSINGDATA FIELD RULES:

missingData must ONLY contain artifact availability issues.

✓ CORRECT entries:
- "battlefield_trend_summary: Data is 45 days old — affects confidence in current frontline status"
- "mediator_activity: Not available — limits visibility into diplomatic channels"
- "oil_prices: Stale (7 days old) — economic context may be outdated"

✗ INCORRECT entries:
- "Narrative contained probability language" (this is a VALIDATION error, not missingData)
- "Could not determine ceasefire likelihood" (this is analysis, not data)
- "Assessment confidence is low" (this belongs in assessmentSummary.confidence)

SEPARATION OF CONCERNS:
- missingData: Artifact availability only
- narrativeViolations: Forbidden language issues (audit record only)
- assessmentSummary.confidence: Overall confidence level
`;
/**
 * Validate missingData entries
 */
function validateMissingDataEntry(entry) {
    // Must contain artifact type indicator
    const hasArtifactType = /^[a-z_]+:/.test(entry);
    if (!hasArtifactType) {
        return {
            valid: false,
            reason: 'missingData entry must start with artifact type (e.g., "battlefield_trend_summary:")'
        };
    }
    // Should not contain analysis language
    const analysisPatterns = [
        /confidence/i,
        /likelihood/i,
        /probability/i,
        /assessment/i,
        /could not determine/i,
        /unable to assess/i
    ];
    for (const pattern of analysisPatterns) {
        if (pattern.test(entry)) {
            return {
                valid: false,
                reason: `missingData should not contain analysis language: "${pattern}"`
            };
        }
    }
    return { valid: true };
}
/**
 * Run all red flag checks on a narrative output
 */
function checkRedFlags(narrative, artifacts) {
    const flags = {
        narratorFactInvention: [],
        queryPrediction: [],
        artifactInterpretation: [],
        missingDataMisuse: []
    };
    // Check for stale artifacts with strong language
    for (const [type, artifact] of Object.entries(artifacts)) {
        if (artifact.ttlDays !== null) {
            const asOf = new Date(artifact.asOf);
            const now = new Date();
            const daysOld = (now.getTime() - asOf.getTime()) / (1000 * 60 * 60 * 24);
            if (daysOld > artifact.ttlDays) {
                // Check if narrative uses strong language about this topic
                const allText = narrative.bluf + ' ' + Object.values(narrative.deepAssessment).join(' ');
                // Simple heuristic: if narrative mentions topic without hedging
                if (type === 'battlefield_trend_summary') {
                    if (allText.includes('front line') && !allText.includes('available') && !allText.includes('as of')) {
                        flags.narratorFactInvention.push(`Stale battlefield artifact (${Math.round(daysOld)} days) but narrative uses strong language`);
                    }
                }
            }
        }
    }
    // Check missingData entries
    for (const entry of narrative.missingData) {
        const validation = validateMissingDataEntry(entry);
        if (!validation.valid) {
            flags.missingDataMisuse.push(validation.reason || 'Invalid missingData entry');
        }
    }
    return {
        passed: Object.values(flags).every(arr => arr.length === 0),
        flags
    };
}
// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS (all items exported inline above)
// ═══════════════════════════════════════════════════════════════════════════════
//# sourceMappingURL=red-flag-guards.js.map