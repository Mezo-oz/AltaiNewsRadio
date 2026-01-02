"use strict";
/**
 * INFORMATION BLUEPRINTS V2 — Global Full Set Integration
 *
 * Maps each NarrativeEventClass to a set of retrieval tasks with:
 * - artifactType
 * - scope
 * - ttlDays
 * - required boolean
 * - whyItMatters (human-friendly)
 * - queryTemplateId
 * - params function based on market + region + actors
 * - tier preferences
 *
 * @version 2.0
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
// Types
__exportStar(require("./types"), exports);
// Context utilities
__exportStar(require("./context-utils"), exports);
// Blueprint definitions
__exportStar(require("./blueprints"), exports);
// Registry and accessor functions
__exportStar(require("./registry"), exports);
//# sourceMappingURL=index.js.map