"use strict";
/**
 * Precursor Tier Diagnostic Endpoint
 *
 * Provides a LIGHTWEIGHT diagnostic endpoint for testing precursor tier
 * classification without running a full assessment.
 *
 * POST /diagPrecursorTier
 * Body: { region, marketId }
 * Returns: tier, signals, bounds, reason
 *
 * OPTIMIZATION: This endpoint is designed to be fast and low-memory:
 * - NO full article text loading (truncated to 500 chars)
 * - NO belief-layer computation
 * - Capped at 50 packets max
 * - Uses same data paths as deepAssessV4 (osint_packets)
 *
 * @version 1.2 - Fixed data path to match deepAssessV4
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.diagPrecursorTier = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../../utils");
const index_1 = require("./index");
// ============================================================
// CONFIGURATION
// ============================================================
/** Maximum packets to load for diagnostic (keeps memory low) */
const MAX_DIAGNOSTIC_PACKETS = 50;
/** Maximum text length per packet (truncate to reduce memory) */
const MAX_TEXT_LENGTH = 500;
/** Recency window for packet loading (7 days - matches precursor window) */
const RECENCY_WINDOW_HOURS = 168;
// ============================================================
// REGION EXPANSION (matches deepAssessV4)
// ============================================================
/**
 * Geopolitically linked regions for cross-regional intelligence gathering.
 * MUST match assessment-data.ts RELATED_REGIONS
 */
const RELATED_REGIONS = {
    'ukraine': ['russia', 'eastern_europe', 'nato', 'europe'],
    'russia': ['ukraine', 'eastern_europe', 'nato', 'europe'],
    'israel': ['gaza', 'iran', 'middle_east', 'lebanon'],
    'gaza': ['israel', 'middle_east', 'egypt'],
    'iran': ['israel', 'middle_east', 'iraq', 'syria'],
    'china': ['taiwan', 'asia', 'south_china_sea', 'indo_pacific'],
    'taiwan': ['china', 'asia', 'indo_pacific'],
    'yemen': ['middle_east', 'saudi_arabia', 'red_sea'],
    'venezuela': ['latin_america', 'south_america'],
    'indiapak': ['india', 'pakistan', 'south_asia'],
};
/**
 * Region aliases - some regions may be stored under different keys
 * MUST match assessment-data.ts REGION_ALIASES
 */
const REGION_ALIASES = {
    'ukraine': ['ukr', 'ua'],
    'russia': ['rus', 'ru'],
    'israel': ['isr', 'il'],
    'gaza': ['palestine', 'ps'],
    'iran': ['irn', 'ir'],
    'china': ['chn', 'cn', 'prc'],
    'taiwan': ['twn', 'tw', 'roc'],
};
/**
 * Get all regions to query for a target region (including related)
 */
function getRegionsToQuery(targetRegion) {
    const regions = new Set();
    const normalized = targetRegion.toLowerCase();
    // Add primary region and its aliases
    regions.add(normalized);
    const aliases = REGION_ALIASES[normalized] || [];
    aliases.forEach(a => regions.add(a));
    // Add related regions
    const related = RELATED_REGIONS[normalized] || [];
    related.forEach(r => regions.add(r));
    return Array.from(regions);
}
/**
 * Load OSINT packets with metadata only (no full text).
 *
 * CRITICAL: Uses same data paths as deepAssessV4:
 * - osint_packets/{region} (canonical)
 * - osint_packets/{region}/packets (historical nested)
 * - Cross-regional expansion via RELATED_REGIONS
 */
async function loadLightweightPackets(db, targetRegion, maxPackets = MAX_DIAGNOSTIC_PACKETS) {
    var _a, _b, _c;
    const now = Date.now();
    const cutoff = now - RECENCY_WINDOW_HOURS * 60 * 60 * 1000;
    const regionsToQuery = getRegionsToQuery(targetRegion);
    const allPackets = [];
    const seenIds = new Set();
    let totalFound = 0;
    let skipped = 0;
    firebase_functions_1.logger.info('[DiagPrecursor] Querying regions', {
        targetRegion,
        regionsToQuery,
        cutoffTime: new Date(cutoff).toISOString()
    });
    // Query each region from osint_packets (CANONICAL SOURCE)
    for (const region of regionsToQuery) {
        if (allPackets.length >= maxPackets)
            break;
        try {
            // Dual-path read (matches assessment-data.ts)
            const [flatSnap, nestedSnap] = await Promise.all([
                db.ref(`osint_packets/${region}`)
                    .orderByChild('timestamp')
                    .startAt(cutoff)
                    .limitToLast(maxPackets)
                    .once('value'),
                db.ref(`osint_packets/${region}/packets`)
                    .orderByChild('timestamp')
                    .startAt(cutoff)
                    .limitToLast(maxPackets)
                    .once('value')
            ]);
            // Merge results (flat takes precedence)
            const nestedPackets = (_a = nestedSnap.val()) !== null && _a !== void 0 ? _a : {};
            const flatPackets = (_b = flatSnap.val()) !== null && _b !== void 0 ? _b : {};
            // Filter out 'packets' key from flat results
            const cleanFlatPackets = {};
            for (const [key, val] of Object.entries(flatPackets)) {
                if (key !== 'packets' && typeof val === 'object' && val !== null) {
                    cleanFlatPackets[key] = val;
                }
            }
            const packets = Object.assign(Object.assign({}, nestedPackets), cleanFlatPackets);
            totalFound += Object.keys(packets).length;
            for (const [id, packet] of Object.entries(packets)) {
                if (allPackets.length >= maxPackets)
                    break;
                if (seenIds.has(id))
                    continue;
                seenIds.add(id);
                const p = packet;
                // Get text (title/summary only, truncated)
                const text = p.title || p.summary || ((_c = p.content) === null || _c === void 0 ? void 0 : _c.substring(0, MAX_TEXT_LENGTH)) || '';
                if (!text || text.length < 20) {
                    skipped++;
                    continue;
                }
                allPackets.push({
                    id,
                    source: (0, index_1.resolvePacketSource)(p), // DATA HYGIENE: resolve from multiple fields
                    text: text.substring(0, MAX_TEXT_LENGTH),
                    url: p.url,
                    timestamp: p.timestamp || p.publishedAt || p.createdAt,
                    sourceType: p.sourceType
                });
            }
            firebase_functions_1.logger.debug(`[DiagPrecursor] Region ${region}: ${Object.keys(packets).length} packets found`);
        }
        catch (error) {
            firebase_functions_1.logger.warn(`[DiagPrecursor] Error loading osint_packets/${region}: ${error.message}`);
        }
    }
    firebase_functions_1.logger.info('[DiagPrecursor] Packet loading complete', {
        totalFound,
        loaded: allPackets.length,
        skipped,
        regionsQueried: regionsToQuery.length
    });
    return {
        packets: allPackets,
        stats: {
            total: totalFound,
            loaded: allPackets.length,
            skipped,
            regionsQueried: regionsToQuery
        }
    };
}
// ============================================================
// ENDPOINT
// ============================================================
exports.diagPrecursorTier = (0, https_1.onRequest)({
    region: "us-central1",
    memory: "1GiB",
    timeoutSeconds: 60
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const db = (0, utils_1.getDb)();
    try {
        const { region, marketId } = req.body || req.query;
        if (!region || !marketId) {
            res.status(400).json({ error: 'Missing region or marketId' });
            return;
        }
        // Load market metadata only
        const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}`).once('value');
        const market = marketSnap.val();
        if (!market) {
            res.status(404).json({ error: 'Market not found' });
            return;
        }
        const marketQuestion = market.question || market.title || '';
        // Use same resolution time logic as deepAssessV4
        const marketResolutionTime = market.endDate || market.deadline
            ? new Date(market.endDate || market.deadline).getTime()
            : null;
        // Infer market class early (cheap)
        const marketClass = (0, index_1.inferMarketClass)(marketQuestion);
        // Calculate CPA eligibility checks (before loading packets)
        const now = Date.now();
        const hoursUntilResolution = marketResolutionTime
            ? (marketResolutionTime - now) / (1000 * 60 * 60)
            : null;
        const minHorizonHours = index_1.CONTEXTUAL_AGGREGATION_RULES.MIN_HORIZON_MONTHS * 30 * 24;
        const isLongHorizon = hoursUntilResolution !== null && hoursUntilResolution >= minHorizonHours;
        const isCpaEligibleClass = index_1.CONTEXTUAL_AGGREGATION_RULES.ELIGIBLE_MARKET_CLASSES.includes(marketClass);
        firebase_functions_1.logger.info('[DiagPrecursor] Analyzing market', {
            region,
            marketId,
            marketClass,
            marketResolutionTime: marketResolutionTime ? new Date(marketResolutionTime).toISOString() : null,
            hoursUntilResolution: hoursUntilResolution === null || hoursUntilResolution === void 0 ? void 0 : hoursUntilResolution.toFixed(0),
            isLongHorizon,
            isCpaEligibleClass
        });
        // Load lightweight packets (uses same paths as deepAssessV4)
        const { packets, stats: packetStats } = await loadLightweightPackets(db, region);
        // Count distinct sources
        const sourceSet = new Set(packets.map(p => p.source));
        // Run precursor gate
        const precursorResult = (0, index_1.evaluatePrecursorGate)({
            marketId,
            region,
            marketQuestion,
            marketClass,
            marketResolutionTime,
            contextStats: {
                articles: packetStats.loaded,
                words: packets.reduce((sum, p) => { var _a; return sum + (((_a = p.text) === null || _a === void 0 ? void 0 : _a.split(/\s+/).length) || 0); }, 0),
                sourcesObserved: sourceSet.size,
                knownSources: 0
            },
            packets: packets.map(p => ({
                id: p.id,
                source: p.source,
                text: p.text,
                url: p.url,
                timestamp: p.timestamp,
                sourceType: p.sourceType
            })),
            preAssessmentPassed: true
        });
        // Get bounds if precursor-only
        const bounds = precursorResult.tier === 'PRECURSOR_ONLY'
            ? (0, index_1.getPrecursorBounds)(marketClass)
            : undefined;
        res.json({
            success: true,
            marketId,
            region,
            marketQuestion: marketQuestion.substring(0, 200),
            marketClass,
            // CPA eligibility info
            cpaEligibility: {
                isLongHorizon,
                isCpaEligibleClass,
                hoursUntilResolution: hoursUntilResolution === null || hoursUntilResolution === void 0 ? void 0 : hoursUntilResolution.toFixed(0),
                minHorizonHours,
                marketResolutionTime: marketResolutionTime ? new Date(marketResolutionTime).toISOString() : null,
                wouldQualify: isLongHorizon && isCpaEligibleClass
            },
            // Tier result
            tier: precursorResult.tier,
            canProceed: precursorResult.canProceed,
            reason: precursorResult.reason,
            abstentionCode: precursorResult.abstentionCode,
            bounds,
            // ════════════════════════════════════════════════════════════════════════
            // EVIDENCE MASS (Quality-weighted threshold gating)
            // ════════════════════════════════════════════════════════════════════════
            evidenceMass: precursorResult.evidenceMass ? {
                totalMass: parseFloat(precursorResult.evidenceMass.totalMass.toFixed(3)),
                threshold: precursorResult.evidenceMass.threshold,
                meetsThreshold: precursorResult.evidenceMass.meetsThreshold,
                upMass: parseFloat(precursorResult.evidenceMass.upMass.toFixed(3)),
                downMass: parseFloat(precursorResult.evidenceMass.downMass.toFixed(3)),
                netDirection: precursorResult.evidenceMass.netDirection,
                distinctSources: precursorResult.evidenceMass.distinctSources,
                assessmentMode: precursorResult.evidenceMass.assessmentMode,
                // Top signal breakdown (audit)
                topContributors: precursorResult.evidenceMass.breakdown
                    .sort((a, b) => b.finalMass - a.finalMass)
                    .slice(0, 5)
                    .map(b => ({
                    type: b.type,
                    direction: b.direction,
                    mass: parseFloat(b.finalMass.toFixed(3)),
                    factors: {
                        weight: b.factors.baseWeight,
                        reliability: parseFloat(b.factors.reliability.toFixed(2)),
                        strength: b.factors.strength,
                        recency: b.factors.recency,
                        diversity: b.factors.diversity
                    }
                }))
            } : undefined,
            // Signal summary
            signalCount: precursorResult.signals.length,
            derivedSignalCount: precursorResult.signals.filter(s => s.derived).length,
            topSignals: precursorResult.signals.slice(0, 5).map(s => ({
                type: s.type,
                direction: s.direction,
                strength: s.strength,
                credibility: s.credibility,
                derived: s.derived || false,
                derivation: s.derivation,
                contributingTypes: s.contributingTypes
            })),
            summary: precursorResult.summary,
            // Packet stats (diagnostic info)
            packetStats: Object.assign(Object.assign({}, packetStats), { distinctSources: sourceSet.size, sources: Array.from(sourceSet).slice(0, 10), maxPackets: MAX_DIAGNOSTIC_PACKETS, recencyWindowHours: RECENCY_WINDOW_HOURS }),
            // Extraction debug
            extraction: precursorResult.extraction ? {
                packetsAnalyzed: precursorResult.extraction.debug.packetsAnalyzed,
                precursorMatches: precursorResult.extraction.debug.precursorMatches,
                confirmatoryMatches: precursorResult.extraction.debug.confirmatoryMatches,
                scoring: precursorResult.extraction.scoring
            } : undefined
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('[DiagPrecursor] Error:', error);
        res.status(500).json({ error: error.message });
    }
});
//# sourceMappingURL=diag-precursor-tier.js.map