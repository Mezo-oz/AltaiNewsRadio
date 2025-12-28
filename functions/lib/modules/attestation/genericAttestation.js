"use strict";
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
exports.writeIngestionAttestation = writeIngestionAttestation;
const crypto = __importStar(require("crypto"));
const context_1 = require("../unified-ingestion/context");
function sha256(input) {
    return crypto.createHash('sha256').update(input).digest('hex');
}
/**
 * Write daily attestation for any ingestion category
 *
 * Called at the end of each scheduler run.
 * Attestation path: /system/attestations/{category}/{YYYY-MM-DD}
 */
async function writeIngestionAttestation(params) {
    const db = (0, context_1.getDb)();
    const today = new Date().toISOString().split('T')[0];
    const now = Date.now();
    const { category, runner, method, articlesIngested, sourcesAttempted, sourcesSucceeded, coverageRatio } = params;
    // ─────────────────────────────────────────────
    // BUILD ATTESTATION
    // ─────────────────────────────────────────────
    const attestationInput = Object.assign({ date: today, runner,
        method,
        articlesIngested,
        sourcesAttempted,
        sourcesSucceeded }, (coverageRatio !== undefined && { coverageRatio }));
    const hash = sha256(JSON.stringify(attestationInput));
    // ─────────────────────────────────────────────
    // CORRECT STATUS LOGIC
    // ─────────────────────────────────────────────
    let status;
    if (articlesIngested > 0) {
        status = 'success';
    }
    else if (sourcesSucceeded > 0) {
        status = 'low_coverage';
    }
    else {
        status = 'failed';
    }
    // Override for analysis sources with coverage tracking
    if (coverageRatio !== undefined && coverageRatio < 0.5 && status === 'success') {
        status = 'low_coverage';
    }
    // ─────────────────────────────────────────────
    // WRITE ATTESTATION
    // ─────────────────────────────────────────────
    await db
        .ref(`system/attestations/${category}/${today}`)
        .set(Object.assign(Object.assign({}, attestationInput), { hash: `sha256:${hash}`, status, generatedAt: now }));
    context_1.logger.info(`[Attestation:${category}] Written`, {
        date: today,
        status,
        articlesIngested,
        sourcesSucceeded,
        hash: hash.slice(0, 12)
    });
}
//# sourceMappingURL=genericAttestation.js.map