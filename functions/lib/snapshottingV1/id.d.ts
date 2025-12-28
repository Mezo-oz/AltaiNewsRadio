import { EvidenceIdsV1, TriggerType } from "./types";
export declare function computeEvidenceDigest(e: EvidenceIdsV1): string;
export declare function computeUpdateId(params: {
    marketId: string;
    triggerType: TriggerType;
    evidenceDigest: string;
    systemVersion: string;
}): string;
export declare const preSnapshotId: (updateId: string) => string;
export declare const postSnapshotId: (updateId: string) => string;
export declare function resolutionSnapshotId(params: {
    marketId: string;
    evidenceDigest: string;
    systemVersion: string;
}): string;
//# sourceMappingURL=id.d.ts.map