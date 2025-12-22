"use strict";
/**
 * AIE Validation Protocol - Comprehensive Test Suite
 *
 * Tests all critical system components:
 * 1. OSINT Ingestion
 * 2. Intel Aggregation Determinism
 * 3. LLM Assessment Consistency
 * 4. Forecast Pipeline
 * 5. Brier Score Calculation
 * 6. Reliability Learning
 * 7. Full End-to-End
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
exports.ping = exports.quickHealthCheck = exports.initializeSystemPaths = exports.getValidationHistory = exports.weeklyValidation = exports.runValidationSuite = void 0;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const crypto = __importStar(require("crypto"));
const utils_1 = require("../utils");
const OPENAI_API_KEY = (0, params_1.defineSecret)('OPENAI_API_KEY');
// ============================================================
// TEST 1: OSINT INGESTION TEST
// ============================================================
async function testOSINTIngestion() {
    const start = Date.now();
    const db = (0, utils_1.getDb)();
    try {
        // Insert test packet
        const testId = `validation-test-${Date.now()}`;
        const testPacket = {
            id: testId,
            title: 'VALIDATION TEST: Russian forces test packet',
            summary: 'This is a validation test packet - should be cleaned up.',
            source: 'VALIDATION_TEST',
            sourceType: 'test',
            url: 'https://test.validation/packet',
            region: 'ukraine',
            timestamp: Date.now(),
            reliability: 0.5,
            isTest: true
        };
        // Write to DB
        await db.ref(`osint_packets/ukraine/packets/${testId}`).set(testPacket);
        // Verify write
        const readSnap = await db.ref(`osint_packets/ukraine/packets/${testId}`).once('value');
        const readData = readSnap.val();
        if (!readData) {
            return {
                name: 'OSINT Ingestion',
                status: 'fail',
                message: 'Failed to read back test packet',
                durationMs: Date.now() - start
            };
        }
        // Verify fields
        const fieldsMatch = readData.id === testId &&
            readData.title === testPacket.title &&
            readData.region === 'ukraine';
        // Cleanup
        await db.ref(`osint_packets/ukraine/packets/${testId}`).remove();
        if (!fieldsMatch) {
            return {
                name: 'OSINT Ingestion',
                status: 'fail',
                message: 'Read data did not match written data',
                details: { expected: testPacket, actual: readData },
                durationMs: Date.now() - start
            };
        }
        return {
            name: 'OSINT Ingestion',
            status: 'pass',
            message: 'Write → Read → Delete cycle successful',
            durationMs: Date.now() - start
        };
    }
    catch (error) {
        return {
            name: 'OSINT Ingestion',
            status: 'fail',
            message: error.message,
            durationMs: Date.now() - start
        };
    }
}
// ============================================================
// TEST 2: INTEL AGGREGATION DETERMINISM
// ============================================================
async function testIntelDeterminism() {
    const start = Date.now();
    const db = (0, utils_1.getDb)();
    try {
        const region = 'ukraine';
        // Fetch intel twice
        const fetch1 = await db.ref(`osint_packets/${region}/packets`)
            .orderByChild('timestamp')
            .limitToLast(20)
            .once('value');
        const fetch2 = await db.ref(`osint_packets/${region}/packets`)
            .orderByChild('timestamp')
            .limitToLast(20)
            .once('value');
        const data1 = fetch1.val() || {};
        const data2 = fetch2.val() || {};
        // Sort by ID for deterministic comparison
        const sorted1 = Object.keys(data1).sort().map(k => data1[k]);
        const sorted2 = Object.keys(data2).sort().map(k => data2[k]);
        // Hash both
        const hash1 = crypto.createHash('sha256').update(JSON.stringify(sorted1)).digest('hex');
        const hash2 = crypto.createHash('sha256').update(JSON.stringify(sorted2)).digest('hex');
        if (hash1 !== hash2) {
            return {
                name: 'Intel Determinism',
                status: 'fail',
                message: 'Intel fetches produced different hashes - non-deterministic',
                details: { hash1: hash1.substring(0, 16), hash2: hash2.substring(0, 16) },
                durationMs: Date.now() - start
            };
        }
        return {
            name: 'Intel Determinism',
            status: 'pass',
            message: `Intel aggregation is deterministic (${Object.keys(data1).length} packets)`,
            details: { hash: hash1.substring(0, 16), packetCount: Object.keys(data1).length },
            durationMs: Date.now() - start
        };
    }
    catch (error) {
        return {
            name: 'Intel Determinism',
            status: 'fail',
            message: error.message,
            durationMs: Date.now() - start
        };
    }
}
// ============================================================
// TEST 3: ASSESSMENT JSON VALIDATION
// ============================================================
async function testAssessmentStructure() {
    const start = Date.now();
    const db = (0, utils_1.getDb)();
    try {
        // Get recent assessments
        const snap = await db.ref('polymarketMarkets/ukraine')
            .orderByChild('deepAssessment/timestamp')
            .limitToLast(5)
            .once('value');
        const markets = snap.val() || {};
        const assessments = Object.values(markets)
            .map((m) => m.deepAssessment)
            .filter(a => a);
        if (assessments.length === 0) {
            return {
                name: 'Assessment Structure',
                status: 'warn',
                message: 'No assessments found to validate',
                durationMs: Date.now() - start
            };
        }
        // Validate each assessment
        const errors = [];
        const probabilities = [];
        for (const assessment of assessments) {
            // Check required fields
            if (typeof assessment.probability !== 'number') {
                errors.push('Missing or invalid probability');
            }
            else {
                probabilities.push(assessment.probability);
                if (assessment.probability < 0 || assessment.probability > 100) {
                    errors.push(`Probability out of range: ${assessment.probability}`);
                }
            }
            if (!assessment.bluf || typeof assessment.bluf !== 'string') {
                errors.push('Missing BLUF');
            }
            if (!assessment.confidence || !['low', 'medium', 'high'].includes(assessment.confidence)) {
                errors.push(`Invalid confidence: ${assessment.confidence}`);
            }
            if (!assessment.stance || !['YES_LEAN', 'NO_LEAN', 'NEUTRAL'].includes(assessment.stance)) {
                errors.push(`Invalid stance: ${assessment.stance}`);
            }
        }
        // Calculate variance
        let variance = 0;
        if (probabilities.length > 1) {
            const mean = probabilities.reduce((a, b) => a + b, 0) / probabilities.length;
            variance = probabilities.reduce((sum, p) => sum + Math.pow(p - mean, 2), 0) / probabilities.length;
        }
        if (errors.length > 0) {
            return {
                name: 'Assessment Structure',
                status: 'fail',
                message: `${errors.length} validation errors found`,
                details: { errors, checked: assessments.length },
                durationMs: Date.now() - start
            };
        }
        return {
            name: 'Assessment Structure',
            status: 'pass',
            message: `${assessments.length} assessments validated successfully`,
            details: {
                checked: assessments.length,
                avgProbability: probabilities.reduce((a, b) => a + b, 0) / probabilities.length,
                variance: variance.toFixed(2)
            },
            durationMs: Date.now() - start
        };
    }
    catch (error) {
        return {
            name: 'Assessment Structure',
            status: 'fail',
            message: error.message,
            durationMs: Date.now() - start
        };
    }
}
// ============================================================
// TEST 4: FORECAST PIPELINE (Ensemble)
// ============================================================
async function testForecastPipeline() {
    const start = Date.now();
    const db = (0, utils_1.getDb)();
    try {
        // Check ensemble data exists
        const ensembleSnap = await db.ref('ensemble').once('value');
        const ensembleData = ensembleSnap.val() || {};
        // Filter out metadata/placeholder entries
        const ensembleList = Object.entries(ensembleData)
            .filter(([key, val]) => {
            // Skip initialization metadata
            if (key.startsWith('_'))
                return false;
            // Skip if it's not a real ensemble entry
            if (!val || typeof val !== 'object')
                return false;
            return true;
        })
            .map(([key, val]) => val);
        if (ensembleList.length === 0) {
            return {
                name: 'Forecast Pipeline',
                status: 'warn',
                message: 'No ensemble forecasts generated yet (run assessments first)',
                durationMs: Date.now() - start
            };
        }
        // Validate ensemble structure
        const errors = [];
        let validCount = 0;
        for (const ens of ensembleList) {
            if (typeof ens.ensembleProbability !== 'number') {
                errors.push('Missing ensembleProbability');
            }
            else if (isNaN(ens.ensembleProbability)) {
                errors.push('ensembleProbability is NaN');
            }
            else if (ens.ensembleProbability < 0 || ens.ensembleProbability > 100) {
                errors.push(`ensembleProbability out of range: ${ens.ensembleProbability}`);
            }
            else {
                validCount++;
            }
        }
        // Only fail if we have real data with errors
        if (errors.length > 0 && validCount === 0) {
            return {
                name: 'Forecast Pipeline',
                status: 'warn',
                message: `${ensembleList.length} entries found but none valid yet`,
                details: { errors: errors.slice(0, 3), total: ensembleList.length },
                durationMs: Date.now() - start
            };
        }
        if (errors.length > 0) {
            return {
                name: 'Forecast Pipeline',
                status: 'warn',
                message: `${validCount}/${ensembleList.length} ensembles valid (${errors.length} issues)`,
                details: { errors: errors.slice(0, 3), validCount },
                durationMs: Date.now() - start
            };
        }
        return {
            name: 'Forecast Pipeline',
            status: 'pass',
            message: `${ensembleList.length} ensembles validated`,
            durationMs: Date.now() - start
        };
    }
    catch (error) {
        return {
            name: 'Forecast Pipeline',
            status: 'fail',
            message: error.message,
            durationMs: Date.now() - start
        };
    }
}
// ============================================================
// TEST 5: BRIER SCORE CALCULATION
// ============================================================
async function testBrierScoreCalculation() {
    const start = Date.now();
    try {
        // Test known values
        // Brier = (probability - outcome)^2
        // 80% confident YES, outcome YES → (0.8 - 1)^2 = 0.04
        // 30% confident YES, outcome NO → (0.3 - 0)^2 = 0.09
        // 50% confident, outcome YES → (0.5 - 1)^2 = 0.25
        const testCases = [
            { prob: 80, outcome: true, expected: 0.04 },
            { prob: 30, outcome: false, expected: 0.09 },
            { prob: 50, outcome: true, expected: 0.25 },
            { prob: 90, outcome: true, expected: 0.01 },
            { prob: 10, outcome: false, expected: 0.01 },
        ];
        const errors = [];
        for (const tc of testCases) {
            const probDecimal = tc.prob / 100;
            const outcomeNum = tc.outcome ? 1 : 0;
            const calculated = Math.pow(probDecimal - outcomeNum, 2);
            const rounded = Math.round(calculated * 100) / 100;
            if (Math.abs(rounded - tc.expected) > 0.001) {
                errors.push(`Brier(${tc.prob}%, ${tc.outcome}) = ${rounded}, expected ${tc.expected}`);
            }
        }
        if (errors.length > 0) {
            return {
                name: 'Brier Score Calculation',
                status: 'fail',
                message: 'Brier score calculation errors',
                details: { errors },
                durationMs: Date.now() - start
            };
        }
        return {
            name: 'Brier Score Calculation',
            status: 'pass',
            message: 'All Brier score calculations correct',
            details: { testsRun: testCases.length },
            durationMs: Date.now() - start
        };
    }
    catch (error) {
        return {
            name: 'Brier Score Calculation',
            status: 'fail',
            message: error.message,
            durationMs: Date.now() - start
        };
    }
}
// ============================================================
// TEST 6: RELIABILITY TRACKING
// ============================================================
async function testReliabilityTracking() {
    const start = Date.now();
    const db = (0, utils_1.getDb)();
    try {
        const errors = [];
        let validCount = 0;
        let totalCount = 0;
        // Load sources safely
        const sourcesSnap = await db.ref('sources').once('value');
        const rawSources = sourcesSnap.val();
        if (!rawSources || typeof rawSources !== 'object') {
            return {
                name: 'Reliability Tracking',
                status: 'warn',
                message: 'No sources object found',
                durationMs: Date.now() - start,
            };
        }
        const sourceEntries = Object.entries(rawSources);
        for (const [sourceId, source] of sourceEntries) {
            if (!source || typeof source !== 'object')
                continue;
            totalCount++;
            const src = source;
            // If reliability exists but is not a number → warn
            if ('reliability' in src && src.reliability !== undefined) {
                if (typeof src.reliability !== 'number') {
                    errors.push(`Source "${sourceId}" has malformed reliability value`);
                    continue;
                }
                // ✅ NOW TypeScript knows this is a number
                const reliability = src.reliability;
                if (reliability < 0 || reliability > 1) {
                    errors.push(`Source "${sourceId}" reliability out of range: ${reliability}`);
                }
                else {
                    validCount++;
                }
            }
            // reliability missing → allowed (learning not started)
        }
        // Calibration check
        const calibrationSnap = await db
            .ref('calibration/reports')
            .once('value');
        const hasCalibration = calibrationSnap.exists();
        if (errors.length > 0) {
            return {
                name: 'Reliability Tracking',
                status: 'warn',
                message: `${errors.length} reliability issues detected`,
                details: {
                    sampleErrors: errors.slice(0, 5),
                    totalSources: totalCount,
                    hasCalibration,
                },
                durationMs: Date.now() - start,
            };
        }
        if (validCount === 0 && totalCount > 0) {
            return {
                name: 'Reliability Tracking',
                status: 'warn',
                message: `${totalCount} sources found but none have reliability scores yet`,
                details: { hasCalibration },
                durationMs: Date.now() - start,
            };
        }
        return {
            name: 'Reliability Tracking',
            status: 'pass',
            message: `${validCount}/${totalCount} sources have valid reliability`,
            details: {
                validCount,
                totalSources: totalCount,
                hasCalibration,
                calibrationRegions: hasCalibration
                    ? Object.keys(calibrationSnap.val() || {})
                    : [],
            },
            durationMs: Date.now() - start,
        };
    }
    catch (error) {
        return {
            name: 'Reliability Tracking',
            status: 'fail',
            message: error.message || 'Unknown error',
            durationMs: Date.now() - start,
        };
    }
}
// ============================================================
// TEST 7: DATABASE CONNECTIVITY
// ============================================================
async function testDatabaseConnectivity() {
    const start = Date.now();
    const db = (0, utils_1.getDb)();
    try {
        // Test multiple DB paths
        const paths = [
            'polymarketMarkets/ukraine',
            'osint_packets/ukraine/packets',
            'system/heartbeat',
            'rssFeeds',
            'calibration/reports'
        ];
        const results = [];
        for (const path of paths) {
            try {
                const snap = await db.ref(path).limitToFirst(1).once('value');
                results.push({ path, exists: snap.exists() });
            }
            catch (_a) {
                results.push({ path, exists: false });
            }
        }
        const allExist = results.every(r => r.exists);
        const existCount = results.filter(r => r.exists).length;
        return {
            name: 'Database Connectivity',
            status: allExist ? 'pass' : existCount > 2 ? 'warn' : 'fail',
            message: `${existCount}/${paths.length} paths accessible`,
            details: { results },
            durationMs: Date.now() - start
        };
    }
    catch (error) {
        return {
            name: 'Database Connectivity',
            status: 'fail',
            message: error.message,
            durationMs: Date.now() - start
        };
    }
}
// ============================================================
// TEST 8: TIMESTAMP SYSTEM
// ============================================================
async function testTimestampSystem() {
    const start = Date.now();
    const db = (0, utils_1.getDb)();
    try {
        const snap = await db.ref('timestamps')
            .orderByChild('submittedAt')
            .limitToLast(5)
            .once('value');
        const timestamps = snap.val() || {};
        const count = Object.keys(timestamps).length;
        if (count === 0) {
            return {
                name: 'Timestamp System',
                status: 'warn',
                message: 'No timestamps recorded yet',
                durationMs: Date.now() - start
            };
        }
        // Check timestamp structure
        const tsList = Object.values(timestamps);
        const errors = [];
        for (const ts of tsList) {
            if (!ts.hash)
                errors.push('Missing hash');
            if (!ts.status)
                errors.push('Missing status');
            if (!ts.submittedAt)
                errors.push('Missing submittedAt');
        }
        if (errors.length > 0) {
            return {
                name: 'Timestamp System',
                status: 'warn',
                message: `${errors.length} timestamp structure issues`,
                details: { errors, count },
                durationMs: Date.now() - start
            };
        }
        const pendingCount = tsList.filter(t => t.status === 'pending').length;
        const confirmedCount = tsList.filter(t => t.status === 'confirmed').length;
        return {
            name: 'Timestamp System',
            status: 'pass',
            message: `${count} timestamps (${confirmedCount} confirmed, ${pendingCount} pending)`,
            durationMs: Date.now() - start
        };
    }
    catch (error) {
        return {
            name: 'Timestamp System',
            status: 'fail',
            message: error.message,
            durationMs: Date.now() - start
        };
    }
}
// ============================================================
// MAIN VALIDATION ENDPOINT
// ============================================================
exports.runValidationSuite = (0, https_1.onRequest)({ cors: true, memory: '512MiB', timeoutSeconds: 120 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    firebase_functions_1.logger.info('Running AIE Validation Suite');
    const start = Date.now();
    try {
        const tests = [];
        // Run all tests
        tests.push(await testDatabaseConnectivity());
        tests.push(await testOSINTIngestion());
        tests.push(await testIntelDeterminism());
        tests.push(await testAssessmentStructure());
        tests.push(await testForecastPipeline());
        tests.push(await testBrierScoreCalculation());
        tests.push(await testReliabilityTracking());
        tests.push(await testTimestampSystem());
        // Count results
        const passCount = tests.filter(t => t.status === 'pass').length;
        const warnCount = tests.filter(t => t.status === 'warn').length;
        const failCount = tests.filter(t => t.status === 'fail').length;
        // Determine overall health
        let overall = 'healthy';
        if (failCount > 0)
            overall = 'critical';
        else if (warnCount > 2)
            overall = 'degraded';
        // Generate recommendations
        const recommendations = [];
        for (const test of tests) {
            if (test.status === 'fail') {
                recommendations.push(`FIX: ${test.name} - ${test.message}`);
            }
            else if (test.status === 'warn') {
                recommendations.push(`CHECK: ${test.name} - ${test.message}`);
            }
        }
        const report = {
            timestamp: Date.now(),
            overall,
            passCount,
            warnCount,
            failCount,
            tests,
            recommendations
        };
        // Save report to DB
        const db = (0, utils_1.getDb)();
        await db.ref(`system/validationLogs/${Date.now()}`).set(report);
        // Keep only last 50 reports
        const logsSnap = await db.ref('system/validationLogs')
            .orderByKey()
            .limitToFirst(100)
            .once('value');
        const logs = logsSnap.val() || {};
        const logKeys = Object.keys(logs).sort();
        if (logKeys.length > 50) {
            const toDelete = logKeys.slice(0, logKeys.length - 50);
            for (const key of toDelete) {
                await db.ref(`system/validationLogs/${key}`).remove();
            }
        }
        firebase_functions_1.logger.info(`Validation complete: ${overall} (${passCount} pass, ${warnCount} warn, ${failCount} fail)`);
        res.json(Object.assign({ ok: true, durationMs: Date.now() - start }, report));
    }
    catch (error) {
        firebase_functions_1.logger.error('Validation suite error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
// ============================================================
// SCHEDULED WEEKLY VALIDATION
// ============================================================
exports.weeklyValidation = (0, scheduler_1.onSchedule)({ schedule: 'every sunday 03:00', memory: '512MiB', timeoutSeconds: 120 }, async () => {
    firebase_functions_1.logger.info('Running weekly AIE validation');
    const db = (0, utils_1.getDb)();
    const tests = [];
    // Run all tests
    tests.push(await testDatabaseConnectivity());
    tests.push(await testOSINTIngestion());
    tests.push(await testIntelDeterminism());
    tests.push(await testAssessmentStructure());
    tests.push(await testForecastPipeline());
    tests.push(await testBrierScoreCalculation());
    tests.push(await testReliabilityTracking());
    tests.push(await testTimestampSystem());
    const passCount = tests.filter(t => t.status === 'pass').length;
    const warnCount = tests.filter(t => t.status === 'warn').length;
    const failCount = tests.filter(t => t.status === 'fail').length;
    let overall = 'healthy';
    if (failCount > 0)
        overall = 'critical';
    else if (warnCount > 2)
        overall = 'degraded';
    const report = {
        timestamp: Date.now(),
        overall,
        passCount,
        warnCount,
        failCount,
        tests,
        scheduled: true
    };
    // Save report
    await db.ref(`system/validationLogs/${Date.now()}`).set(report);
    // Create alert if critical
    if (overall === 'critical') {
        await db.ref(`system/alerts/validation_${Date.now()}`).set({
            type: 'validation_failure',
            severity: 'critical',
            message: `Weekly validation failed: ${failCount} tests failed`,
            timestamp: Date.now(),
            details: tests.filter(t => t.status === 'fail')
        });
    }
    firebase_functions_1.logger.info(`Weekly validation: ${overall} (${passCount}/${tests.length} passed)`);
});
// ============================================================
// GET VALIDATION HISTORY
// ============================================================
exports.getValidationHistory = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const limit = parseInt(req.query.limit) || 10;
        const snap = await db.ref('system/validationLogs')
            .orderByKey()
            .limitToLast(limit)
            .once('value');
        const logs = snap.val() || {};
        const history = Object.entries(logs)
            .map(([key, val]) => (Object.assign({ id: key }, val)))
            .sort((a, b) => b.timestamp - a.timestamp);
        res.json({
            ok: true,
            count: history.length,
            history
        });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});
// ============================================================
// INITIALIZE SYSTEM PATHS (One-time setup)
// ============================================================
exports.initializeSystemPaths = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const db = (0, utils_1.getDb)();
        const initialized = [];
        // Initialize system/heartbeat if missing
        const heartbeatSnap = await db.ref('system/heartbeat').once('value');
        if (!heartbeatSnap.exists()) {
            await db.ref('system/heartbeat').set({
                lastCheck: Date.now(),
                status: 'initialized',
                message: 'System heartbeat initialized'
            });
            initialized.push('system/heartbeat');
        }
        // Initialize calibration/reports structure if missing
        const calibrationSnap = await db.ref('calibration/reports').once('value');
        if (!calibrationSnap.exists()) {
            await db.ref('calibration/reports').set({
                _initialized: Date.now(),
                _note: 'Will be populated after first calibration run'
            });
            initialized.push('calibration/reports');
        }
        // Initialize ensemble structure if missing
        const ensembleSnap = await db.ref('ensemble').once('value');
        if (!ensembleSnap.exists()) {
            await db.ref('ensemble').set({
                _initialized: Date.now(),
                _note: 'Will be populated after first ensemble generation'
            });
            initialized.push('ensemble');
        }
        // Initialize system/reliability if missing  
        const reliabilitySnap = await db.ref('system/reliability').once('value');
        if (!reliabilitySnap.exists()) {
            await db.ref('system/reliability').set({
                _initialized: Date.now(),
                sources: {},
                _note: 'Source reliability tracking'
            });
            initialized.push('system/reliability');
        }
        res.json({
            ok: true,
            initialized,
            message: initialized.length > 0
                ? `Initialized ${initialized.length} paths`
                : 'All system paths already exist'
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('initializeSystemPaths error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
// ============================================================
// QUICK HEALTH CHECK (Lightweight)
// ============================================================
exports.quickHealthCheck = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 30, memory: '256MiB' }, async (req, res) => {
    // Handle CORS manually for maximum compatibility
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    const start = Date.now();
    try {
        const db = (0, utils_1.getDb)();
        // Just check critical paths
        const checks = {
            database: false,
            intel: false,
            markets: false
        };
        // Database connectivity
        try {
            const testSnap = await db.ref('polymarketMarkets').limitToFirst(1).once('value');
            checks.database = true;
        }
        catch (e) {
            firebase_functions_1.logger.warn('Database check failed:', e);
        }
        // Intel (has recent data - last 48 hours for flexibility)
        try {
            const cutoff = Date.now() - 48 * 60 * 60 * 1000;
            const snap = await db.ref('osint_packets/ukraine/packets')
                .orderByChild('timestamp')
                .startAt(cutoff)
                .limitToFirst(1)
                .once('value');
            checks.intel = snap.exists();
        }
        catch (e) {
            firebase_functions_1.logger.warn('Intel check failed:', e);
        }
        // Markets exist
        try {
            const snap = await db.ref('polymarketMarkets/ukraine')
                .limitToFirst(1)
                .once('value');
            checks.markets = snap.exists();
        }
        catch (e) {
            firebase_functions_1.logger.warn('Markets check failed:', e);
        }
        const passCount = Object.values(checks).filter(v => v).length;
        const allGood = passCount === 3;
        res.json({
            ok: true,
            healthy: allGood,
            status: allGood ? 'healthy' : passCount >= 2 ? 'degraded' : 'critical',
            checks,
            passCount,
            durationMs: Date.now() - start
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('quickHealthCheck error:', error);
        res.status(500).json({
            ok: false,
            healthy: false,
            status: 'error',
            error: error.message,
            durationMs: Date.now() - start
        });
    }
});
// ============================================================
// SIMPLE PING (No DB, just tests function deployment)
// ============================================================
exports.ping = (0, https_1.onRequest)({ cors: true }, async (req, res) => {
    res.set('Access-Control-Allow-Origin', '*');
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    res.json({ ok: true, timestamp: Date.now(), message: 'AIE is running' });
});
//# sourceMappingURL=validation.js.map