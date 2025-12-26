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
exports.updateMarketProbability = updateMarketProbability;
const admin = __importStar(require("firebase-admin"));
const snapshottingV1_1 = require("../../snapshottingV1");
const flag_1 = require("../../snapshottingV1/flag");
// Ensure admin initialized
if (!admin.apps.length) {
    admin.initializeApp();
}
const db = admin.database();
/**
 * V1 Probability Engine
 *
 * This is the ONLY place where market probability is mutated.
 *
 * V1 RULES:
 * - No learning
 * - No inference
 * - No recomputation
 * - Probability remains unchanged
 *
 * Purpose:
 * - Establish a canonical mutation boundary
 * - Enable deterministic pre/post snapshotting
 */
async function updateMarketProbability(params) {
    const { region, marketId, evidencePacketIds, indicatorIds = [], runContextId, systemVersion, } = params;
    const marketRef = db.ref(`polymarketMarkets/${region}/${marketId}`);
    // ------------------------------------------------------------
    // 1. Read current probability (canonical belief state)
    // ------------------------------------------------------------
    const snap = await marketRef.child("probability").once("value");
    // Default to 50 if uninitialized
    const previousProbability = typeof snap.val() === "number" ? snap.val() : 50;
    const tStartApply = new Date().toISOString();
    // ------------------------------------------------------------
    // 2. Apply evidence (V1: NO CHANGE)
    // ------------------------------------------------------------
    // 🔒 V1 invariant: probability does not change
    const newProbability = previousProbability;
    const tEndApply = new Date().toISOString();
    // ------------------------------------------------------------
    // 3. Persist probability (idempotent)
    // ------------------------------------------------------------
    await marketRef.child("probability").set(newProbability);
    // ------------------------------------------------------------
    // 4. Snapshot PRE / POST (append-only)
    // ------------------------------------------------------------
    if (flag_1.ENABLE_PROBABILITY_SNAPSHOT_V1) {
        await snapshottingV1_1.snapshotWriterV1.writePrePost({
            marketId,
            region,
            preProbability: previousProbability,
            postProbability: newProbability,
            tStartApply,
            tEndApply,
            evidence: {
                packetIds: evidencePacketIds,
                indicatorIds,
            },
            runContextId,
            systemVersion,
            learningMode: "OFF",
            mlMode: "OFF",
            triggerType: "EVIDENCE_APPLIED",
            reason: "probability_engine_v1",
        });
    }
    return {
        previousProbability,
        newProbability,
    };
}
//# sourceMappingURL=updateMarketProbability.js.map