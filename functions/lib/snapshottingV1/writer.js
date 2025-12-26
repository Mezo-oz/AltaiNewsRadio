"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SnapshotWriterV1 = void 0;
const id_1 = require("./id");
const rtdbStore_1 = require("./rtdbStore");
class SnapshotWriterV1 {
    constructor(store) {
        this.store = store;
    }
    async writeRunContext(ctx) {
        await this.store.createIfAbsent((0, rtdbStore_1.pathForRunContext)(ctx.runContextId), ctx);
    }
    async writePrePost(params) {
        const evidenceDigest = (0, id_1.computeEvidenceDigest)(params.evidence);
        const updateId = (0, id_1.computeUpdateId)({
            marketId: params.marketId,
            triggerType: params.triggerType,
            evidenceDigest,
            systemVersion: params.systemVersion,
        });
        const preId = (0, id_1.preSnapshotId)(updateId);
        const postId = (0, id_1.postSnapshotId)(updateId);
        const capturedAt = params.tEndApply;
        const pre = {
            schemaVersion: 1,
            snapshotId: preId,
            snapshotType: "PRE_UPDATE",
            marketId: params.marketId,
            region: params.region,
            probability: params.preProbability,
            probabilityStr: params.preProbability.toString(),
            capturedAt,
            effectiveAt: params.tStartApply,
            systemVersion: params.systemVersion,
            learningMode: params.learningMode,
            mlMode: params.mlMode,
            runContextId: params.runContextId,
            triggerType: params.triggerType,
            reason: params.reason,
            evidence: params.evidence,
            evidenceDigest,
            updateId,
            sequence: 0,
            pairedSnapshotId: postId,
        };
        const post = {
            schemaVersion: 1,
            snapshotId: postId,
            snapshotType: "POST_UPDATE",
            marketId: params.marketId,
            region: params.region,
            probability: params.postProbability,
            probabilityStr: params.postProbability.toString(),
            capturedAt,
            effectiveAt: params.tEndApply,
            systemVersion: params.systemVersion,
            learningMode: params.learningMode,
            mlMode: params.mlMode,
            runContextId: params.runContextId,
            triggerType: params.triggerType,
            reason: params.reason,
            evidence: params.evidence,
            evidenceDigest,
            updateId,
            sequence: 1,
            delta: params.postProbability - params.preProbability,
            pairedSnapshotId: preId,
        };
        // Idempotent + retry safe
        await this.store.createIfAbsent((0, rtdbStore_1.pathForSnapshot)(params.marketId, "pre_update", preId), pre);
        await this.store.createIfAbsent((0, rtdbStore_1.pathForSnapshot)(params.marketId, "post_update", postId), post);
    }
    async writeResolution(params) {
        // Defensive invariant
        if (params.learningMode !== "OFF" || params.mlMode !== "OFF") {
            throw new Error("SnapshotWriterV1 only supports OFF modes");
        }
        const evidenceDigest = (0, id_1.computeEvidenceDigest)(params.evidence);
        const resId = (0, id_1.resolutionSnapshotId)({
            marketId: params.marketId,
            evidenceDigest,
            systemVersion: params.systemVersion,
        });
        const snap = {
            schemaVersion: 1,
            snapshotId: resId,
            snapshotType: "RESOLUTION",
            marketId: params.marketId,
            region: params.region,
            probability: params.probabilityAtResolution,
            probabilityStr: params.probabilityAtResolution.toString(),
            capturedAt: new Date().toISOString(),
            effectiveAt: params.effectiveAt,
            systemVersion: params.systemVersion,
            learningMode: params.learningMode,
            mlMode: params.mlMode,
            runContextId: params.runContextId,
            triggerType: "RESOLUTION_INGESTED",
            reason: params.reason,
            evidence: params.evidence,
            evidenceDigest,
            sequence: 2, // ✅ FIX: consistent ordering with PRE (0) / POST (1)
        };
        await this.store.createIfAbsent((0, rtdbStore_1.pathForSnapshot)(params.marketId, "resolution", resId), snap);
    }
}
exports.SnapshotWriterV1 = SnapshotWriterV1;
//# sourceMappingURL=writer.js.map