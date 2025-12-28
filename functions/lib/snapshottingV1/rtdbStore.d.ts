export interface CreateResult {
    created: boolean;
}
export interface SnapshottingStore {
    createIfAbsent(path: string, value: unknown): Promise<CreateResult>;
}
export declare class RTDBSnapshottingStore implements SnapshottingStore {
    createIfAbsent(path: string, value: unknown): Promise<CreateResult>;
}
export declare const pathForRunContext: (runContextId: string) => string;
export declare const pathForSnapshot: (marketId: string, bucket: "pre_update" | "post_update" | "resolution", snapshotId: string) => string;
//# sourceMappingURL=rtdbStore.d.ts.map