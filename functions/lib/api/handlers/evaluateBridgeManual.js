"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.evaluateBridgeManual = void 0;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const evaluateBridge_1 = require("../../bridge/evaluateBridge");
// -----------------------------------------------------------------------------
// Secrets
// -----------------------------------------------------------------------------
const API_ADMIN_KEY = (0, params_1.defineSecret)("API_ADMIN_KEY");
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
/**
 * MANUAL / ADMIN-ONLY bridge evaluation trigger.
 *
 * IMPORTANT:
 * - Admin-only
 * - Does NOT enable learning
 * - Does NOT mutate model weights
 * - Runs evaluateBridge(region) for diagnostics / shadow evaluation
 */
exports.evaluateBridgeManual = (0, https_1.onRequest)({
    cors: true,
    secrets: [API_ADMIN_KEY],
}, async (req, res) => {
    try {
        requireAdmin(req);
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
    }
    catch (err) {
        firebase_functions_1.logger.error("evaluateBridgeManual error", err);
        res.status(401).json({
            error: err.message,
        });
    }
});
//# sourceMappingURL=evaluateBridgeManual.js.map