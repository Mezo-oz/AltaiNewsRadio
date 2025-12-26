import admin from "firebase-admin";

export interface CreateResult {
  created: boolean; // false if already existed
}

export interface SnapshottingStore {
  createIfAbsent(path: string, value: unknown): Promise<CreateResult>;
}

export class RTDBSnapshottingStore implements SnapshottingStore {
  async createIfAbsent(path: string, value: unknown): Promise<CreateResult> {
    const ref = admin.database().ref(path);

    const result = await ref.transaction(
      (current) => {
        // Create only if missing
        if (current === null) return value;

        // Abort (no overwrite)
        return; // undefined => abort transaction
      },
      undefined,
      false
    );

    return { created: result.committed === true };
  }
}

export const pathForRunContext = (runContextId: string) =>
  `/run_contexts/${runContextId}`;

export const pathForSnapshot = (marketId: string, bucket: "pre_update" | "post_update" | "resolution", snapshotId: string) =>
  `/probability_snapshots/${marketId}/${bucket}/${snapshotId}`;
