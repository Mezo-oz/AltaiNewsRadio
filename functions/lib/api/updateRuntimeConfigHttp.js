"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateRuntimeConfigHttp = void 0;
// functions/src/api/updateRuntimeConfigHttp.ts
const https_1 = require("firebase-functions/v2/https");
const database_1 = require("firebase-admin/database");
exports.updateRuntimeConfigHttp = (0, https_1.onRequest)(async (req, res) => {
    // 🔒 TEMP: restrict by secret or admin check if you want
    if (req.method !== "POST") {
        res.status(405).send("Method not allowed");
        return;
    }
    const updates = req.body;
    if (!updates || typeof updates !== "object") {
        res.status(400).send("Missing body");
        return;
    }
    const db = (0, database_1.getDatabase)();
    await db.ref("/config/runtime").update(updates);
    res.json({ ok: true, applied: updates });
});
//# sourceMappingURL=updateRuntimeConfigHttp.js.map