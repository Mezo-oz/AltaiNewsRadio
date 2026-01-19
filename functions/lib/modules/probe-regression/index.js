"use strict";
/**
 * PROBE REGRESSION MODULE
 *
 * Exports for programmatic use.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasConfidenceInflationPathology = exports.isConfidenceDriftAcceptable = exports.THRESHOLDS = exports.normalizeProbeOutput = exports.compareProbeOutput = void 0;
var comparator_1 = require("./comparator");
Object.defineProperty(exports, "compareProbeOutput", { enumerable: true, get: function () { return comparator_1.compareProbeOutput; } });
Object.defineProperty(exports, "normalizeProbeOutput", { enumerable: true, get: function () { return comparator_1.normalizeProbeOutput; } });
var thresholds_1 = require("./thresholds");
Object.defineProperty(exports, "THRESHOLDS", { enumerable: true, get: function () { return thresholds_1.THRESHOLDS; } });
Object.defineProperty(exports, "isConfidenceDriftAcceptable", { enumerable: true, get: function () { return thresholds_1.isConfidenceDriftAcceptable; } });
Object.defineProperty(exports, "hasConfidenceInflationPathology", { enumerable: true, get: function () { return thresholds_1.hasConfidenceInflationPathology; } });
//# sourceMappingURL=index.js.map