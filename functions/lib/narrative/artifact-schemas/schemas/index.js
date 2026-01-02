"use strict";
/**
 * ARTIFACT SCHEMAS - SCHEMA BARREL EXPORT
 *
 * Re-exports all domain-specific artifact schemas.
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
// Global macro / markets
__exportStar(require("./global-macro"), exports);
// Sanctions / trade
__exportStar(require("./sanctions-trade"), exports);
// Diplomacy
__exportStar(require("./diplomacy"), exports);
// Conflict / military
__exportStar(require("./conflict-military"), exports);
// Domestic stability
__exportStar(require("./domestic-stability"), exports);
// Humanitarian
__exportStar(require("./humanitarian"), exports);
// Comparative / precedent
__exportStar(require("./comparative"), exports);
// General context (fallback only)
__exportStar(require("./general-context"), exports);
//# sourceMappingURL=index.js.map