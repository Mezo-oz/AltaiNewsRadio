"use strict";
/**
 * Cross-Market Consistency Check
 *
 * Detects contradictions between markets and flags them for review.
 *
 * INVARIANT: AUDIT ONLY - does NOT block publishing
 * INVARIANT: Does NOT modify probabilities
 * INVARIANT: Does NOT "resolve" contradictions
 * INVARIANT: Just flag + log + show
 *
 * @version 1.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.REGION_CLUSTERS = exports.CONSISTENCY_RULES = void 0;
exports.checkCrossMarketConsistency = checkCrossMarketConsistency;
exports.summarizeFlags = summarizeFlags;
exports.formatFlagsForDiscord = formatFlagsForDiscord;
exports.formatFlagsForAudit = formatFlagsForAudit;
const firebase_functions_1 = require("firebase-functions");
const market_ontology_1 = require("./market-ontology");
// ============================================================
// REGION CLUSTERING
// ============================================================
const REGION_CLUSTERS = {
    'eastern_europe': ['ukraine', 'russia', 'belarus', 'moldova'],
    'middle_east': ['israel', 'gaza', 'iran', 'syria', 'yemen', 'lebanon', 'iraq'],
    'east_asia': ['china', 'taiwan', 'north_korea', 'south_korea', 'japan'],
    'south_asia': ['india', 'pakistan', 'afghanistan'],
    'europe': ['nato', 'eu', 'germany', 'france', 'uk', 'poland'],
    'americas': ['usa', 'venezuela', 'cuba', 'mexico'],
};
exports.REGION_CLUSTERS = REGION_CLUSTERS;
function getRegionCluster(region) {
    if (!region)
        return null;
    const normalized = region.toLowerCase();
    for (const [cluster, regions] of Object.entries(REGION_CLUSTERS)) {
        if (regions.some(r => normalized.includes(r) || r.includes(normalized))) {
            return cluster;
        }
    }
    return null;
}
function areInSameRegionCluster(region1, region2) {
    if (!region1 || !region2)
        return true; // Allow global comparison if region missing
    const cluster1 = getRegionCluster(region1);
    const cluster2 = getRegionCluster(region2);
    if (!cluster1 || !cluster2)
        return true; // Allow if cluster unknown
    return cluster1 === cluster2;
}
// ============================================================
// CONSISTENCY RULES
// ============================================================
const CONSISTENCY_RULES = [
    // ═══════════════════════════════════════════════════════════
    // RULE: Ceasefire vs Military Escalation
    // ═══════════════════════════════════════════════════════════
    {
        id: 'RULE_CEASEFIRE_VS_OFFENSIVE',
        description: 'High probability of both ceasefire and military escalation in same region',
        check: (markets) => {
            const ceasefireMarkets = markets.filter(m => m.marketClass === 'ceasefire' && m.probability >= 65);
            const escalationMarkets = markets.filter(m => m.marketClass === 'military_escalation' && m.probability >= 65);
            for (const cf of ceasefireMarkets) {
                for (const esc of escalationMarkets) {
                    if (areInSameRegionCluster(cf.region, esc.region)) {
                        return {
                            severity: 'high',
                            ruleId: 'RULE_CEASEFIRE_VS_OFFENSIVE',
                            description: `Ceasefire (${cf.probability}%) and military escalation (${esc.probability}%) both high in same region`,
                            marketIds: [cf.id, esc.id],
                            marketClasses: [cf.marketClass, esc.marketClass],
                            probabilities: [cf.probability, esc.probability],
                            regions: [cf.region, esc.region].filter(Boolean),
                            createdAt: Date.now()
                        };
                    }
                }
            }
            return null;
        }
    },
    // ═══════════════════════════════════════════════════════════
    // RULE: Stability vs Leadership Change
    // ═══════════════════════════════════════════════════════════
    {
        id: 'RULE_STABILITY_VS_LEADERSHIP_CHANGE',
        description: 'High stability indicators with elevated leadership change probability',
        check: (markets) => {
            const leadershipMarkets = markets.filter(m => m.marketClass === 'leadership_change' && m.probability >= 55);
            const stabilityMarkets = markets.filter(m => (0, market_ontology_1.isStabilityClass)(m.marketClass) && m.probability >= 75);
            for (const lead of leadershipMarkets) {
                for (const stab of stabilityMarkets) {
                    if (areInSameRegionCluster(lead.region, stab.region)) {
                        return {
                            severity: 'medium',
                            ruleId: 'RULE_STABILITY_VS_LEADERSHIP_CHANGE',
                            description: `Leadership change (${lead.probability}%) elevated while stability/diplomacy (${stab.probability}%) also high`,
                            marketIds: [lead.id, stab.id],
                            marketClasses: [lead.marketClass, stab.marketClass],
                            probabilities: [lead.probability, stab.probability],
                            regions: [lead.region, stab.region].filter(Boolean),
                            createdAt: Date.now()
                        };
                    }
                }
            }
            return null;
        }
    },
    // ═══════════════════════════════════════════════════════════
    // RULE: Sanctions Relief vs Escalation
    // ═══════════════════════════════════════════════════════════
    {
        id: 'RULE_SANCTIONS_RELIEF_VS_ESCALATION',
        description: 'High sanctions relief/diplomacy with high escalation in same region',
        check: (markets) => {
            const sanctionsDiplomacy = markets.filter(m => (m.marketClass === 'sanctions' || m.marketClass === 'diplomacy') &&
                m.probability >= 70 &&
                // Check if it's a "relief" type market by question content
                /\b(lift|ease|relief|remove|normalize)\b/i.test(m.question));
            const escalationMarkets = markets.filter(m => m.marketClass === 'military_escalation' && m.probability >= 70);
            for (const sanc of sanctionsDiplomacy) {
                for (const esc of escalationMarkets) {
                    if (areInSameRegionCluster(sanc.region, esc.region)) {
                        return {
                            severity: 'medium',
                            ruleId: 'RULE_SANCTIONS_RELIEF_VS_ESCALATION',
                            description: `Sanctions relief/diplomacy (${sanc.probability}%) high while escalation (${esc.probability}%) also high`,
                            marketIds: [sanc.id, esc.id],
                            marketClasses: [sanc.marketClass, esc.marketClass],
                            probabilities: [sanc.probability, esc.probability],
                            regions: [sanc.region, esc.region].filter(Boolean),
                            createdAt: Date.now()
                        };
                    }
                }
            }
            return null;
        }
    },
    // ═══════════════════════════════════════════════════════════
    // RULE: Multiple Territorial Captures (same side)
    // ═══════════════════════════════════════════════════════════
    {
        id: 'RULE_TERRITORY_OVERCONFIDENCE',
        description: 'Multiple territorial control markets all high for same side',
        check: (markets) => {
            const territorialMarkets = markets.filter(m => m.marketClass === 'territorial_control' && m.probability >= 75);
            // Group by region
            const byRegion = new Map();
            for (const m of territorialMarkets) {
                const cluster = getRegionCluster(m.region) || 'global';
                const existing = byRegion.get(cluster) || [];
                existing.push(m);
                byRegion.set(cluster, existing);
            }
            // Flag if 3+ high-probability territorial markets in same region
            for (const [region, regionMarkets] of byRegion.entries()) {
                if (regionMarkets.length >= 3) {
                    return {
                        severity: 'low',
                        ruleId: 'RULE_TERRITORY_OVERCONFIDENCE',
                        description: `${regionMarkets.length} territorial control markets all >75% in ${region} - check for overconfidence`,
                        marketIds: regionMarkets.map(m => m.id),
                        marketClasses: regionMarkets.map(m => m.marketClass),
                        probabilities: regionMarkets.map(m => m.probability),
                        regions: regionMarkets.map(m => m.region).filter(Boolean),
                        createdAt: Date.now()
                    };
                }
            }
            return null;
        }
    },
    // ═══════════════════════════════════════════════════════════
    // RULE: Economic Shock vs Stability
    // ═══════════════════════════════════════════════════════════
    {
        id: 'RULE_ECONOMIC_SHOCK_VS_STABILITY',
        description: 'Economic shock high while stability indicators also high',
        check: (markets) => {
            const economicMarkets = markets.filter(m => m.marketClass === 'economic_shock' && m.probability >= 60);
            const stabilityMarkets = markets.filter(m => (m.marketClass === 'diplomacy' || m.marketClass === 'ceasefire') &&
                m.probability >= 70);
            for (const econ of economicMarkets) {
                for (const stab of stabilityMarkets) {
                    if (areInSameRegionCluster(econ.region, stab.region)) {
                        return {
                            severity: 'low',
                            ruleId: 'RULE_ECONOMIC_SHOCK_VS_STABILITY',
                            description: `Economic shock (${econ.probability}%) elevated alongside stability (${stab.probability}%)`,
                            marketIds: [econ.id, stab.id],
                            marketClasses: [econ.marketClass, stab.marketClass],
                            probabilities: [econ.probability, stab.probability],
                            regions: [econ.region, stab.region].filter(Boolean),
                            createdAt: Date.now()
                        };
                    }
                }
            }
            return null;
        }
    },
    // ═══════════════════════════════════════════════════════════
    // RULE: Mutual Exclusion (Critical)
    // ═══════════════════════════════════════════════════════════
    {
        id: 'RULE_MUTUAL_EXCLUSION',
        description: 'Markets that cannot both be true are both high',
        check: (markets) => {
            // Look for markets about same entity with contradictory outcomes
            // e.g., "Putin remains in power" vs "Putin loses power"
            for (let i = 0; i < markets.length; i++) {
                for (let j = i + 1; j < markets.length; j++) {
                    const m1 = markets[i];
                    const m2 = markets[j];
                    // Both must be high probability
                    if (m1.probability < 70 || m2.probability < 70)
                        continue;
                    // Check for contradictory patterns
                    const q1 = m1.question.toLowerCase();
                    const q2 = m2.question.toLowerCase();
                    // Pattern: "X remains/stays" vs "X leaves/loses"
                    const remainsPattern = /\b(remain|stay|retain|keep)\b/;
                    const leavesPattern = /\b(leave|lose|oust|remove|step\s*down|resign)\b/;
                    const m1Remains = remainsPattern.test(q1);
                    const m1Leaves = leavesPattern.test(q1);
                    const m2Remains = remainsPattern.test(q2);
                    const m2Leaves = leavesPattern.test(q2);
                    // Check for same subject (simplified: same region + class)
                    if (m1.marketClass === m2.marketClass &&
                        areInSameRegionCluster(m1.region, m2.region)) {
                        if ((m1Remains && m2Leaves) || (m1Leaves && m2Remains)) {
                            return {
                                severity: 'critical',
                                ruleId: 'RULE_MUTUAL_EXCLUSION',
                                description: `Mutually exclusive outcomes both have high probability (${m1.probability}% and ${m2.probability}%)`,
                                marketIds: [m1.id, m2.id],
                                marketClasses: [m1.marketClass, m2.marketClass],
                                probabilities: [m1.probability, m2.probability],
                                regions: [m1.region, m2.region].filter(Boolean),
                                evidence: [m1.question.substring(0, 100), m2.question.substring(0, 100)],
                                createdAt: Date.now()
                            };
                        }
                    }
                }
            }
            return null;
        }
    },
];
exports.CONSISTENCY_RULES = CONSISTENCY_RULES;
// ============================================================
// MAIN CHECK FUNCTION
// ============================================================
/**
 * Check for cross-market consistency issues.
 *
 * INVARIANT: AUDIT ONLY - does not block or modify
 * DEFENSIVE: Gracefully handles missing/malformed markets
 */
function checkCrossMarketConsistency(markets) {
    const flags = [];
    const timestamp = Date.now();
    // ────────────────────────────────────────────────────────────
    // DEFENSIVE: Validate input
    // ────────────────────────────────────────────────────────────
    if (!Array.isArray(markets)) {
        firebase_functions_1.logger.warn('[CrossMarketConsistency] Input is not an array');
        return {
            flags: [],
            marketsChecked: 0,
            rulesEvaluated: 0,
            timestamp
        };
    }
    // Filter and normalize markets
    const normalizedMarkets = [];
    for (const market of markets) {
        // Skip null/undefined markets
        if (!market) {
            continue;
        }
        // Defensive: ensure required fields exist
        const id = market.id || `unknown-${normalizedMarkets.length}`;
        const question = typeof market.question === 'string' ? market.question : '';
        const probability = typeof market.probability === 'number' && !isNaN(market.probability)
            ? Math.max(0, Math.min(100, market.probability))
            : 0;
        // Defensive: validate marketClass
        const validMarketClasses = [
            'leadership_change', 'military_escalation', 'ceasefire',
            'territorial_control', 'sanctions', 'diplomacy',
            'economic_shock', 'internal_unrest', 'other'
        ];
        let marketClass;
        if (validMarketClasses.includes(market.marketClass)) {
            marketClass = market.marketClass;
        }
        else {
            // Log warning but don't fail - just skip or use 'other'
            firebase_functions_1.logger.warn('[CrossMarketConsistency] Invalid marketClass, using "other"', {
                id,
                marketClass: market.marketClass
            });
            marketClass = 'other';
        }
        // Region is optional
        const region = market.region && typeof market.region === 'string'
            ? market.region.trim()
            : undefined;
        normalizedMarkets.push({
            id,
            question,
            marketClass,
            probability,
            region
        });
    }
    firebase_functions_1.logger.info('[CrossMarketConsistency] Starting check', {
        marketCount: normalizedMarkets.length,
        originalCount: markets.length
    });
    // ────────────────────────────────────────────────────────────
    // RUN ALL RULES
    // ────────────────────────────────────────────────────────────
    for (const rule of CONSISTENCY_RULES) {
        try {
            const flag = rule.check(normalizedMarkets);
            if (flag) {
                flags.push(flag);
                firebase_functions_1.logger.warn('[CrossMarketConsistency] Flag raised', {
                    ruleId: rule.id,
                    severity: flag.severity,
                    marketIds: flag.marketIds
                });
            }
        }
        catch (e) {
            firebase_functions_1.logger.error('[CrossMarketConsistency] Rule error', {
                ruleId: rule.id,
                error: e.message
            });
        }
    }
    // Sort by severity
    const severityOrder = {
        critical: 0,
        high: 1,
        medium: 2,
        low: 3
    };
    flags.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
    firebase_functions_1.logger.info('[CrossMarketConsistency] Check complete', {
        flagCount: flags.length,
        criticalCount: flags.filter(f => f.severity === 'critical').length,
        highCount: flags.filter(f => f.severity === 'high').length
    });
    return {
        flags,
        marketsChecked: normalizedMarkets.length,
        rulesEvaluated: CONSISTENCY_RULES.length,
        timestamp
    };
}
// ============================================================
// SUMMARY HELPERS
// ============================================================
/**
 * Get a summary of flags by severity.
 */
function summarizeFlags(flags) {
    const bySeverity = {
        critical: 0,
        high: 0,
        medium: 0,
        low: 0
    };
    for (const flag of flags) {
        bySeverity[flag.severity]++;
    }
    return {
        total: flags.length,
        bySeverity,
        topFlags: flags.slice(0, 3)
    };
}
/**
 * Format flags for Discord notification.
 */
function formatFlagsForDiscord(result) {
    const summary = summarizeFlags(result.flags);
    const lines = [
        '**Cross-Market Consistency Check**',
        `Checked: ${result.marketsChecked} markets`,
        `Flags: ${summary.total} total`,
        '',
        `🔴 Critical: ${summary.bySeverity.critical}`,
        `🟠 High: ${summary.bySeverity.high}`,
        `🟡 Medium: ${summary.bySeverity.medium}`,
        `⚪ Low: ${summary.bySeverity.low}`,
    ];
    if (summary.topFlags.length > 0) {
        lines.push('', '**Top Issues:**');
        for (const flag of summary.topFlags) {
            const emoji = flag.severity === 'critical' ? '🔴' :
                flag.severity === 'high' ? '🟠' :
                    flag.severity === 'medium' ? '🟡' : '⚪';
            lines.push(`${emoji} ${flag.description}`);
        }
    }
    return lines.join('\n');
}
/**
 * Format flags for audit storage.
 */
function formatFlagsForAudit(result) {
    return {
        runId: `consistency-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: result.timestamp,
        summary: summarizeFlags(result.flags),
        flags: result.flags
    };
}
//# sourceMappingURL=cross-market-consistency.js.map