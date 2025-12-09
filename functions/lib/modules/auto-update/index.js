"use strict";
/**
 * Auto-Update Module Index
 * Exports all auto-update functionality
 */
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
exports.checkDataIntegrity = exports.getUpdateHistory = exports.reviewPatchBatch = exports.getPendingPatches = exports.manualUpdateCheck = exports.autoUpdateWorldModel = exports.runIntegrityCheck = void 0;
// Schemas
__exportStar(require("./schemas"), exports);
// Patch utilities
__exportStar(require("./patch-utils"), exports);
// News fetching
__exportStar(require("./news-fetcher"), exports);
// Change detection
__exportStar(require("./change-detector"), exports);
// Integrity check
var integrity_check_1 = require("./integrity-check");
Object.defineProperty(exports, "runIntegrityCheck", { enumerable: true, get: function () { return integrity_check_1.runIntegrityCheck; } });
// Main orchestrator functions
var orchestrator_1 = require("./orchestrator");
Object.defineProperty(exports, "autoUpdateWorldModel", { enumerable: true, get: function () { return orchestrator_1.autoUpdateWorldModel; } });
Object.defineProperty(exports, "manualUpdateCheck", { enumerable: true, get: function () { return orchestrator_1.manualUpdateCheck; } });
Object.defineProperty(exports, "getPendingPatches", { enumerable: true, get: function () { return orchestrator_1.getPendingPatches; } });
Object.defineProperty(exports, "reviewPatchBatch", { enumerable: true, get: function () { return orchestrator_1.reviewPatchBatch; } });
Object.defineProperty(exports, "getUpdateHistory", { enumerable: true, get: function () { return orchestrator_1.getUpdateHistory; } });
Object.defineProperty(exports, "checkDataIntegrity", { enumerable: true, get: function () { return orchestrator_1.checkDataIntegrity; } });
//# sourceMappingURL=index.js.map