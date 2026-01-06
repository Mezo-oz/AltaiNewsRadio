"use strict";
/**
 * OSINT Ingestion Stats Endpoint
 *
 * Purpose: Report how many new OSINT packets were ingested within a given time window.
 *
 * Used for:
 * - Smoke testing
 * - Pipeline health checks
 * - Discord alerts
 * - Operational visibility
 *
 * This is a read-only observability endpoint that does not affect forecasting logic.
 *
 * @version 1.0.0
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.getOsintIngestionStats = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const requireApiKey_1 = require("../api/auth/requireApiKey");
const getApiKeysDb_1 = require("../api/firestore/getApiKeysDb");
const utils_1 = require("../utils");
// ════════════════════════════════════════════════════════════════════════════════
// CONSTANTS
// ════════════════════════════════════════════════════════════════════════════════
/**
 * Regions to check for OSINT packets.
 * Canonical path: osint_packets/{region}/packets/*
 */
const OSINT_REGIONS = [
    'ukraine', 'russia', 'israel', 'gaza', 'iran', 'china',
    'syria', 'yemen', 'middle_east', 'global', 'taiwan',
    'northkorea', 'southkorea', 'india', 'pakistan', 'venezuela',
    'thailand', 'cambodia', 'myanmar', 'lebanon'
];
// ════════════════════════════════════════════════════════════════════════════════
// MAIN ENDPOINT
// ════════════════════════════════════════════════════════════════════════════════
exports.getOsintIngestionStats = (0, https_1.onRequest)({
    secrets: [getApiKeysDb_1.API_KEYS_FIRESTORE_DB_ID],
    timeoutSeconds: 120,
    memory: '512MiB'
}, async (req, res) => {
    var _a;
    const startTime = Date.now();
    try {
        // ════════════════════════════════════════════════════════════════════════
        // AUTH CHECK
        // ════════════════════════════════════════════════════════════════════════
        await (0, requireApiKey_1.requireApiKey)(req);
        // ════════════════════════════════════════════════════════════════════════
        // PARSE PARAMETERS
        // ════════════════════════════════════════════════════════════════════════
        const regionParam = req.query.region;
        const sinceHoursParam = req.query.sinceHours;
        const groupBySourceParam = req.query.groupBySource;
        const sinceHours = sinceHoursParam ? parseInt(sinceHoursParam, 10) : 24;
        const groupBySource = groupBySourceParam === 'true';
        // Validate sinceHours
        if (isNaN(sinceHours) || sinceHours < 1 || sinceHours > 168) {
            res.status(400).json({
                success: false,
                error: 'sinceHours must be between 1 and 168 (7 days)',
                queriedAt: Date.now()
            });
            return;
        }
        // Determine regions to check
        const regionsToCheck = regionParam
            ? [regionParam.toLowerCase()]
            : OSINT_REGIONS;
        // Calculate cutoff timestamp
        const cutoffTimestamp = Date.now() - (sinceHours * 60 * 60 * 1000);
        firebase_functions_1.logger.info('[OsintStats] Starting query', {
            region: regionParam || 'all',
            sinceHours,
            cutoffTimestamp,
            groupBySource,
            regionsToCheck: regionsToCheck.length
        });
        // ════════════════════════════════════════════════════════════════════════
        // QUERY OSINT PACKETS
        // ════════════════════════════════════════════════════════════════════════
        const db = (0, utils_1.getDb)();
        const regionCounts = {};
        const sourceCounts = {};
        let totalNewPackets = 0;
        let earliestPacketTs = null;
        let latestPacketTs = null;
        const sourceSet = new Set();
        for (const region of regionsToCheck) {
            try {
                // ════════════════════════════════════════════════════════════════════
                // CANONICAL PATH: osint_packets/{region}/packets/*
                // This is where forwarder.py v3 writes packets
                // ════════════════════════════════════════════════════════════════════
                const packetsPath = `osint_packets/${region}/packets`;
                let regionTotal = 0;
                // Query using 'timestamp' field (ms since epoch) - this is what forwarder.py writes
                const snapshot = await db.ref(packetsPath)
                    .orderByChild('timestamp')
                    .startAt(cutoffTimestamp)
                    .once('value');
                if (snapshot.exists()) {
                    const packets = snapshot.val();
                    // Iterate through packets
                    for (const packetId of Object.keys(packets)) {
                        const packet = packets[packetId];
                        // Skip if it's not a valid packet object
                        if (typeof packet !== 'object' || packet === null)
                            continue;
                        if (!packet.id && !packet.text)
                            continue; // Must have id or text to be a packet
                        // Get timestamp - check multiple possible fields
                        // Primary: timestamp (ms), fallback: ingested_at (can be ISO string or ms)
                        let packetTs = packet.timestamp;
                        if (!packetTs && packet.ingested_at) {
                            // Handle ISO string format
                            if (typeof packet.ingested_at === 'string') {
                                packetTs = new Date(packet.ingested_at).getTime();
                            }
                            else {
                                packetTs = packet.ingested_at;
                            }
                        }
                        // Fallback to other timestamp fields
                        if (!packetTs) {
                            packetTs = packet.ts || packet.timestamp_ingested || packet.published_at;
                        }
                        // Validate timestamp is within range (double-check since orderByChild may have gaps)
                        if (!packetTs || packetTs < cutoffTimestamp)
                            continue;
                        // Count packet
                        regionTotal++;
                        totalNewPackets++;
                        // Track source - use source_channel for Telegram packets
                        const source = packet.source_channel
                            || packet.source_id
                            || packet.source
                            || packet.sourceId
                            || 'unknown';
                        sourceSet.add(source);
                        if (groupBySource) {
                            sourceCounts[source] = (sourceCounts[source] || 0) + 1;
                        }
                        // Track timestamp bounds
                        if (earliestPacketTs === null || packetTs < earliestPacketTs) {
                            earliestPacketTs = packetTs;
                        }
                        if (latestPacketTs === null || packetTs > latestPacketTs) {
                            latestPacketTs = packetTs;
                        }
                    }
                }
                // ════════════════════════════════════════════════════════════════════
                // LEGACY PATH: osint_packets/{region}/* (direct children)
                // Some older ingestion paths may have written here
                // ════════════════════════════════════════════════════════════════════
                const legacyPath = `osint_packets/${region}`;
                const legacySnapshot = await db.ref(legacyPath)
                    .orderByChild('timestamp')
                    .startAt(cutoffTimestamp)
                    .once('value');
                if (legacySnapshot.exists()) {
                    const items = legacySnapshot.val();
                    for (const itemId of Object.keys(items)) {
                        // Skip the 'packets' subdirectory
                        if (itemId === 'packets')
                            continue;
                        const packet = items[itemId];
                        if (typeof packet !== 'object' || packet === null)
                            continue;
                        if (!packet.id && !packet.text)
                            continue;
                        let packetTs = packet.timestamp;
                        if (!packetTs && packet.ingested_at) {
                            packetTs = typeof packet.ingested_at === 'string'
                                ? new Date(packet.ingested_at).getTime()
                                : packet.ingested_at;
                        }
                        if (!packetTs) {
                            packetTs = packet.ts || packet.timestamp_ingested || packet.published_at;
                        }
                        if (!packetTs || packetTs < cutoffTimestamp)
                            continue;
                        regionTotal++;
                        totalNewPackets++;
                        const source = packet.source_channel || packet.source_id || packet.source || 'unknown';
                        sourceSet.add(source);
                        if (groupBySource) {
                            sourceCounts[source] = (sourceCounts[source] || 0) + 1;
                        }
                        if (earliestPacketTs === null || packetTs < earliestPacketTs) {
                            earliestPacketTs = packetTs;
                        }
                        if (latestPacketTs === null || packetTs > latestPacketTs) {
                            latestPacketTs = packetTs;
                        }
                    }
                }
                // Only include region in response if it has packets
                if (regionTotal > 0) {
                    regionCounts[region] = regionTotal;
                }
            }
            catch (regionError) {
                firebase_functions_1.logger.warn(`[OsintStats] Error querying region ${region}:`, regionError.message);
                // Continue with other regions
            }
        }
        // ════════════════════════════════════════════════════════════════════════
        // BUILD RESPONSE
        // ════════════════════════════════════════════════════════════════════════
        const queryTimeMs = Date.now() - startTime;
        const response = {
            success: true,
            sinceHours,
            cutoffTimestamp,
            totalNewPackets,
            regions: regionCounts,
            distinctSources: sourceSet.size,
            earliestPacketTs,
            latestPacketTs,
            queriedAt: Date.now(),
            _meta: {
                regionsChecked: regionsToCheck,
                queryTimeMs
            }
        };
        // Only include bySource if requested
        if (groupBySource) {
            // Sort by count descending
            const sortedSources = Object.entries(sourceCounts)
                .sort((a, b) => b[1] - a[1])
                .reduce((acc, [k, v]) => {
                acc[k] = v;
                return acc;
            }, {});
            response.bySource = sortedSources;
        }
        firebase_functions_1.logger.info('[OsintStats] Query complete', {
            totalNewPackets,
            distinctSources: sourceSet.size,
            regionsWithData: Object.keys(regionCounts).length,
            queryTimeMs
        });
        res.json(response);
    }
    catch (error) {
        firebase_functions_1.logger.error('[OsintStats] Error:', error);
        if ((_a = error.message) === null || _a === void 0 ? void 0 : _a.includes('API key')) {
            res.status(401).json({
                success: false,
                error: 'Unauthorized: Invalid or missing API key',
                queriedAt: Date.now()
            });
            return;
        }
        res.status(500).json({
            success: false,
            error: error.message || 'Internal server error',
            queriedAt: Date.now()
        });
    }
});
//# sourceMappingURL=getOsintIngestionStats.js.map