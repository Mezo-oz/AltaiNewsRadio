"use strict";
// functions/src/api/handlers/bridgeStatus.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBridgeStatus = void 0;
const https_1 = require("firebase-functions/v2/https");
const database_1 = require("firebase-admin/database");
exports.getBridgeStatus = (0, https_1.onRequest)(async (req, res) => {
    try {
        const region = req.query.region;
        if (!region) {
            res.status(400).json({
                error: "Missing required query parameter: region",
            });
            return;
        }
        const ref = (0, database_1.getDatabase)().ref(`/bridge/status/${region}`);
        const snapshot = await ref.get();
        if (!snapshot.exists()) {
            res.status(404).json({
                region,
                status: "not_evaluated",
                message: "Bridge has not been evaluated for this region yet",
            });
            return;
        }
        res.status(200).json(snapshot.val());
        return;
    }
    catch (err) {
        console.error("getBridgeStatus error:", err);
        res.status(500).json({
            error: "Failed to fetch bridge status",
        });
        return;
    }
});
//# sourceMappingURL=bridgeStatus.js.map