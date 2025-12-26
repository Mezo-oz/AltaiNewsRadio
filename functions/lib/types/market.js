"use strict";
/**
 * Canonical Market Schema (V1.1)
 *
 * Path: /polymarketMarkets/{region}/{marketId}
 *
 * INVARIANT: This object contains MARKET DATA, not AIE beliefs.
 * - Beliefs live in /probability_snapshots/
 * - Scores live in /shadow_scores/
 * - Resolutions live in /resolutions/
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isMarketOpen = isMarketOpen;
exports.isMarketResolved = isMarketResolved;
exports.isMarketVoid = isMarketVoid;
exports.getYesPrice = getYesPrice;
// ============================================================
// HELPER FUNCTIONS
// ============================================================
/**
 * Check if a market is open for trading/tracking
 */
function isMarketOpen(market) {
    return market.status.state === "OPEN";
}
/**
 * Check if a market is resolved (YES or NO)
 */
function isMarketResolved(market) {
    return market.status.state === "RESOLVED";
}
/**
 * Check if a market is voided
 */
function isMarketVoid(market) {
    return market.status.state === "VOID";
}
/**
 * Get the YES price from market outcomes
 */
function getYesPrice(market) {
    var _a, _b;
    const yesOutcome = (_a = market.outcomes) === null || _a === void 0 ? void 0 : _a.find(o => o.name === "Yes");
    return (_b = yesOutcome === null || yesOutcome === void 0 ? void 0 : yesOutcome.price) !== null && _b !== void 0 ? _b : 0.5;
}
//# sourceMappingURL=market.js.map