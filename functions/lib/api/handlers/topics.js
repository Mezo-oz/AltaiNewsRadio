"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listTopics = void 0;
const https_1 = require("firebase-functions/v2/https");
const topics_1 = require("../registries/topics");
/**
 * GET /v1/topics
 * Public registry of supported topics
 */
exports.listTopics = (0, https_1.onRequest)((req, res) => {
    var _a;
    res.json({
        apiVersion: "v1",
        requestId: (_a = req.headers["x-request-id"]) !== null && _a !== void 0 ? _a : null,
        data: topics_1.TOPICS
    });
});
//# sourceMappingURL=topics.js.map