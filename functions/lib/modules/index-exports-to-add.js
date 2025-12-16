"use strict";
/**
 * Add these exports to the BOTTOM of your functions/src/index.ts
 *
 * Replace any existing scheduled-ingestion or full-text-ingestion exports
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.fullBackfillISW = exports.cleanupBadISW = exports.verifyISWQuality = exports.backfillMissingISW = exports.auditISW = exports.sourceHealth = exports.listSources = exports.testExtraction = exports.ingestArticle = exports.dailyFullTextIngestion = exports.triggerIngestion = exports.systemHealthCheck = exports.dailyISWIngestion = void 0;
// ============================================
// RE-EXPORT OTHER MODULES
// ============================================
// Scheduled ISW ingestion with alerting
var scheduled_ingestion_1 = require("./modules/scheduled-ingestion");
Object.defineProperty(exports, "dailyISWIngestion", { enumerable: true, get: function () { return scheduled_ingestion_1.dailyISWIngestion; } });
Object.defineProperty(exports, "systemHealthCheck", { enumerable: true, get: function () { return scheduled_ingestion_1.systemHealthCheck; } });
Object.defineProperty(exports, "triggerIngestion", { enumerable: true, get: function () { return scheduled_ingestion_1.triggerIngestion; } });
// Full-text article ingestion (Tier 1 sources: Reuters, AP, BBC, etc)
var full_text_ingestion_1 = require("./modules/full-text-ingestion");
Object.defineProperty(exports, "dailyFullTextIngestion", { enumerable: true, get: function () { return full_text_ingestion_1.dailyFullTextIngestion; } });
Object.defineProperty(exports, "ingestArticle", { enumerable: true, get: function () { return full_text_ingestion_1.ingestArticle; } });
Object.defineProperty(exports, "testExtraction", { enumerable: true, get: function () { return full_text_ingestion_1.testExtraction; } });
Object.defineProperty(exports, "listSources", { enumerable: true, get: function () { return full_text_ingestion_1.listSources; } });
Object.defineProperty(exports, "sourceHealth", { enumerable: true, get: function () { return full_text_ingestion_1.sourceHealth; } });
// ISW Audit & Verification
var isw_audit_1 = require("./modules/isw-audit");
Object.defineProperty(exports, "auditISW", { enumerable: true, get: function () { return isw_audit_1.auditISW; } });
Object.defineProperty(exports, "backfillMissingISW", { enumerable: true, get: function () { return isw_audit_1.backfillMissingISW; } });
Object.defineProperty(exports, "verifyISWQuality", { enumerable: true, get: function () { return isw_audit_1.verifyISWQuality; } });
Object.defineProperty(exports, "cleanupBadISW", { enumerable: true, get: function () { return isw_audit_1.cleanupBadISW; } });
Object.defineProperty(exports, "fullBackfillISW", { enumerable: true, get: function () { return isw_audit_1.fullBackfillISW; } });
//# sourceMappingURL=index-exports-to-add.js.map