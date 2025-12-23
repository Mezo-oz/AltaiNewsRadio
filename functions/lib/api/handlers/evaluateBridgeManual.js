"use strict";
// functions/src/api/handlers/evaluateBridgeManual.ts
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateBridgeManual = void 0;
const https_1 = require("firebase-functions/v2/https");
const evaluateBridge_1 = require("../../bridge/evaluateBridge");
/**
 * MANUAL / ADMIN-ONLY bridge evaluation trigger.
 *
 * IMPORTANT:
 * - This endpoint is for controlled evaluation only.
 * - It does NOT enable learning.
 * - It simply runs evaluateBridge(region) and persists status.
 *
 * SECURITY NOTE:
 * - No auth for now (internal use).
 * - Must NOT be linked from public UI.
 */
exports.evaluateBridgeManual = (0, https_1.onRequest)(async (req, res) => {
    try {
        const region = req.query.region;
        if (!region) {
            res.status(400).json({
                error: "Missing required query parameter: region",
            });
            return;
        }
        const evaluation = await (0, evaluateBridge_1.evaluateBridge)(region);
        res.status(200).json({
            message: "Bridge evaluated successfully",
            evaluation,
        });
        return;
    }
    catch (err) {
        console.error("evaluateBridgeManual error:", err);
        res.status(500).json({
            error: "Failed to evaluate bridge",
        });
        return;
    }
});
//# sourceMappingURL=evaluateBridgeManual.js.map