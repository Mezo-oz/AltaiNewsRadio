"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.postSnapshotId = exports.preSnapshotId = void 0;
exports.computeEvidenceDigest = computeEvidenceDigest;
exports.computeUpdateId = computeUpdateId;
exports.resolutionSnapshotId = resolutionSnapshotId;
const crypto_1 = require("crypto");
function sha256Hex(input) {
    return (0, crypto_1.createHash)("sha256").update(input, "utf8").digest("hex");
}
function canon(ids) {
    return Array.from(new Set(ids !== null && ids !== void 0 ? ids : [])).sort();
}
function computeEvidenceDigest(e) {
    var _a, _b, _c;
    const payload = JSON.stringify({
        packetIds: canon((_a = e.packetIds) !== null && _a !== void 0 ? _a : []),
        indicatorIds: canon((_b = e.indicatorIds) !== null && _b !== void 0 ? _b : []),
        resolutionIds: canon((_c = e.resolutionIds) !== null && _c !== void 0 ? _c : []),
    });
    return sha256Hex(payload);
}
function computeUpdateId(params) {
    return sha256Hex(`${params.marketId}|${params.triggerType}|${params.evidenceDigest}|${params.systemVersion}`);
}
const preSnapshotId = (updateId) => `pre|${updateId}`;
exports.preSnapshotId = preSnapshotId;
const postSnapshotId = (updateId) => `post|${updateId}`;
exports.postSnapshotId = postSnapshotId;
function resolutionSnapshotId(params) {
    const rid = sha256Hex(`${params.marketId}|RESOLUTION|${params.evidenceDigest}|${params.systemVersion}`);
    return `res|${rid}`;
}
//# sourceMappingURL=id.js.map