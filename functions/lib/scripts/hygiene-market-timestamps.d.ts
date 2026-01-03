/**
 * MARKET TIMESTAMP HYGIENE SCRIPT
 *
 * Sets canonical endDate for long-horizon structural markets that are
 * currently missing resolution timestamps.
 *
 * This is DATA HYGIENE ONLY - does NOT change model logic.
 *
 * Usage:
 *   npx ts-node src/scripts/hygiene-market-timestamps.ts
 *
 * Or deploy as a one-time Cloud Function:
 *   firebase deploy --only functions:hygieneMarketTimestamps
 *
 * @version 1.0
 */
declare function hygieneMarketTimestamps(): Promise<void>;
export { hygieneMarketTimestamps };
//# sourceMappingURL=hygiene-market-timestamps.d.ts.map