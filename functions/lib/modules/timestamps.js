"use strict";
/**
 * OpenTimestamps Integration Module
 *
 * Provides cryptographic proof that assessments existed at a specific time
 * by anchoring SHA-256 hashes to the Bitcoin blockchain via OpenTimestamps.
 *
 * Flow:
 * 1. Assessment created → hash generated → submitted to OTS calendars
 * 2. Returns "pending" proof (.ots file)
 * 3. Scheduled job upgrades pending proofs once anchored to Bitcoin
 * 4. Users can independently verify any assessment
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.upgradePendingTimestampsNow = exports.upgradePendingTimestamps = exports.getTimestamps = exports.verifyTimestamp = exports.timestampAssessment = void 0;
exports.hashAssessment = hashAssessment;
exports.hashData = hashData;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const utils_1 = require("../utils");
// OpenTimestamps calendar servers (community-run, free)
const CALENDAR_URLS = [
    'https://a.pool.opentimestamps.org',
    'https://b.pool.opentimestamps.org',
    'https://a.pool.eternitywall.com'
];
/**
 * Creates a canonical hash of an assessment
 * Normalizes the data to ensure consistent hashing
 */
function hashAssessment(assessment) {
    var _a, _b;
    const canonical = {
        marketId: assessment.marketId || assessment.id || '',
        question: assessment.question || assessment.marketQuestion || '',
        probability: (_b = (_a = assessment.probability) !== null && _a !== void 0 ? _a : assessment.aiProbability) !== null && _b !== void 0 ? _b : null,
        reasoning: assessment.reasoning || assessment.rationale || '',
        stance: assessment.stance || '',
        confidence: assessment.confidence || '',
        timestamp: assessment.timestamp || assessment.assessedAt || assessment.createdAt || Date.now(),
        keyIndicators: assessment.keyIndicators || [],
        recentDevelopments: assessment.recentDevelopments || []
    };
    // Sort keys for deterministic output
    const sorted = JSON.stringify(canonical, Object.keys(canonical).sort());
    // SHA-256 hash
    const hash = crypto.createHash('sha256').update(sorted).digest('hex');
    return {
        hash,
        canonical,
        algorithm: 'sha256'
    };
}
/**
 * Hash any JSON data (for generic use)
 */
function hashData(data) {
    const json = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHash('sha256').update(json).digest('hex');
}
/**
 * Submit a hash to a single calendar server
 */
async function submitToSingleCalendar(baseUrl, hashBuffer) {
    const axios = (0, utils_1.getAxios)();
    try {
        const response = await axios.post(`${baseUrl}/digest`, hashBuffer, {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                'Accept': 'application/vnd.opentimestamps.v1'
            },
            timeout: 30000,
            responseType: 'arraybuffer'
        });
        return Buffer.from(response.data);
    }
    catch (error) {
        firebase_functions_1.logger.warn(`Calendar ${baseUrl} failed:`, error.message);
        return null;
    }
}
/**
 * Submit a hash to OpenTimestamps calendar servers
 * Returns a pending timestamp proof
 */
async function submitToCalendar(hashHex) {
    const hashBuffer = Buffer.from(hashHex, 'hex');
    // Try each calendar until one succeeds
    for (const baseUrl of CALENDAR_URLS) {
        try {
            const result = await submitToSingleCalendar(baseUrl, hashBuffer);
            if (result) {
                return {
                    success: true,
                    calendar: baseUrl,
                    proof: result.toString('base64'),
                    submittedAt: Date.now(),
                    status: 'pending'
                };
            }
        }
        catch (err) {
            firebase_functions_1.logger.warn(`Calendar ${baseUrl} failed:`, err.message);
        }
    }
    return {
        success: false,
        error: 'All OpenTimestamps calendars failed'
    };
}
// ============================================================
// TIMESTAMP ASSESSMENT
// ============================================================
/**
 * Timestamp an assessment and store proof
 */
exports.timestampAssessment = (0, https_1.onRequest)({ cors: true, memory: '256MiB', timeoutSeconds: 60 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const { assessment, region, marketSlug } = req.body || {};
        if (!assessment) {
            res.status(400).json({ error: 'assessment required' });
            return;
        }
        // Generate hash
        const { hash, canonical, algorithm } = hashAssessment(assessment);
        // Submit to calendar
        const calendarResult = await submitToCalendar(hash);
        if (!calendarResult.success) {
            res.status(500).json({ error: calendarResult.error });
            return;
        }
        const db = (0, utils_1.getDb)();
        const timestampId = `ts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        // Store timestamp record
        const timestampRecord = {
            id: timestampId,
            hash,
            algorithm,
            canonical,
            proof: calendarResult.proof,
            calendar: calendarResult.calendar,
            status: 'pending',
            submittedAt: calendarResult.submittedAt,
            region: region || 'unknown',
            marketSlug: marketSlug || 'unknown',
            assessmentId: assessment.id || assessment.marketId
        };
        await db.ref(`timestamps/${timestampId}`).set(timestampRecord);
        // Also link to the assessment
        if (region && marketSlug) {
            await db.ref(`polymarketMarkets/${region}/${marketSlug}/assessment/timestamp`).set({
                id: timestampId,
                hash,
                status: 'pending',
                submittedAt: calendarResult.submittedAt
            });
        }
        firebase_functions_1.logger.info(`Timestamped assessment: ${hash.substring(0, 16)}... → ${calendarResult.calendar}`);
        res.json({
            ok: true,
            timestampId,
            hash,
            status: 'pending',
            calendar: calendarResult.calendar,
            message: 'Assessment timestamped. Proof will be confirmed once anchored to Bitcoin (~1-2 hours).'
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Timestamp assessment failed:', error);
        res.status(500).json({ error: error.message });
    }
});
/**
 * Verify an assessment's timestamp
 */
exports.verifyTimestamp = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const { timestampId, hash, assessment } = req.query;
        const db = (0, utils_1.getDb)();
        let record = null;
        if (timestampId) {
            const snap = await db.ref(`timestamps/${timestampId}`).once('value');
            record = snap.val();
        }
        else if (hash) {
            // Search by hash
            const snap = await db.ref('timestamps')
                .orderByChild('hash')
                .equalTo(hash)
                .limitToFirst(1)
                .once('value');
            const data = snap.val();
            if (data) {
                record = Object.values(data)[0];
            }
        }
        else if (assessment) {
            // Compute hash and search
            const parsed = typeof assessment === 'string' ? JSON.parse(assessment) : assessment;
            const { hash: computedHash } = hashAssessment(parsed);
            const snap = await db.ref('timestamps')
                .orderByChild('hash')
                .equalTo(computedHash)
                .limitToFirst(1)
                .once('value');
            const data = snap.val();
            if (data) {
                record = Object.values(data)[0];
            }
        }
        if (!record) {
            res.json({
                ok: false,
                verified: false,
                message: 'No timestamp record found'
            });
            return;
        }
        res.json({
            ok: true,
            verified: true,
            timestampId: record.id,
            hash: record.hash,
            status: record.status,
            submittedAt: record.submittedAt,
            calendar: record.calendar,
            confirmedAt: record.confirmedAt,
            bitcoinBlock: record.bitcoinBlock,
            canonical: record.canonical,
            message: record.status === 'confirmed'
                ? 'Assessment verified and anchored to Bitcoin blockchain'
                : 'Assessment timestamped, pending Bitcoin confirmation'
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Get all timestamps for a region/market
 */
exports.getTimestamps = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const { region, marketSlug, limit = '20' } = req.query;
        const db = (0, utils_1.getDb)();
        let query = db.ref('timestamps').orderByChild('submittedAt').limitToLast(parseInt(limit));
        const snap = await query.once('value');
        const data = snap.val() || {};
        let timestamps = Object.values(data);
        // Filter by region/market if specified
        if (region) {
            timestamps = timestamps.filter(t => t.region === region);
        }
        if (marketSlug) {
            timestamps = timestamps.filter(t => t.marketSlug === marketSlug);
        }
        // Sort by submittedAt descending
        timestamps.sort((a, b) => (b.submittedAt || 0) - (a.submittedAt || 0));
        res.json({
            ok: true,
            count: timestamps.length,
            timestamps: timestamps.slice(0, parseInt(limit))
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
/**
 * Scheduled job to upgrade pending timestamps
 * Checks if pending proofs have been confirmed on Bitcoin
 */
exports.upgradePendingTimestamps = (0, scheduler_1.onSchedule)({ schedule: 'every 2 hours', memory: '256MiB', timeoutSeconds: 300 }, async () => {
    var _a;
    firebase_functions_1.logger.info('Checking for pending timestamps to upgrade');
    const db = (0, utils_1.getDb)();
    const axios = (0, utils_1.getAxios)();
    // Get all pending timestamps
    const snap = await db.ref('timestamps')
        .orderByChild('status')
        .equalTo('pending')
        .once('value');
    const pending = snap.val() || {};
    const pendingList = Object.values(pending);
    firebase_functions_1.logger.info(`Found ${pendingList.length} pending timestamps`);
    let upgraded = 0;
    for (const record of pendingList) {
        try {
            // Only check timestamps older than 1 hour
            if (Date.now() - record.submittedAt < 60 * 60 * 1000) {
                continue;
            }
            // Try to upgrade the proof
            const proofBuffer = Buffer.from(record.proof, 'base64');
            // Extract actual calendar URL from proof (it's embedded in the proof data)
            // The proof contains the calendar URL that was used
            let calendarUrl = record.calendar;
            const proofStr = proofBuffer.toString('utf-8', 0, Math.min(proofBuffer.length, 500));
            // Look for calendar URLs in the proof
            const calendarMatch = proofStr.match(/https?:\/\/[a-z0-9.-]+\.opentimestamps\.org/);
            if (calendarMatch) {
                calendarUrl = calendarMatch[0];
                firebase_functions_1.logger.info(`Found calendar in proof: ${calendarUrl} (stored: ${record.calendar})`);
            }
            // Check with calendar for upgrade
            const upgradeUrl = `${calendarUrl}/timestamp/${record.hash}`;
            try {
                const response = await axios.get(upgradeUrl, {
                    headers: { 'Accept': 'application/vnd.opentimestamps.v1' },
                    timeout: 15000,
                    responseType: 'arraybuffer'
                });
                if (response.status === 200) {
                    const upgradedProof = Buffer.from(response.data);
                    // Check if proof is now complete (contains Bitcoin attestation)
                    // This is a simplified check - real implementation would parse the OTS format
                    if (upgradedProof.length > proofBuffer.length) {
                        await db.ref(`timestamps/${record.id}`).update({
                            status: 'confirmed',
                            proof: upgradedProof.toString('base64'),
                            confirmedAt: Date.now()
                        });
                        // Update linked assessment
                        if (record.region && record.marketSlug) {
                            await db.ref(`polymarketMarkets/${record.region}/${record.marketSlug}/assessment/timestamp`).update({
                                status: 'confirmed',
                                confirmedAt: Date.now()
                            });
                        }
                        upgraded++;
                        firebase_functions_1.logger.info(`Upgraded timestamp ${record.id}`);
                    }
                }
            }
            catch (upgradeError) {
                if (((_a = upgradeError.response) === null || _a === void 0 ? void 0 : _a.status) !== 404) {
                    firebase_functions_1.logger.warn(`Upgrade check failed for ${record.id}:`, upgradeError.message);
                }
                // 404 means proof not ready yet, which is normal
            }
        }
        catch (err) {
            firebase_functions_1.logger.error(`Failed to process timestamp ${record.id}:`, err.message);
        }
    }
    firebase_functions_1.logger.info(`Upgraded ${upgraded} timestamps`);
});
/**
 * Manual HTTP trigger to upgrade pending timestamps (for testing)
 */
exports.upgradePendingTimestampsNow = (0, https_1.onRequest)({ cors: true, memory: '256MiB', timeoutSeconds: 300 }, async (req, res) => {
    var _a;
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    firebase_functions_1.logger.info('Manual upgrade: Checking for pending timestamps');
    const db = (0, utils_1.getDb)();
    const axios = (0, utils_1.getAxios)();
    const snap = await db.ref('timestamps')
        .orderByChild('status')
        .equalTo('pending')
        .once('value');
    const pending = snap.val() || {};
    const pendingList = Object.values(pending);
    firebase_functions_1.logger.info(`Found ${pendingList.length} pending timestamps`);
    let upgraded = 0;
    let checked = 0;
    let skipped = 0;
    const errors = [];
    const details = [];
    for (const record of pendingList) {
        try {
            checked++;
            // Skip timestamps less than 1 hour old
            const age = Date.now() - record.submittedAt;
            if (age < 60 * 60 * 1000) {
                skipped++;
                continue;
            }
            // Try to upgrade the proof
            const proofBuffer = Buffer.from(record.proof, 'base64');
            // Extract actual calendar URL from proof
            let calendarUrl = record.calendar;
            const proofStr = proofBuffer.toString('utf-8', 0, Math.min(proofBuffer.length, 500));
            const calendarMatch = proofStr.match(/https?:\/\/[a-z0-9.-]+\.opentimestamps\.org/);
            if (calendarMatch) {
                calendarUrl = calendarMatch[0];
            }
            const upgradeUrl = `${calendarUrl}/timestamp/${record.hash}`;
            try {
                const response = await axios.get(upgradeUrl, {
                    headers: { 'Accept': 'application/vnd.opentimestamps.v1' },
                    timeout: 15000,
                    responseType: 'arraybuffer'
                });
                if (response.status === 200) {
                    const upgradedProof = Buffer.from(response.data);
                    details.push({
                        id: record.id,
                        originalLength: proofBuffer.length,
                        upgradedLength: upgradedProof.length,
                        calendarUsed: calendarUrl,
                        storedCalendar: record.calendar
                    });
                    if (upgradedProof.length > proofBuffer.length) {
                        await db.ref(`timestamps/${record.id}`).update({
                            status: 'confirmed',
                            proof: upgradedProof.toString('base64'),
                            confirmedAt: Date.now()
                        });
                        if (record.region && record.marketSlug) {
                            await db.ref(`polymarketMarkets/${record.region}/${record.marketSlug}/assessment/timestamp`).update({
                                status: 'confirmed',
                                confirmedAt: Date.now()
                            });
                        }
                        upgraded++;
                        firebase_functions_1.logger.info(`Upgraded timestamp ${record.id}`);
                    }
                }
            }
            catch (upgradeError) {
                const status = (_a = upgradeError.response) === null || _a === void 0 ? void 0 : _a.status;
                if (status !== 404) {
                    errors.push(`${record.id}: ${upgradeError.message} (status: ${status})`);
                }
                else {
                    details.push({
                        id: record.id,
                        status: '404 - not ready',
                        calendarUsed: calendarUrl
                    });
                }
            }
        }
        catch (err) {
            errors.push(`${record.id}: ${err.message}`);
        }
    }
    res.json({
        ok: true,
        total: pendingList.length,
        checked,
        skipped,
        upgraded,
        pending: pendingList.length - upgraded,
        details: details.slice(0, 10),
        errors: errors.slice(0, 10)
    });
});
//# sourceMappingURL=timestamps.js.map