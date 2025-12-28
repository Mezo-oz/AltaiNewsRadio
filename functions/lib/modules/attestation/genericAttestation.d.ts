/**
 * Write daily attestation for any ingestion category
 *
 * Called at the end of each scheduler run.
 * Attestation path: /system/attestations/{category}/{YYYY-MM-DD}
 */
export declare function writeIngestionAttestation(params: {
    category: string;
    runner: string;
    method: string;
    articlesIngested: number;
    sourcesAttempted: number;
    sourcesSucceeded: number;
    sectionsFailed?: string[];
    coverageRatio?: number;
}): Promise<void>;
//# sourceMappingURL=genericAttestation.d.ts.map