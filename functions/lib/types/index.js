"use strict";
/* ============================================================
 * TYPES BARREL
 * ============================================================
 *
 * - domain.ts    → internal system truth
 * - canonical.ts → public API contracts
 * - legacy.ts    → deprecated / migration only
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
// Internal domain types (default imports inside system)
__exportStar(require("./domain"), exports);
// Public API contracts (explicit import in API layer)
__exportStar(require("./canonical"), exports);
// Legacy / deprecated (DO NOT USE for new code)
__exportStar(require("./legacy"), exports);
//# sourceMappingURL=index.js.map