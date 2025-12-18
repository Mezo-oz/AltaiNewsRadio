"use strict";
/**
 * EVIDENCE METADATA - Source Governance for Assessments
 *
 * Computes bias distribution, corroboration status, and confidence degradation
 * BEFORE the LLM sees the evidence pack.
 *
 * This is about evidence structure, not editorial judgment.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeEvidenceMeta = computeEvidenceMeta;
exports.prepareSourcesForPrompt = prepareSourcesForPrompt;
exports.shouldProceedWithAssessment = shouldProceedWithAssessment;
exports.getSourceGovernancePrompt = getSourceGovernancePrompt;
exports.formatEvidenceMetaForPrompt = formatEvidenceMetaForPrompt;
exports.formatSourcesForPrompt = formatSourcesForPrompt;
const telegram_sources_1 = require("./telegram-sources");
// ============================================================
// COMPUTE EVIDENCE METADATA
// ============================================================
/**
 * Compute evidence quality metadata from a list of sources
 * This runs BEFORE the LLM and informs both the prompt and the stored assessment
 */
function computeEvidenceMeta(sources) {
    const warnings = [];
    let confidenceDegraded = false;
    let degradationReason;
    // Count by tier
    const byTier = { tier1: 0, tier2: 0, tier3: 0 };
    for (const source of sources) {
        const tier = (0, telegram_sources_1.getSourceTier)(source);
        if (tier === 1)
            byTier.tier1++;
        else if (tier === 2)
            byTier.tier2++;
        else if (tier === 3)
            byTier.tier3++;
    }
    // Get bias distribution
    const biasDistribution = (0, telegram_sources_1.getBiasDistribution)(sources);
    // Check corroboration
    const corroboration = (0, telegram_sources_1.checkCrossBiasCorroboration)(sources);
    // Calculate weighted score
    const { cappedScore } = (0, telegram_sources_1.calculateWeightedScore)(sources);
    // ============================================================
    // CONFIDENCE DEGRADATION RULES
    // ============================================================
    // Rule 1: No Tier 1 sources
    if (!(0, telegram_sources_1.hasTier1Source)(sources)) {
        confidenceDegraded = true;
        degradationReason = 'No Tier 1 sources available';
        warnings.push('Assessment lacks high-reliability (Tier 1) sources');
    }
    // Rule 2: Less than 2 bias groups
    if (corroboration.biasGroups < 2 && sources.length > 1) {
        confidenceDegraded = true;
        degradationReason = degradationReason
            ? `${degradationReason}; limited bias diversity`
            : 'Limited bias diversity - all sources share similar perspective';
        warnings.push('Sources lack cross-bias corroboration');
    }
    // Rule 3: Tier 3 dominates (>50% of sources)
    const tier3Ratio = byTier.tier3 / Math.max(sources.length, 1);
    if (tier3Ratio > 0.5) {
        confidenceDegraded = true;
        degradationReason = degradationReason
            ? `${degradationReason}; state/official sources dominate`
            : 'State/official media sources dominate evidence';
        warnings.push('Majority of sources are Tier 3 (official/state)');
    }
    // Rule 4: All Tier 1 sources share same bias
    if (byTier.tier1 > 0) {
        const tier1Sources = sources.filter(s => (0, telegram_sources_1.getSourceTier)(s) === 1);
        const tier1Biases = new Set(tier1Sources.map(s => {
            const config = (0, telegram_sources_1.getTelegramSourceConfig)(s);
            return config === null || config === void 0 ? void 0 : config.bias;
        }).filter(Boolean));
        if (tier1Biases.size === 1 && tier1Sources.length > 1) {
            warnings.push('All Tier 1 sources share the same bias category');
        }
    }
    return {
        totalSources: sources.length,
        byTier,
        biasDistribution,
        corroboration,
        weightedScore: cappedScore,
        confidenceDegraded,
        degradationReason,
        warnings
    };
}
/**
 * Prepare sources for the assessment prompt with full metadata
 */
function prepareSourcesForPrompt(articles) {
    return articles.map(article => {
        var _a;
        const config = (0, telegram_sources_1.getTelegramSourceConfig)(article.source);
        return {
            source: article.source,
            tier: (config === null || config === void 0 ? void 0 : config.tier) || null,
            bias: (config === null || config === void 0 ? void 0 : config.bias) || null,
            biasLabel: (0, telegram_sources_1.getBiasLabel)(article.source),
            weight: (config === null || config === void 0 ? void 0 : config.weight) || 0.5,
            title: article.title,
            summary: (_a = article.fullText) === null || _a === void 0 ? void 0 : _a.substring(0, 500),
            publishedAt: article.publishedAt,
            url: article.url
        };
    });
}
/**
 * Check if assessment should proceed based on source quality
 * Returns { proceed: boolean, reason?: string }
 */
function shouldProceedWithAssessment(evidenceMeta, options = {}) {
    const { requireTier1 = false, // Default: allow assessments without Tier 1
    requireCorroboration = false, // Default: allow single-bias assessments
    minSources = 1 } = options;
    if (evidenceMeta.totalSources < minSources) {
        return { proceed: false, reason: `Insufficient sources: ${evidenceMeta.totalSources} < ${minSources}` };
    }
    if (requireTier1 && evidenceMeta.byTier.tier1 === 0) {
        return { proceed: false, reason: 'No Tier 1 sources available' };
    }
    if (requireCorroboration && !evidenceMeta.corroboration.corroborated) {
        return { proceed: false, reason: 'Cross-bias corroboration required but not present' };
    }
    return { proceed: true };
}
// ============================================================
// PROMPT GENERATION
// ============================================================
/**
 * Generate source governance instructions for the LLM prompt
 */
function getSourceGovernancePrompt() {
    return `
SOURCE GOVERNANCE RULES:

Evidence Tiers:
- Tier 1 sources (independent journalism, OSINT) may anchor assessments and conclusions.
- Tier 2 sources (milblogs, aggregators) may support assessments but cannot anchor conclusions alone.
- Tier 3 sources (state media, official channels) represent official signaling and may inform claims, not conclusions.

Bias Awareness:
- Treat bias labels as informational, not disqualifying.
- Increase confidence only when claims are corroborated across bias categories.
- Note when opposing bias sources agree (e.g., Russian milblogger + Ukrainian official).

Weight Constraints:
- Tier 1 evidence should carry the most influence (~50% max).
- Tier 2 evidence provides supporting context (~35% max).
- Tier 3 evidence informs but does not drive conclusions (~15% max).

Confidence Rules:
- If corroboration is weak or bias concentration is high, explicitly degrade confidence.
- State limitations clearly in the assessment.
- If only Tier 3 sources are available, use hedging language like "according to official sources" or "state media reports".

DO NOT:
- Filter out sources by ideology
- Add political labels to conclusions
- Treat any single source as authoritative without corroboration
`.trim();
}
/**
 * Format evidence metadata for inclusion in the prompt
 */
function formatEvidenceMetaForPrompt(meta) {
    const lines = [
        'EVIDENCE QUALITY SUMMARY:',
        `- Total Sources: ${meta.totalSources}`,
        `- Tier Distribution: T1:${meta.byTier.tier1} / T2:${meta.byTier.tier2} / T3:${meta.byTier.tier3}`,
    ];
    // Bias distribution
    const biasLabels = Object.entries(meta.biasDistribution)
        .filter(([_, count]) => count > 0)
        .map(([bias, count]) => `${bias}(${count})`)
        .join(', ');
    lines.push(`- Bias Categories: ${biasLabels || 'Unknown'}`);
    // Corroboration
    if (meta.corroboration.corroborated) {
        lines.push(`- Corroboration: ✓ Confirmed across ${meta.corroboration.biasGroups} bias groups`);
        if (meta.corroboration.opposingBiases.length > 0) {
            lines.push(`  - Opposing biases agree: ${meta.corroboration.opposingBiases.join(', ')}`);
        }
    }
    else {
        lines.push(`- Corroboration: ⚠ Limited - only ${meta.corroboration.biasGroups} bias group(s)`);
    }
    // Warnings
    if (meta.warnings.length > 0) {
        lines.push('- Warnings:');
        meta.warnings.forEach(w => lines.push(`  ⚠ ${w}`));
    }
    // Confidence status
    if (meta.confidenceDegraded) {
        lines.push(`\n⚠️ CONFIDENCE DEGRADED: ${meta.degradationReason}`);
        lines.push('Adjust assessment language to reflect uncertainty.');
    }
    return lines.join('\n');
}
/**
 * Format individual sources for the prompt
 */
function formatSourcesForPrompt(sources) {
    return sources.map((s, i) => {
        const tierLabel = s.tier ? `T${s.tier}` : '?';
        const biasLabel = s.biasLabel || 'Unknown';
        return `[${i + 1}] ${s.source} (${tierLabel}, ${biasLabel})
   "${s.title}"
   ${s.summary || ''}`;
    }).join('\n\n');
}
//# sourceMappingURL=evidence-metadata.js.map