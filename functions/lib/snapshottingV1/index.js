"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.snapshotWriterV1 = void 0;
const rtdbStore_1 = require("./rtdbStore");
const writer_1 = require("./writer");
exports.snapshotWriterV1 = new writer_1.SnapshotWriterV1(new rtdbStore_1.RTDBSnapshottingStore());
//# sourceMappingURL=index.js.map