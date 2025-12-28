import { EvidenceIdsV1, RunContextV1, TriggerType } from "./types";
import { SnapshottingStore } from "./rtdbStore";
export declare class SnapshotWriterV1 {
    private readonly store;
    constructor(store: SnapshottingStore);
    writeRunContext(ctx: RunContextV1): Promise<void>;
    writePrePost(params: {
        marketId: string;
        region: string;
        preProbability: number;
        postProbability: number;
        tStartApply: string;
        tEndApply: string;
        evidence: EvidenceIdsV1;
        runContextId: string;
        systemVersion: string;
        learningMode: "OFF";
        mlMode: "OFF";
        triggerType: TriggerType;
        reason: string;
    }): Promise<void>;
    writeResolution(params: {
        marketId: string;
        region: string;
        probabilityAtResolution: number;
        effectiveAt: string;
        evidence: EvidenceIdsV1;
        runContextId: string;
        systemVersion: string;
        learningMode: "OFF";
        mlMode: "OFF";
        reason: string;
    }): Promise<void>;
}
//# sourceMappingURL=writer.d.ts.map