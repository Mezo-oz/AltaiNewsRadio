"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireApiKey = requireApiKey;
const keyUtils_1 = require("../keys/keyUtils");
const getApiKeysDb_1 = require("../firestore/getApiKeysDb");
async function requireApiKey(req) {
    var _a;
    const apiKey = req.headers["x-api-key"] ||
        ((_a = req.headers["authorization"]) === null || _a === void 0 ? void 0 : _a.replace("Bearer ", ""));
    if (!apiKey)
        throw new Error("API key missing");
    const keyHash = (0, keyUtils_1.hashApiKey)(String(apiKey));
    const db = (0, getApiKeysDb_1.getApiKeysDb)();
    const snap = await db
        .collection("api_keys")
        .where("keyHash", "==", keyHash)
        .where("status", "==", "active")
        .limit(1)
        .get();
    if (snap.empty)
        throw new Error("Invalid API key");
    const doc = snap.docs[0];
    const data = doc.data();
    // fire-and-forget lastUsedAt update
    doc.ref.update({ lastUsedAt: new Date().toISOString() }).catch(() => { });
    return {
        keyId: doc.id,
        userId: data.userId,
        plan: data.plan,
        scopes: data.scopes || {},
    };
}
//# sourceMappingURL=requireApiKey.js.map