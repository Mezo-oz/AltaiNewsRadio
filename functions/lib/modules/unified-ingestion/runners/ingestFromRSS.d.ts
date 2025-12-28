import type { IngestionRun } from "../core/types";
/**
 * Ingest from RSS-based source (Reuters, AP, BBC, etc)
 * Includes circuit breaker protection
 */
export declare function ingestFromRSS(sourceDomain: string, limit?: number): Promise<IngestionRun>;
//# sourceMappingURL=ingestFromRSS.d.ts.map