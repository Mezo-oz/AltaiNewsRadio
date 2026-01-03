/**
 * OSINT SOURCE HYGIENE BACKFILL SCRIPT
 *
 * Backfills source resolution on recent OSINT packets that currently
 * have missing or "unknown" source attribution.
 *
 * This is DATA HYGIENE ONLY - does NOT change model logic or credibility scores.
 *
 * Usage:
 *   npx ts-node src/scripts/hygiene-osint-sources.ts
 *
 * Or deploy as a one-time Cloud Function:
 *   firebase deploy --only functions:hygieneOsintSources
 *
 * @version 1.0
 */
declare function hygieneOsintSources(): Promise<void>;
export { hygieneOsintSources };
//# sourceMappingURL=hygiene-osint-sources.d.ts.map