"use strict";
/**
 * USEFULNESS BRIDGE
 * =================
 *
 * Structural metadata layer for normalized intel.
 *
 * Usage:
 *   import { attachUsefulness, UsefulnessMetadata } from './usefulness';
 *
 * Files:
 *   - usefulness.types.ts    → Schema definitions
 *   - usefulness.bridge.ts   → Pure functions
 *   - usefulness.integration.ts → Integration examples
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.selectUsefulIntel = exports.shouldAssessBasedOnUsefulness = exports.prepareIntelForAssessment = exports.normalizeBatchWithUsefulness = exports.normalizeWithUsefulness = exports.getUsefulnessStats = exports.hasUsefulIntel = exports.filterByUsefulness = exports.updateUsefulness = exports.markAsApplied = exports.ensureUsefulness = exports.attachUsefulnessBatch = exports.attachUsefulness = exports.meetsUsefulnessThreshold = exports.hasUsefulness = exports.USEFULNESS_TAGS = exports.USEFULNESS_THRESHOLDS = exports.USEFULNESS_DEFAULTS = void 0;
// Types
var usefulness_types_1 = require("./usefulness.types");
Object.defineProperty(exports, "USEFULNESS_DEFAULTS", { enumerable: true, get: function () { return usefulness_types_1.USEFULNESS_DEFAULTS; } });
Object.defineProperty(exports, "USEFULNESS_THRESHOLDS", { enumerable: true, get: function () { return usefulness_types_1.USEFULNESS_THRESHOLDS; } });
Object.defineProperty(exports, "USEFULNESS_TAGS", { enumerable: true, get: function () { return usefulness_types_1.USEFULNESS_TAGS; } });
Object.defineProperty(exports, "hasUsefulness", { enumerable: true, get: function () { return usefulness_types_1.hasUsefulness; } });
Object.defineProperty(exports, "meetsUsefulnessThreshold", { enumerable: true, get: function () { return usefulness_types_1.meetsUsefulnessThreshold; } });
// Bridge functions
var usefulness_bridge_1 = require("./usefulness.bridge");
Object.defineProperty(exports, "attachUsefulness", { enumerable: true, get: function () { return usefulness_bridge_1.attachUsefulness; } });
Object.defineProperty(exports, "attachUsefulnessBatch", { enumerable: true, get: function () { return usefulness_bridge_1.attachUsefulnessBatch; } });
Object.defineProperty(exports, "ensureUsefulness", { enumerable: true, get: function () { return usefulness_bridge_1.ensureUsefulness; } });
Object.defineProperty(exports, "markAsApplied", { enumerable: true, get: function () { return usefulness_bridge_1.markAsApplied; } });
Object.defineProperty(exports, "updateUsefulness", { enumerable: true, get: function () { return usefulness_bridge_1.updateUsefulness; } });
Object.defineProperty(exports, "filterByUsefulness", { enumerable: true, get: function () { return usefulness_bridge_1.filterByUsefulness; } });
Object.defineProperty(exports, "hasUsefulIntel", { enumerable: true, get: function () { return usefulness_bridge_1.hasUsefulIntel; } });
Object.defineProperty(exports, "getUsefulnessStats", { enumerable: true, get: function () { return usefulness_bridge_1.getUsefulnessStats; } });
// Integration helpers
var usefulness_integration_1 = require("./usefulness.integration");
Object.defineProperty(exports, "normalizeWithUsefulness", { enumerable: true, get: function () { return usefulness_integration_1.normalizeWithUsefulness; } });
Object.defineProperty(exports, "normalizeBatchWithUsefulness", { enumerable: true, get: function () { return usefulness_integration_1.normalizeBatchWithUsefulness; } });
Object.defineProperty(exports, "prepareIntelForAssessment", { enumerable: true, get: function () { return usefulness_integration_1.prepareIntelForAssessment; } });
Object.defineProperty(exports, "shouldAssessBasedOnUsefulness", { enumerable: true, get: function () { return usefulness_integration_1.shouldAssessBasedOnUsefulness; } });
Object.defineProperty(exports, "selectUsefulIntel", { enumerable: true, get: function () { return usefulness_integration_1.selectUsefulIntel; } });
//# sourceMappingURL=index.js.map