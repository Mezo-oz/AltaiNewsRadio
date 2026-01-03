#!/usr/bin/env npx ts-node
/**
 * OSINT SOURCE NORMALIZATION BACKFILL
 *
 * ONE-TIME DATA HYGIENE - Last 14 days only
 *
 * This script normalizes packet.source fields that currently resolve to "unknown"
 * by applying the canonical source resolver.
 *
 * CONSTRAINTS (NON-NEGOTIABLE):
 * - Only touches packets from last 14 days
 * - Only updates packets where source === "unknown"
 * - Does NOT change credibility scores
 * - Does NOT modify packet text or timestamps
 * - Does NOT touch resolved/terminal markets
 *
 * USAGE:
 *   # Dry run (see what would change)
 *   npx ts-node src/scripts/backfill-osint-sources.ts --dry-run
 *
 *   # Execute backfill
 *   npx ts-node src/scripts/backfill-osint-sources.ts
 *
 *   # Specific region only
 *   npx ts-node src/scripts/backfill-osint-sources.ts --region ukraine
 *
 *   # Custom window (7 days instead of 14)
 *   npx ts-node src/scripts/backfill-osint-sources.ts --days 7
 *
 * @version 1.0.0
 */
export {};
//# sourceMappingURL=backfill-osint-sources.d.ts.map