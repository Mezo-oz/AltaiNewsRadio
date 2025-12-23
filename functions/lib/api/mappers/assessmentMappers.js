"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mapAssessment = mapAssessment;
function mapAssessment(internal, region, marketId) {
    var _a, _b, _c, _d;
    const yesProb = typeof ((_a = internal === null || internal === void 0 ? void 0 : internal.probability) === null || _a === void 0 ? void 0 : _a.yes) === "number"
        ? internal.probability.yes
        : typeof (internal === null || internal === void 0 ? void 0 : internal.probability) === "number"
            ? internal.probability
            : null;
    const noProb = yesProb !== null ? Math.max(0, Math.min(1, 1 - yesProb)) : null;
    const nowIso = new Date().toISOString();
    return {
        id: `asmt_${region}_${marketId}`,
        marketId,
        regionId: region,
        revision: typeof (internal === null || internal === void 0 ? void 0 : internal.revision) === "number"
            ? internal.revision
            : typeof (internal === null || internal === void 0 ? void 0 : internal.revisionNumber) === "number"
                ? internal.revisionNumber
                : 1,
        probability: {
            yes: yesProb !== null && yesProb !== void 0 ? yesProb : 0,
            no: noProb !== null && noProb !== void 0 ? noProb : 0,
            model: (_b = internal === null || internal === void 0 ? void 0 : internal.modelName) !== null && _b !== void 0 ? _b : "unknown",
            calibrationBand: internal === null || internal === void 0 ? void 0 : internal.calibrationBand,
        },
        marketReference: (internal === null || internal === void 0 ? void 0 : internal.marketReference) ||
            typeof (internal === null || internal === void 0 ? void 0 : internal.impliedProbability) === "number" ||
            typeof (internal === null || internal === void 0 ? void 0 : internal.probabilityDelta) === "number"
            ? {
                impliedYes: typeof ((_c = internal === null || internal === void 0 ? void 0 : internal.marketReference) === null || _c === void 0 ? void 0 : _c.impliedYes) === "number"
                    ? internal.marketReference.impliedYes
                    : typeof (internal === null || internal === void 0 ? void 0 : internal.impliedProbability) === "number"
                        ? internal.impliedProbability
                        : 0,
                deltaYes: typeof ((_d = internal === null || internal === void 0 ? void 0 : internal.marketReference) === null || _d === void 0 ? void 0 : _d.deltaYes) === "number"
                    ? internal.marketReference.deltaYes
                    : typeof (internal === null || internal === void 0 ? void 0 : internal.probabilityDelta) === "number"
                        ? internal.probabilityDelta
                        : 0,
            }
            : undefined,
        createdAt: (internal === null || internal === void 0 ? void 0 : internal.generatedAt)
            ? new Date(internal.generatedAt).toISOString()
            : nowIso,
        updatedAt: (internal === null || internal === void 0 ? void 0 : internal.updatedAt)
            ? new Date(internal.updatedAt).toISOString()
            : nowIso,
        schemaVersion: 1,
    };
}
//# sourceMappingURL=assessmentMappers.js.map