import type { IngestionRun } from "../core/types";
/**
 * Ingest from list-based source (ISW, Critical Threats)
 * Includes circuit breaker protection
 */
export declare function ingestFromList(sourceDomain: string, limit?: number): Promise<IngestionRun>;
//# sourceMappingURL=ingestFromList.d.ts.map