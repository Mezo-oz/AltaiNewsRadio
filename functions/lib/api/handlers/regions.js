"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listRegions = void 0;
const https_1 = require("firebase-functions/v2/https");
const regions_1 = require("../registries/regions");
/**
 * GET /v1/regions
 * Public registry of supported regions
 */
exports.listRegions = (0, https_1.onRequest)((req, res) => {
    var _a;
    res.json({
        apiVersion: "v1",
        requestId: (_a = req.headers["x-request-id"]) !== null && _a !== void 0 ? _a : null,
        data: regions_1.REGIONS
    });
});
//# sourceMappingURL=regions.js.map