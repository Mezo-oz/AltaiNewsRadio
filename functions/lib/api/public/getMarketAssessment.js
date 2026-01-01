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
exports.getMarketAssessment = void 0;
const https_1 = require("firebase-functions/v2/https");
const requireApiKey_1 = require("../auth/requireApiKey");
const getApiKeysDb_1 = require("../firestore/getApiKeysDb");
const admin = __importStar(require("firebase-admin"));
exports.getMarketAssessment = (0, https_1.onRequest)({ secrets: [getApiKeysDb_1.API_KEYS_FIRESTORE_DB_ID] }, async (req, res) => {
    try {
        await (0, requireApiKey_1.requireApiKey)(req);
        const marketId = req.query.marketId;
        const region = req.query.region;
        if (!marketId || !region) {
            res.status(400).json({ error: "marketId and region are required" });
            return;
        }
        const snap = await admin
            .database()
            .ref(`polymarketMarkets/${region}/${marketId}`)
            .once("value");
        if (!snap.exists()) {
            res.status(404).json({ error: "Assessment not found" });
            return;
        }
        const assessment = snap.val();
        res.json({
            marketId,
            region,
            probability: assessment.probability,
            confidence: assessment.confidence,
            generatedAt: assessment.generatedAt,
        });
    }
    catch (err) {
        console.error("getMarketAssessment error:", err);
        res.status(401).json({ error: "Unauthorized" });
    }
});
//# sourceMappingURL=getMarketAssessment.js.map