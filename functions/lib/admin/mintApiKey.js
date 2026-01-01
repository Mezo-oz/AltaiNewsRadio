"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.mintApiKey = void 0;
const https_1 = require("firebase-functions/v2/https");
const crypto_1 = __importDefault(require("crypto"));
const keyUtils_1 = require("../api/keys/keyUtils");
const getApiKeysDb_1 = require("../api/firestore/getApiKeysDb");
exports.mintApiKey = (0, https_1.onRequest)({
    secrets: ["API_KEYS_FIRESTORE_DB_ID"],
}, async (_req, res) => {
    const plaintextKey = "anr_assessments_final_" + crypto_1.default.randomUUID();
    const keyHash = (0, keyUtils_1.hashApiKey)(plaintextKey);
    const db = (0, getApiKeysDb_1.getApiKeysDb)();
    await db.collection("api_keys").add({
        keyHash,
        status: "active",
        plan: "internal",
        userId: "mezooz",
        scopes: {
            assessments: true,
        },
        createdAt: new Date().toISOString(),
    });
    // RETURN ONCE — SAVE IT
    res.json({
        apiKey: plaintextKey,
        note: "SAVE THIS NOW — IT CANNOT BE RECOVERED",
    });
});
//# sourceMappingURL=mintApiKey.js.map