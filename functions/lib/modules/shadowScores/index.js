"use strict";
/**
 * Shadow Scores Module (V1.1)
 *
 * Read-only performance metrics computed from resolved markets.
 *
 * INVARIANTS:
 * - Shadow scores never feed back into beliefs
 * - Shadow scores never trigger learning
 * - Shadow scores are append-only
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.ALL_CALIBRATION_BUCKETS = exports.getBucketMidpoint = exports.getBucketForProbability = exports.getShadowScoringStatus = exports.runShadowScoringManual = exports.scheduledShadowScoring = exports.computeCalibration = exports.getAllSnapshots = exports.selectFinalSnapshot = exports.scoreAllUnscored = exports.scoreSingleMarket = exports.computeConfidence = exports.computeDirectionalCorrectness = exports.computeBrierScore = void 0;
// Core functions
var computeBrier_1 = require("./computeBrier");
Object.defineProperty(exports, "computeBrierScore", { enumerable: true, get: function () { return computeBrier_1.computeBrierScore; } });
Object.defineProperty(exports, "computeDirectionalCorrectness", { enumerable: true, get: function () { return computeBrier_1.computeDirectionalCorrectness; } });
Object.defineProperty(exports, "computeConfidence", { enumerable: true, get: function () { return computeBrier_1.computeConfidence; } });
Object.defineProperty(exports, "scoreSingleMarket", { enumerable: true, get: function () { return computeBrier_1.scoreSingleMarket; } });
Object.defineProperty(exports, "scoreAllUnscored", { enumerable: true, get: function () { return computeBrier_1.scoreAllUnscored; } });
var selectFinalSnapshot_1 = require("./selectFinalSnapshot");
Object.defineProperty(exports, "selectFinalSnapshot", { enumerable: true, get: function () { return selectFinalSnapshot_1.selectFinalSnapshot; } });
Object.defineProperty(exports, "getAllSnapshots", { enumerable: true, get: function () { return selectFinalSnapshot_1.getAllSnapshots; } });
var computeCalibration_1 = require("./computeCalibration");
Object.defineProperty(exports, "computeCalibration", { enumerable: true, get: function () { return computeCalibration_1.computeCalibration; } });
// Scheduled + HTTP endpoints
var scheduledShadowScoring_1 = require("./scheduledShadowScoring");
Object.defineProperty(exports, "scheduledShadowScoring", { enumerable: true, get: function () { return scheduledShadowScoring_1.scheduledShadowScoring; } });
Object.defineProperty(exports, "runShadowScoringManual", { enumerable: true, get: function () { return scheduledShadowScoring_1.runShadowScoringManual; } });
Object.defineProperty(exports, "getShadowScoringStatus", { enumerable: true, get: function () { return scheduledShadowScoring_1.getShadowScoringStatus; } });
var types_1 = require("./types");
Object.defineProperty(exports, "getBucketForProbability", { enumerable: true, get: function () { return types_1.getBucketForProbability; } });
Object.defineProperty(exports, "getBucketMidpoint", { enumerable: true, get: function () { return types_1.getBucketMidpoint; } });
Object.defineProperty(exports, "ALL_CALIBRATION_BUCKETS", { enumerable: true, get: function () { return types_1.ALL_CALIBRATION_BUCKETS; } });
//# sourceMappingURL=index.js.map