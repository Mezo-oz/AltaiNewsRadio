"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getApiMeta = void 0;
const https_1 = require("firebase-functions/v2/https");
/**
 * GET /v1/meta
 * Public API metadata endpoint
 */
exports.getApiMeta = (0, https_1.onRequest)({ cors: true }, (req, res) => {
    if (req.method !== "GET") {
        res.status(405).json({
            apiVersion: "v1",
            error: {
                code: "INVALID_ARGUMENT",
                message: "Method not allowed"
            }
        });
        return;
    }
    res.json({
        apiVersion: "v1",
        status: "ok",
        service: "altai-api"
    });
});
//# sourceMappingURL=meta.js.map