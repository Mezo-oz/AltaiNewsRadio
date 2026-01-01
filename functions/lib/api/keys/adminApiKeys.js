"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.revokeApiKey = exports.createApiKey = void 0;
const https_1 = require("firebase-functions/v2/https");
const firebase_functions_1 = require("firebase-functions");
const params_1 = require("firebase-functions/params");
const getApiKeysDb_1 = require("../firestore/getApiKeysDb");
const keyUtils_1 = require("./keyUtils");
// -----------------------------------------------------------------------------
// Secrets
// -----------------------------------------------------------------------------
const API_ADMIN_KEY = (0, params_1.defineSecret)("API_ADMIN_KEY");
const API_KEYS_FIRESTORE_DB_ID = (0, params_1.defineSecret)("API_KEYS_FIRESTORE_DB_ID");
// -----------------------------------------------------------------------------
// CORS
// -----------------------------------------------------------------------------
function handleCors(res, method) {
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.set("Access-Control-Allow-Headers", "Content-Type, Authorization, x-admin-key");
    if (method === "OPTIONS") {
        res.status(204).send("");
        return true;
    }
    return false;
}
// -----------------------------------------------------------------------------
// Admin auth
// -----------------------------------------------------------------------------
function requireAdmin(req) {
    var _a;
    const providedKey = req.headers["x-admin-key"] ||
        ((_a = req.headers["authorization"]) === null || _a === void 0 ? void 0 : _a.replace("Bearer ", ""));
    const adminKey = API_ADMIN_KEY.value();
    if (!adminKey || String(providedKey) !== adminKey) {
        throw new Error("Unauthorized (admin key required)");
    }
}
// -----------------------------------------------------------------------------
// POST /createApiKey
// -----------------------------------------------------------------------------
exports.createApiKey = (0, https_1.onRequest)({
    cors: true,
    secrets: [API_ADMIN_KEY, API_KEYS_FIRESTORE_DB_ID],
}, async (req, res) => {
    if (handleCors(res, req.method))
        return;
    try {
        requireAdmin(req);
        const { userId, plan, label, scopes, rateLimit, env } = req.body || {};
        if (!userId) {
            res.status(400).json({ error: "userId required" });
            return;
        }
        const db = (0, getApiKeysDb_1.getApiKeysDb)();
        const { rawKey, keyHash } = (0, keyUtils_1.generateApiKey)(env === "test" ? "anr_test" : "anr_live");
        const now = new Date().toISOString();
        const doc = Object.assign({ keyHash, userId: String(userId), plan: plan || "pro", scopes: scopes || {
                readiness: true,
                regionReadiness: true,
                markets: true,
                resolutions: true,
                shadowScores: false,
            }, rateLimit: rateLimit || {
                requestsPerMinute: 60,
                requestsPerDay: 5000,
            }, status: "active", createdAt: now }, (label ? { label: String(label) } : {}));
        const ref = await db.collection("api_keys").add(doc);
        firebase_functions_1.logger.info("[API_KEYS] created", {
            keyId: ref.id,
            userId: doc.userId,
            plan: doc.plan,
        });
        // rawKey is returned ONCE
        res.json({ ok: true, keyId: ref.id, rawKey });
    }
    catch (err) {
        firebase_functions_1.logger.error("[createApiKey]", err);
        res.status(401).json({ error: err.message });
    }
});
// -----------------------------------------------------------------------------
// POST /revokeApiKey
// -----------------------------------------------------------------------------
exports.revokeApiKey = (0, https_1.onRequest)({
    cors: true,
    secrets: [API_ADMIN_KEY, API_KEYS_FIRESTORE_DB_ID],
}, async (req, res) => {
    if (handleCors(res, req.method))
        return;
    try {
        requireAdmin(req);
        const { keyId } = req.body || {};
        if (!keyId) {
            res.status(400).json({ error: "keyId required" });
            return;
        }
        const db = (0, getApiKeysDb_1.getApiKeysDb)();
        await db.collection("api_keys").doc(String(keyId)).update({
            status: "revoked",
            revokedAt: new Date().toISOString(),
        });
        firebase_functions_1.logger.info("[API_KEYS] revoked", { keyId });
        res.json({ ok: true, keyId });
    }
    catch (err) {
        firebase_functions_1.logger.error("[revokeApiKey]", err);
        res.status(401).json({ error: err.message });
    }
});
//# sourceMappingURL=adminApiKeys.js.map