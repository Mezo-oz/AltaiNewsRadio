"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.addMarketHttp = void 0;
const https_1 = require("firebase-functions/v2/https");
const database_1 = require("firebase-admin/database");
exports.addMarketHttp = (0, https_1.onRequest)(async (req, res) => {
    if (req.method !== "POST") {
        res.status(405).send("Method not allowed");
        return;
    }
    const market = req.body;
    if (!market || !market.marketId) {
        res.status(400).send("Missing marketId");
        return;
    }
    const db = (0, database_1.getDatabase)();
    await db.ref(`markets/${market.marketId}`).set(Object.assign(Object.assign({}, market), { createdAt: new Date().toISOString() }));
    res.json({ ok: true, marketId: market.marketId });
});
//# sourceMappingURL=addMarketHttp.js.map