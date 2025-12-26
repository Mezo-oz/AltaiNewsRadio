"use strict";
// unified-ingestion/index.ts
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __exportStar = (this && this.__exportStar) || function(m, exports) {
    for (var p in m) if (p !== "default" && !Object.prototype.hasOwnProperty.call(exports, p)) __createBinding(exports, m, p);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SOURCE_REGISTRY = exports.requestMtprotoIngestion = exports.ingestMtprotoSnapshots = exports.scheduledHealthCheck = exports.scheduledMtprotoIngestion = exports.scheduledTelegramIngestion = exports.scheduledAnalysisIngestion = exports.scheduledNewsIngestion = exports.scheduledWireIngestion = exports.sourceHealthStatus = exports.systemHealth = exports.ingestionStatus = exports.testExtract = exports.ingest = exports.ingestFromTelegram = exports.ingestFromList = exports.ingestFromRSS = exports.recordQuarantine = exports.recordSourceFailure = exports.recordSourceSuccess = exports.isSourcePaused = exports.getSourceHealth = exports.storeArticle = exports.checkContentCleanliness = exports.extractTelegramChannel = exports.fetchWithRetry = exports.extractArticle = void 0;
// Core
__exportStar(require("./core/types"), exports);
__exportStar(require("./core/constants"), exports);
// Shared
__exportStar(require("./shared/logging"), exports);
// Extraction (for tests and direct use)
var extractArticle_1 = require("./extraction/extractArticle");
Object.defineProperty(exports, "extractArticle", { enumerable: true, get: function () { return extractArticle_1.extractArticle; } });
Object.defineProperty(exports, "fetchWithRetry", { enumerable: true, get: function () { return extractArticle_1.fetchWithRetry; } });
var extractTelegram_1 = require("./extraction/extractTelegram");
Object.defineProperty(exports, "extractTelegramChannel", { enumerable: true, get: function () { return extractTelegram_1.extractTelegramChannel; } });
var contentCleanliness_1 = require("./extraction/contentCleanliness");
Object.defineProperty(exports, "checkContentCleanliness", { enumerable: true, get: function () { return contentCleanliness_1.checkContentCleanliness; } });
// Storage
var storeArticle_1 = require("./storage/storeArticle");
Object.defineProperty(exports, "storeArticle", { enumerable: true, get: function () { return storeArticle_1.storeArticle; } });
// Circuit Breaker
var sourceHealth_1 = require("./circuitBreaker/sourceHealth");
Object.defineProperty(exports, "getSourceHealth", { enumerable: true, get: function () { return sourceHealth_1.getSourceHealth; } });
Object.defineProperty(exports, "isSourcePaused", { enumerable: true, get: function () { return sourceHealth_1.isSourcePaused; } });
Object.defineProperty(exports, "recordSourceSuccess", { enumerable: true, get: function () { return sourceHealth_1.recordSourceSuccess; } });
Object.defineProperty(exports, "recordSourceFailure", { enumerable: true, get: function () { return sourceHealth_1.recordSourceFailure; } });
Object.defineProperty(exports, "recordQuarantine", { enumerable: true, get: function () { return sourceHealth_1.recordQuarantine; } });
// Runners
var ingestFromRSS_1 = require("./runners/ingestFromRSS");
Object.defineProperty(exports, "ingestFromRSS", { enumerable: true, get: function () { return ingestFromRSS_1.ingestFromRSS; } });
var ingestFromList_1 = require("./runners/ingestFromList");
Object.defineProperty(exports, "ingestFromList", { enumerable: true, get: function () { return ingestFromList_1.ingestFromList; } });
var ingestFromTelegram_1 = require("./runners/ingestFromTelegram");
Object.defineProperty(exports, "ingestFromTelegram", { enumerable: true, get: function () { return ingestFromTelegram_1.ingestFromTelegram; } });
// HTTP
var ingest_1 = require("./http/ingest");
Object.defineProperty(exports, "ingest", { enumerable: true, get: function () { return ingest_1.ingest; } });
var testExtract_1 = require("./http/testExtract");
Object.defineProperty(exports, "testExtract", { enumerable: true, get: function () { return testExtract_1.testExtract; } });
var ingestionStatus_1 = require("./http/ingestionStatus");
Object.defineProperty(exports, "ingestionStatus", { enumerable: true, get: function () { return ingestionStatus_1.ingestionStatus; } });
var systemHealth_1 = require("./http/systemHealth");
Object.defineProperty(exports, "systemHealth", { enumerable: true, get: function () { return systemHealth_1.systemHealth; } });
var sourceHealthStatus_1 = require("./http/sourceHealthStatus");
Object.defineProperty(exports, "sourceHealthStatus", { enumerable: true, get: function () { return sourceHealthStatus_1.sourceHealthStatus; } });
// Schedulers
var scheduledWireIngestion_1 = require("./schedulers/scheduledWireIngestion");
Object.defineProperty(exports, "scheduledWireIngestion", { enumerable: true, get: function () { return scheduledWireIngestion_1.scheduledWireIngestion; } });
var scheduledNewsIngestion_1 = require("./schedulers/scheduledNewsIngestion");
Object.defineProperty(exports, "scheduledNewsIngestion", { enumerable: true, get: function () { return scheduledNewsIngestion_1.scheduledNewsIngestion; } });
var scheduledAnalysisIngestion_1 = require("./schedulers/scheduledAnalysisIngestion");
Object.defineProperty(exports, "scheduledAnalysisIngestion", { enumerable: true, get: function () { return scheduledAnalysisIngestion_1.scheduledAnalysisIngestion; } });
var scheduledTelegramIngestion_1 = require("./schedulers/scheduledTelegramIngestion");
Object.defineProperty(exports, "scheduledTelegramIngestion", { enumerable: true, get: function () { return scheduledTelegramIngestion_1.scheduledTelegramIngestion; } });
var scheduledMtprotoIngestion_1 = require("./schedulers/scheduledMtprotoIngestion");
Object.defineProperty(exports, "scheduledMtprotoIngestion", { enumerable: true, get: function () { return scheduledMtprotoIngestion_1.scheduledMtprotoIngestion; } });
var scheduledHealthCheck_1 = require("./schedulers/scheduledHealthCheck");
Object.defineProperty(exports, "scheduledHealthCheck", { enumerable: true, get: function () { return scheduledHealthCheck_1.scheduledHealthCheck; } });
// MTProto
var ingestMtprotoSnapshots_1 = require("./mtproto/ingestMtprotoSnapshots");
Object.defineProperty(exports, "ingestMtprotoSnapshots", { enumerable: true, get: function () { return ingestMtprotoSnapshots_1.ingestMtprotoSnapshots; } });
var requestMtprotoIngestion_1 = require("./mtproto/requestMtprotoIngestion");
Object.defineProperty(exports, "requestMtprotoIngestion", { enumerable: true, get: function () { return requestMtprotoIngestion_1.requestMtprotoIngestion; } });
// Sources
var sourceRegistry_1 = require("./sources/sourceRegistry");
Object.defineProperty(exports, "SOURCE_REGISTRY", { enumerable: true, get: function () { return sourceRegistry_1.SOURCE_REGISTRY; } });
//# sourceMappingURL=index.js.map