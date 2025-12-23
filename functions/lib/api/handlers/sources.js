"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listSources = void 0;
const https_1 = require("firebase-functions/v2/https");
const sources_1 = require("../registries/sources");
/**
 * GET /v1/sources
 * Public registry of supported sources (metadata only)
 */
exports.listSources = (0, https_1.onRequest)((req, res) => {
    var _a;
    res.json({
        apiVersion: "v1",
        requestId: (_a = req.headers["x-request-id"]) !== null && _a !== void 0 ? _a : null,
        data: sources_1.SOURCES
    });
});
//# sourceMappingURL=sources.js.map