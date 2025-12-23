"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAssessment = void 0;
const https_1 = require("firebase-functions/v2/https");
const database_1 = require("firebase-admin/database");
const assessmentMappers_1 = require("../mappers/assessmentMappers");
/**
 * GET /v1/assessments/{id}
 * Returns the latest revision of an assessment stream.
 *
 * Assessment IDs represent streams, not revisions.
 */
exports.getAssessment = (0, https_1.onRequest)(async (req, res) => {
    var _a, _b, _c, _d;
    const assessmentId = req.params[0] || req.path.split("/").pop();
    if (!assessmentId) {
        res.status(400).json({
            apiVersion: "v1",
            requestId: (_a = req.headers["x-request-id"]) !== null && _a !== void 0 ? _a : null,
            error: {
                code: "INVALID_ARGUMENT",
                message: "assessmentId is required"
            }
        });
        return;
    }
    // Expected format: asmt_<region>_<marketId>
    const parts = assessmentId.replace("asmt_", "").split("_");
    if (parts.length < 2) {
        res.status(400).json({
            apiVersion: "v1",
            requestId: (_b = req.headers["x-request-id"]) !== null && _b !== void 0 ? _b : null,
            error: {
                code: "INVALID_ARGUMENT",
                message: "Invalid assessmentId format"
            }
        });
        return;
    }
    const region = parts.shift();
    const marketId = parts.join("_");
    const snap = await (0, database_1.getDatabase)()
        .ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`)
        .once("value");
    if (!snap.exists()) {
        res.status(404).json({
            apiVersion: "v1",
            requestId: (_c = req.headers["x-request-id"]) !== null && _c !== void 0 ? _c : null,
            error: {
                code: "NOT_FOUND",
                message: "Assessment not found"
            }
        });
        return;
    }
    const assessment = (0, assessmentMappers_1.mapAssessment)(snap.val(), region, marketId);
    res.json({
        apiVersion: "v1",
        requestId: (_d = req.headers["x-request-id"]) !== null && _d !== void 0 ? _d : null,
        data: assessment
    });
});
//# sourceMappingURL=assessments.js.map