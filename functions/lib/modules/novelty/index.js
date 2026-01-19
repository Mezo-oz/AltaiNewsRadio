"use strict";
/**
 * NOVELTY MODULE EXPORTS
 *
 * Novelty is ADVISORY ONLY.
 * It guides attention; base rates govern belief.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MIN_BASELINE_FOR_NOVELTY = exports.NOVELTY_BAND_THRESHOLDS = exports.NOVELTY_WINDOW_SIZE = exports.isNoveltyEnabled = exports.getNoveltyAdvisory = exports.computeNovelty = exports.computeNoveltyBatch = void 0;
var computeNovelty_1 = require("./computeNovelty");
Object.defineProperty(exports, "computeNoveltyBatch", { enumerable: true, get: function () { return computeNovelty_1.computeNoveltyBatch; } });
Object.defineProperty(exports, "computeNovelty", { enumerable: true, get: function () { return computeNovelty_1.computeNovelty; } });
Object.defineProperty(exports, "getNoveltyAdvisory", { enumerable: true, get: function () { return computeNovelty_1.getNoveltyAdvisory; } });
var config_1 = require("./config");
Object.defineProperty(exports, "isNoveltyEnabled", { enumerable: true, get: function () { return config_1.isNoveltyEnabled; } });
Object.defineProperty(exports, "NOVELTY_WINDOW_SIZE", { enumerable: true, get: function () { return config_1.NOVELTY_WINDOW_SIZE; } });
Object.defineProperty(exports, "NOVELTY_BAND_THRESHOLDS", { enumerable: true, get: function () { return config_1.NOVELTY_BAND_THRESHOLDS; } });
Object.defineProperty(exports, "MIN_BASELINE_FOR_NOVELTY", { enumerable: true, get: function () { return config_1.MIN_BASELINE_FOR_NOVELTY; } });
//# sourceMappingURL=index.js.map