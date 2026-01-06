"use strict";
/**
 * ASSESSMENT HARDENING - RELEVANT SOURCES
 *
 * Source attribution for assessments (NewsMatch-like, V1-safe).
 * Selection is DETERMINISTIC - LLM only annotates.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSourceAttribution = buildSourceAttribution;
exports.formatSourcesForUI = formatSourcesForUI;
exports.validateAttribution = validateAttribution;
const utils_1 = require("../../utils");
const firebase_functions_1 = require("firebase-functions");
const types_sources_1 = require("./types-sources");
async function loadPacketsByIds(country, packetIds) {
    const results = new Map();
    if (packetIds.length === 0)
        return results;
    try {
        const db = (0, utils_1.getDb)();
        const packetsRef = db.ref(`osint_packets/${country}/packets`);
        for (const packetId of packetIds) {
            const snapshot = await packetsRef.child(packetId).once('value');
            if (snapshot.exists()) {
                results.set(packetId, Object.assign({ packetId }, snapshot.val()));
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`[RelevantSources] Load failed: ${error.message}`);
    }
    return results;
}
// ═══════════════════════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════════════════════
const SOURCE_DISPLAY_NAMES = {
    'rbc_news': 'RBC', 'meduzalive': 'Meduza', 'kommersant': 'Kommersant',
    'tvrain': 'TV Rain', 'theins_ru': 'The Insider', 'bbcrussian': 'BBC Russian',
    'rybar': 'Rybar', 'dva_majors': 'Two Majors', 'tass_agency': 'TASS',
    'ria_novosti': 'RIA Novosti', 'DeepStateUA': 'DeepState'
};
function getSourceDisplayName(sourceId) {
    return SOURCE_DISPLAY_NAMES[sourceId] || sourceId;
}
function extractTitle(packet) {
    if (packet.title)
        return packet.title;
    const text = packet.text || packet.content || '';
    const firstLine = text.split('\n')[0].trim();
    return firstLine.length > 100 ? firstLine.substring(0, 97) + '...' : (firstLine || 'Untitled');
}
function formatTimestamp(packet) {
    if (packet.publishedAt)
        return packet.publishedAt;
    if (packet.timestamp)
        return new Date(packet.timestamp).toISOString();
    return new Date().toISOString();
}
function generateRelevanceNote(packet, llmNote) {
    if (llmNote)
        return llmNote;
    const text = (packet.text || packet.content || '').toLowerCase();
    if (text.includes('appointed') || text.includes('назначен'))
        return 'Reports leadership appointment';
    if (text.includes('removed') || text.includes('уволен'))
        return 'Reports leadership change';
    if (text.includes('captured') || text.includes('захвачен'))
        return 'Reports territorial change';
    if (text.includes('ceasefire') || text.includes('перемирие'))
        return 'Reports diplomatic development';
    return 'Source relevant to assessment';
}
// ═══════════════════════════════════════════════════════════════════════════════
// MAIN BUILDER
// ═══════════════════════════════════════════════════════════════════════════════
async function buildSourceAttribution(country, usedPacketIds, marketQuestion, llmRelevanceNotes, excludedPackets) {
    const packets = await loadPacketsByIds(country, usedPacketIds);
    const relevantSources = [];
    for (const packetId of usedPacketIds) {
        const packet = packets.get(packetId);
        if (!packet)
            continue;
        const sourceId = packet.source || packet.channel || 'unknown';
        relevantSources.push({
            sourceId,
            sourceName: getSourceDisplayName(sourceId),
            title: extractTitle(packet),
            publishedAt: formatTimestamp(packet),
            packetId,
            relevanceNote: generateRelevanceNote(packet, llmRelevanceNotes === null || llmRelevanceNotes === void 0 ? void 0 : llmRelevanceNotes.get(packetId)),
            url: packet.url,
            sourceTier: packet.sourceTier || 2,
            isPrimaryDriver: (packet.sourceTier || 2) === 1
        });
    }
    // Sort by tier then recency (deterministic)
    relevantSources.sort((a, b) => {
        if ((a.sourceTier || 2) !== (b.sourceTier || 2)) {
            return (a.sourceTier || 2) - (b.sourceTier || 2);
        }
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });
    // Limit to max
    const limited = relevantSources.slice(0, types_sources_1.RELEVANT_SOURCES_BOUNDS.MAX_SOURCES_DISPLAYED);
    return {
        relevantSources: limited,
        excludedSources: excludedPackets === null || excludedPackets === void 0 ? void 0 : excludedPackets.map(e => ({ packetId: e.packetId, exclusionReason: e.reason })),
        coverage: {
            totalPacketsAvailable: packets.size + ((excludedPackets === null || excludedPackets === void 0 ? void 0 : excludedPackets.length) || 0),
            packetsUsed: usedPacketIds.length,
            packetsExcluded: (excludedPackets === null || excludedPackets === void 0 ? void 0 : excludedPackets.length) || 0
        }
    };
}
function formatSourcesForUI(attribution) {
    const tierLabels = { 1: 'Primary', 2: 'Secondary', 3: 'State Media' };
    return {
        headline: `Based on ${attribution.relevantSources.length} sources`,
        sources: attribution.relevantSources.map(s => ({
            name: s.sourceName || s.sourceId,
            date: new Date(s.publishedAt).toLocaleDateString(),
            url: s.url,
            relevance: s.relevanceNote,
            tier: tierLabels[s.sourceTier || 2] || 'Other'
        }))
    };
}
function validateAttribution(attribution, actualContextPacketIds) {
    const errors = [];
    for (const source of attribution.relevantSources) {
        if (!actualContextPacketIds.includes(source.packetId)) {
            errors.push(`Source ${source.packetId} was not in assessment context`);
        }
    }
    return { valid: errors.length === 0, errors };
}
//# sourceMappingURL=relevant-sources.js.map