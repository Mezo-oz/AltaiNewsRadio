"use strict";
/**
 * Execution Receipts - Cryptographic Pipeline Audit Trail
 *
 * Emits hash-linked receipts for every critical pipeline step.
 * Receipts are stored in Firebase and hashes are sent to PoA chain.
 *
 * Add to: functions/src/modules/receipts.ts
 */
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EXPECTED_CADENCES = exports.ReceiptEmitter = void 0;
exports.sha256 = sha256;
exports.hashFunctionVersion = hashFunctionVersion;
exports.withReceipt = withReceipt;
exports.emitHeartbeat = emitHeartbeat;
exports.verifyReceiptIntegrity = verifyReceiptIntegrity;
exports.verifyReceiptChain = verifyReceiptChain;
exports.checkCadenceViolations = checkCadenceViolations;
const crypto_1 = require("crypto");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
// ============================================================
// HASHING UTILITIES
// ============================================================
/**
 * Create SHA-256 hash of any data
 */
function sha256(data) {
    const str = typeof data === 'string' ? data : JSON.stringify(data);
    return (0, crypto_1.createHash)('sha256').update(str).digest('hex');
}
/**
 * Hash function code/version for drift detection
 */
function hashFunctionVersion(functionName, version = '1.0.0') {
    // In production, this would hash actual code or use git commit
    return sha256({ functionName, version, timestamp: Date.now() - (Date.now() % 86400000) });
}
/**
 * Generate unique receipt ID
 */
function generateReceiptId(type, runId) {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `${type}-${runId}-${timestamp}-${random}`;
}
// ============================================================
// RECEIPT EMITTER CLASS
// ============================================================
class ReceiptEmitter {
    constructor(config) {
        this.db = (0, utils_1.getDb)();
        this.receiptType = config.receiptType;
        this.component = config.component;
        this.functionName = config.functionName;
        this.runId = config.runId || new Date().toISOString();
        this.codeVersion = config.codeVersion || '1.0.0';
        this.startTime = Date.now();
        this.inputs = {};
    }
    /**
     * Record inputs for hashing
     */
    recordInputs(inputs) {
        this.inputs = inputs;
    }
    /**
     * Emit successful execution receipt
     */
    async emitSuccess(outputs, metrics = {}) {
        return this.emit(true, outputs, metrics);
    }
    /**
     * Emit failed execution receipt
     */
    async emitFailure(error, partialOutputs, metrics = {}) {
        const errorMessage = error instanceof Error ? error.message : error;
        return this.emit(false, partialOutputs || {}, metrics, errorMessage);
    }
    /**
     * Core emit function
     */
    async emit(success, outputs, metrics, errorMessage) {
        const endTime = Date.now();
        // Get previous receipt hash for chain linking
        const previousReceiptHash = await this.getPreviousReceiptHash();
        // Build receipt (without final hash)
        const receiptData = {
            receiptId: generateReceiptId(this.receiptType, this.runId),
            receiptType: this.receiptType,
            component: this.component,
            runId: this.runId,
            functionName: this.functionName,
            startTime: this.startTime,
            endTime,
            durationMs: endTime - this.startTime,
            success,
            errorMessage,
            codeHash: hashFunctionVersion(this.functionName, this.codeVersion),
            inputHash: sha256(this.inputs),
            outputHash: sha256(outputs),
            metrics,
            previousReceiptHash
        };
        // Calculate receipt hash (includes all fields)
        const receiptHash = sha256(receiptData);
        const receipt = Object.assign(Object.assign({}, receiptData), { receiptHash });
        // Store receipt
        await this.storeReceipt(receipt);
        // Log for debugging
        firebase_functions_1.logger.info(`[Receipt] ${this.receiptType} | ${success ? 'SUCCESS' : 'FAILED'} | ${receipt.durationMs}ms | ${receiptHash.substring(0, 16)}...`);
        return receipt;
    }
    /**
     * Get the previous receipt hash for this component
     */
    async getPreviousReceiptHash() {
        try {
            const snap = await this.db.ref(`receipts/${this.component}`)
                .orderByChild('endTime')
                .limitToLast(1)
                .once('value');
            const data = snap.val();
            if (data) {
                const lastReceipt = Object.values(data)[0];
                return lastReceipt.receiptHash;
            }
        }
        catch (error) {
            firebase_functions_1.logger.warn('[Receipt] Could not fetch previous receipt hash');
        }
        return undefined;
    }
    /**
     * Store receipt in Firebase
     */
    async storeReceipt(receipt) {
        const receiptPath = `receipts/${this.component}/${receipt.receiptId}`;
        const latestPath = `receipts/_latest/${this.component}`;
        const hashIndexPath = `receipts/_byHash/${receipt.receiptHash}`;
        await Promise.all([
            // Store full receipt
            this.db.ref(receiptPath).set(receipt),
            // Update latest pointer
            this.db.ref(latestPath).set({
                receiptId: receipt.receiptId,
                receiptHash: receipt.receiptHash,
                timestamp: receipt.endTime,
                success: receipt.success
            }),
            // Index by hash for verification
            this.db.ref(hashIndexPath).set({
                receiptId: receipt.receiptId,
                component: this.component,
                timestamp: receipt.endTime
            }),
            // Add to pending block queue
            this.db.ref(`receipts/_pendingBlock`).push({
                receiptHash: receipt.receiptHash,
                component: this.component,
                timestamp: receipt.endTime
            })
        ]);
    }
}
exports.ReceiptEmitter = ReceiptEmitter;
// ============================================================
// CONVENIENCE WRAPPERS
// ============================================================
/**
 * Wrap a function execution with automatic receipt emission
 */
async function withReceipt(config, fn) {
    const emitter = new ReceiptEmitter(config);
    emitter.recordInputs(config.inputs || {});
    try {
        const { outputs, metrics } = await fn();
        const receipt = await emitter.emitSuccess(outputs, metrics);
        return { result: outputs, receipt };
    }
    catch (error) {
        const receipt = await emitter.emitFailure(error);
        throw error; // Re-throw after recording
    }
}
// ============================================================
// HEARTBEAT RECEIPT
// ============================================================
/**
 * Emit a system heartbeat receipt
 * Call this from a scheduled function every 5-15 minutes
 */
async function emitHeartbeat() {
    var _a, _b, _c;
    const db = (0, utils_1.getDb)();
    // Gather system health metrics
    const [latestScraperSnap, latestAssessmentSnap, latestPolymarketSnap] = await Promise.all([
        db.ref('receipts/_latest/scrapers').once('value'),
        db.ref('receipts/_latest/deepAssessmentV2').once('value'),
        db.ref('receipts/_latest/polymarket').once('value')
    ]);
    const metrics = {
        scraperLastRun: ((_a = latestScraperSnap.val()) === null || _a === void 0 ? void 0 : _a.timestamp) || 0,
        assessmentLastRun: ((_b = latestAssessmentSnap.val()) === null || _b === void 0 ? void 0 : _b.timestamp) || 0,
        polymarketLastRun: ((_c = latestPolymarketSnap.val()) === null || _c === void 0 ? void 0 : _c.timestamp) || 0,
        memoryUsage: process.memoryUsage().heapUsed,
        uptime: process.uptime()
    };
    const emitter = new ReceiptEmitter({
        receiptType: 'SYSTEM_HEARTBEAT',
        component: 'system',
        functionName: 'heartbeat'
    });
    return emitter.emitSuccess({ status: 'alive' }, metrics);
}
// ============================================================
// VERIFICATION UTILITIES
// ============================================================
/**
 * Verify a receipt hash matches its contents
 */
function verifyReceiptIntegrity(receipt) {
    const { receiptHash } = receipt, receiptData = __rest(receipt, ["receiptHash"]);
    const calculatedHash = sha256(receiptData);
    return calculatedHash === receiptHash;
}
/**
 * Verify chain of receipts for a component
 */
async function verifyReceiptChain(component, limit = 100) {
    const db = (0, utils_1.getDb)();
    const issues = [];
    const snap = await db.ref(`receipts/${component}`)
        .orderByChild('endTime')
        .limitToLast(limit)
        .once('value');
    const receipts = snap.val()
        ? Object.values(snap.val())
        : [];
    // Sort by time
    receipts.sort((a, b) => a.endTime - b.endTime);
    let previousHash;
    for (const receipt of receipts) {
        // Check hash integrity
        if (!verifyReceiptIntegrity(receipt)) {
            issues.push(`Receipt ${receipt.receiptId} hash mismatch - possible tampering`);
            return { valid: false, checkedCount: receipts.indexOf(receipt), brokenAt: receipt.receiptId, issues };
        }
        // Check chain linking
        if (previousHash && receipt.previousReceiptHash !== previousHash) {
            issues.push(`Chain break at ${receipt.receiptId} - expected ${previousHash}, got ${receipt.previousReceiptHash}`);
            return { valid: false, checkedCount: receipts.indexOf(receipt), brokenAt: receipt.receiptId, issues };
        }
        previousHash = receipt.receiptHash;
    }
    return { valid: true, checkedCount: receipts.length, issues };
}
exports.EXPECTED_CADENCES = [
    { component: 'scrapers', receiptType: 'SCRAPER_RUN', expectedIntervalMs: 24 * 60 * 60 * 1000, graceMs: 2 * 60 * 60 * 1000 },
    { component: 'rss-feeds', receiptType: 'RSS_INGESTION', expectedIntervalMs: 60 * 60 * 1000, graceMs: 15 * 60 * 1000 },
    { component: 'telegram-api', receiptType: 'TELEGRAM_INGESTION', expectedIntervalMs: 60 * 60 * 1000, graceMs: 15 * 60 * 1000 },
    { component: 'polymarket', receiptType: 'POLYMARKET_REFRESH', expectedIntervalMs: 60 * 60 * 1000, graceMs: 15 * 60 * 1000 },
    { component: 'system', receiptType: 'SYSTEM_HEARTBEAT', expectedIntervalMs: 15 * 60 * 1000, graceMs: 5 * 60 * 1000 },
];
/**
 * Check if any components are overdue
 */
async function checkCadenceViolations() {
    const db = (0, utils_1.getDb)();
    const now = Date.now();
    const violations = [];
    const healthy = [];
    for (const expectation of exports.EXPECTED_CADENCES) {
        const snap = await db.ref(`receipts/_latest/${expectation.component}`).once('value');
        const latest = snap.val();
        const lastRun = (latest === null || latest === void 0 ? void 0 : latest.timestamp) || 0;
        const deadline = lastRun + expectation.expectedIntervalMs + expectation.graceMs;
        if (now > deadline) {
            violations.push({
                component: expectation.component,
                lastRun,
                overdueBy: now - deadline
            });
        }
        else {
            healthy.push(expectation.component);
        }
    }
    return { violations, healthy };
}
//# sourceMappingURL=receipts.js.map