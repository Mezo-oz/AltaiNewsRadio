"use strict";
/**
 * SOURCE DIVERSITY MODULE EXPORTS
 *
 * Source Diversity is ADVISORY ONLY.
 * It counts independent channels; base rates govern belief.
 *
 * Multiple independent sources can all be wrong.
 * Independence ≠ correctness.
 *
 * This signal is STRUCTURAL, not SEMANTIC.
 * It does not analyze text content.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MIN_BASELINE_FOR_DIVERSITY = exports.DIVERSITY_BAND_THRESHOLDS = exports.DIVERSITY_WINDOW_SIZE = exports.isSourceDiversityEnabled = exports.computeDiversityFromEvidencePacket = exports.computeSourceDiversityDetailed = exports.getSourceDiversityAdvisory = exports.computeSourceDiversity = void 0;
var computeSourceDiversity_1 = require("./computeSourceDiversity");
Object.defineProperty(exports, "computeSourceDiversity", { enumerable: true, get: function () { return computeSourceDiversity_1.computeSourceDiversity; } });
Object.defineProperty(exports, "getSourceDiversityAdvisory", { enumerable: true, get: function () { return computeSourceDiversity_1.getSourceDiversityAdvisory; } });
Object.defineProperty(exports, "computeSourceDiversityDetailed", { enumerable: true, get: function () { return computeSourceDiversity_1.computeSourceDiversityDetailed; } });
Object.defineProperty(exports, "computeDiversityFromEvidencePacket", { enumerable: true, get: function () { return computeSourceDiversity_1.computeDiversityFromEvidencePacket; } });
var config_1 = require("./config");
Object.defineProperty(exports, "isSourceDiversityEnabled", { enumerable: true, get: function () { return config_1.isSourceDiversityEnabled; } });
Object.defineProperty(exports, "DIVERSITY_WINDOW_SIZE", { enumerable: true, get: function () { return config_1.DIVERSITY_WINDOW_SIZE; } });
Object.defineProperty(exports, "DIVERSITY_BAND_THRESHOLDS", { enumerable: true, get: function () { return config_1.DIVERSITY_BAND_THRESHOLDS; } });
Object.defineProperty(exports, "MIN_BASELINE_FOR_DIVERSITY", { enumerable: true, get: function () { return config_1.MIN_BASELINE_FOR_DIVERSITY; } });
//# sourceMappingURL=index.js.map