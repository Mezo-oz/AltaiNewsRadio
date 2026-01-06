"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateRuntimeConfig = void 0;
const https_1 = require("firebase-functions/v2/https");
const database_1 = require("firebase-admin/database");
const firebase_functions_1 = require("firebase-functions");
exports.updateRuntimeConfig = (0, https_1.onCall)(async (req) => {
    var _a, _b, _c, _d, _e;
    const auth = req.auth;
    if (!((_a = auth === null || auth === void 0 ? void 0 : auth.token) === null || _a === void 0 ? void 0 : _a.admin) && !((_b = auth === null || auth === void 0 ? void 0 : auth.token) === null || _b === void 0 ? void 0 : _b.system)) {
        throw new Error("Unauthorized");
    }
    // ✅ FIX: support both callable clients AND functions:shell
    const updates = (_e = (_c = req.data) !== null && _c !== void 0 ? _c : (_d = req.rawRequest) === null || _d === void 0 ? void 0 : _d.body) !== null && _e !== void 0 ? _e : null;
    if (!updates || typeof updates !== "object") {
        firebase_functions_1.logger.warn("Request body is missing data", updates);
        throw new Error("Invalid request");
    }
    const db = (0, database_1.getDatabase)();
    await db.ref("/config/runtime").update(updates);
    return { ok: true, applied: updates };
});
//# sourceMappingURL=updateRuntimeConfig.js.map