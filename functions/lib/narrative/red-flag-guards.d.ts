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
/**
 * Freshness-aware language templates
 *
 * The narrator MUST scale language strength with artifact freshness:
 * - FRESH (within TTL): Can make direct assertions
 * - STALE (past TTL): Must soften with "As of [date]...", "Recent summaries describe..."
 * - MISSING: Must note in missingData, write around it
 */
export declare const FRESHNESS_LANGUAGE: {
    fresh: {
        battlefield: string;
        diplomatic: string;
        economic: string;
        domestic: string;
    };
    stale: {
        battlefield: string;
        diplomatic: string;
        economic: string;
        domestic: string;
    };
    missing: {
        battlefield: string;
        diplomatic: string;
        economic: string;
        domestic: string;
    };
};
/**
 * Narrator prompt additions to prevent fact invention
 */
export declare const NARRATOR_FACT_GROUNDING_RULES = "\nCRITICAL FACT-GROUNDING RULES:\n\n1. EVERY claim in the narrative MUST trace to a specific artifact\n2. If an artifact is STALE, soften language: \"Available summaries describe...\" NOT \"The situation is...\"\n3. If an artifact is MISSING, note it in missingData and write around it\n4. NEVER invent facts not present in artifacts\n5. When citing battlefield/diplomatic status, reference the artifact date\n\nLANGUAGE STRENGTH SCALING:\n- FRESH artifact (within TTL): Direct assertions allowed\n  Example: \"Front lines show Russian advances near Avdiivka\"\n  \n- STALE artifact (past TTL): Must soften with temporal hedging\n  Example: \"Available battlefield summaries from mid-December describe advances near Avdiivka\"\n  \n- MISSING artifact: Must note gap and avoid claims\n  Example: [omit claims, note in missingData]\n\nFORBIDDEN PATTERNS:\n- \"The situation remains...\" (unless artifact is fresh)\n- \"Neither side has achieved...\" (unless artifact is fresh)\n- \"Momentum has shifted...\" (unless artifact is fresh)\n- Any present-tense assertion about dynamic facts without fresh data\n";
/**
 * Words that should NEVER appear in query templates
 */
export declare const QUERY_FORBIDDEN_WORDS: string[];
/**
 * Validate a query string doesn't contain prediction language
 */
export declare function validateQueryNoPrediction(query: string): {
    valid: boolean;
    violations: string[];
};
/**
 * Query template guidance
 */
export declare const QUERY_TEMPLATE_RULES = "\nQUERY TEMPLATE RULES:\n\nQueries must ask WHAT IS, not WHAT WILL HAPPEN.\n\n\u2713 ALLOWED:\n- \"Ukraine Russia peace talks status current\"\n- \"Brent crude oil price past 30 days\"\n- \"Russia sanctions new imposed 2024\"\n- \"Battlefield front line territorial changes\"\n\n\u2717 FORBIDDEN:\n- \"Will there be a ceasefire\"\n- \"Predict oil price movement\"\n- \"Expected outcome of negotiations\"\n- \"Likely result of offensive\"\n\nQueries should seek:\n- Current status\n- Recent events\n- Historical data\n- Factual statements\n\nNOT:\n- Predictions\n- Forecasts\n- Probability estimates\n- Outcome assessments\n";
/**
 * Fields that are ALLOWED in artifact values (factual)
 */
export declare const ARTIFACT_FACTUAL_FIELDS: string[];
/**
 * Fields that need careful handling (can drift into interpretation)
 */
export declare const ARTIFACT_CAREFUL_FIELDS: string[];
/**
 * Guidance for artifact value population
 */
export declare const ARTIFACT_VALUE_RULES = "\nARTIFACT VALUE RULES:\n\nArtifact values must contain FACTS, not ANALYSIS.\n\n\u2713 FACTUAL (allowed):\n- Numbers: prices, counts, percentages\n- Dates: when events occurred\n- Quotes: direct statements with attribution\n- Lists: events, actors, incidents\n- Status enums: \"stalled\", \"active\", \"delivered\"\n- Observed trends: \"rising\", \"falling\", \"stable\"\n- Descriptions: what happened (not what it means)\n\n\u2717 ANALYTICAL (forbidden):\n- \"This suggests...\"\n- \"The implication is...\"\n- \"This indicates that X will...\"\n- \"The outlook is...\"\n- Probability estimates\n- Predictive conclusions\n\nCAREFUL FIELDS:\n- overallTrend: Must describe observed direction, not predict future\n  \u2713 \"Slow Russian advances in Donetsk\"\n  \u2717 \"Russia is winning the war\"\n  \n- overallAssessment: Must summarize facts, not analyze implications\n  \u2713 \"Both sides face attrition; front lines largely static\"\n  \u2717 \"The war is likely to end in stalemate\"\n  \n- synthesis: Must synthesize historical facts, not draw predictive conclusions\n  \u2713 \"Historical ceasefires in major conflicts range from months to decades\"\n  \u2717 \"Based on this, the Ukraine ceasefire will likely last...\"\n";
/**
 * missingData should ONLY contain artifact gaps
 */
export declare const MISSINGDATA_RULES = "\nMISSINGDATA FIELD RULES:\n\nmissingData must ONLY contain artifact availability issues.\n\n\u2713 CORRECT entries:\n- \"battlefield_trend_summary: Data is 45 days old \u2014 affects confidence in current frontline status\"\n- \"mediator_activity: Not available \u2014 limits visibility into diplomatic channels\"\n- \"oil_prices: Stale (7 days old) \u2014 economic context may be outdated\"\n\n\u2717 INCORRECT entries:\n- \"Narrative contained probability language\" (this is a VALIDATION error, not missingData)\n- \"Could not determine ceasefire likelihood\" (this is analysis, not data)\n- \"Assessment confidence is low\" (this belongs in assessmentSummary.confidence)\n\nSEPARATION OF CONCERNS:\n- missingData: Artifact availability only\n- narrativeViolations: Forbidden language issues (audit record only)\n- assessmentSummary.confidence: Overall confidence level\n";
/**
 * Validate missingData entries
 */
export declare function validateMissingDataEntry(entry: string): {
    valid: boolean;
    reason?: string;
};
export interface RedFlagCheckResult {
    passed: boolean;
    flags: {
        narratorFactInvention: string[];
        queryPrediction: string[];
        artifactInterpretation: string[];
        missingDataMisuse: string[];
    };
}
/**
 * Run all red flag checks on a narrative output
 */
export declare function checkRedFlags(narrative: {
    bluf: string;
    deepAssessment: Record<string, string>;
    missingData: string[];
}, artifacts: Record<string, {
    asOf: string;
    ttlDays: number | null;
}>): RedFlagCheckResult;
//# sourceMappingURL=red-flag-guards.d.ts.map