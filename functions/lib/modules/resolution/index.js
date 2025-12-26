"use strict";
/**
 * Resolution Module (V1.1)
 *
 * Handles market resolution ingestion and polling.
 *
 * INVARIANTS:
 * - Resolutions are append-only
 * - Resolutions are idempotent
 * - Resolutions never mutate beliefs
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.outcomeToNumeric = exports.computeResolutionId = exports.resolveMarketManual = exports.pollResolutionsManual = exports.scheduledResolutionPoll = exports.ingestResolution = void 0;
// Core function
var ingestResolution_1 = require("./ingestResolution");
Object.defineProperty(exports, "ingestResolution", { enumerable: true, get: function () { return ingestResolution_1.ingestResolution; } });
// Scheduled + HTTP endpoints
var pollPolymarketResolutions_1 = require("./pollPolymarketResolutions");
Object.defineProperty(exports, "scheduledResolutionPoll", { enumerable: true, get: function () { return pollPolymarketResolutions_1.scheduledResolutionPoll; } });
Object.defineProperty(exports, "pollResolutionsManual", { enumerable: true, get: function () { return pollPolymarketResolutions_1.pollResolutionsManual; } });
Object.defineProperty(exports, "resolveMarketManual", { enumerable: true, get: function () { return pollPolymarketResolutions_1.resolveMarketManual; } });
var types_1 = require("./types");
Object.defineProperty(exports, "computeResolutionId", { enumerable: true, get: function () { return types_1.computeResolutionId; } });
Object.defineProperty(exports, "outcomeToNumeric", { enumerable: true, get: function () { return types_1.outcomeToNumeric; } });
//# sourceMappingURL=index.js.map