import { RTDBSnapshottingStore } from "./rtdbStore";
import { SnapshotWriterV1 } from "./writer";

export const snapshotWriterV1 = new SnapshotWriterV1(
  new RTDBSnapshottingStore()
);
