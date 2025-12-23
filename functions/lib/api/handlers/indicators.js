"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listIndicators = void 0;
const https_1 = require("firebase-functions/v2/https");
const indicators_1 = require("../registries/indicators");
/**
 * GET /v1/indicators
 * Public registry of supported indicators
 */
exports.listIndicators = (0, https_1.onRequest)((req, res) => {
    var _a;
    res.json({
        apiVersion: "v1",
        requestId: (_a = req.headers["x-request-id"]) !== null && _a !== void 0 ? _a : null,
        data: indicators_1.INDICATORS
    });
});
//# sourceMappingURL=indicators.js.map