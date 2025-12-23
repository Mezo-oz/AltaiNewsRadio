import { Assessment } from "../contract/types";

export function mapAssessment(
  internal: any,
  region: string,
  marketId: string
): Assessment {
  const yesProb =
    typeof internal?.probability?.yes === "number"
      ? internal.probability.yes
      : typeof internal?.probability === "number"
      ? internal.probability
      : null;

  const noProb =
    yesProb !== null ? Math.max(0, Math.min(1, 1 - yesProb)) : null;

  const nowIso = new Date().toISOString();

  return {
    id: `asmt_${region}_${marketId}`,

    marketId,
    regionId: region,

    revision:
      typeof internal?.revision === "number"
        ? internal.revision
        : typeof internal?.revisionNumber === "number"
        ? internal.revisionNumber
        : 1,

    probability: {
      yes: yesProb ?? 0,
      no: noProb ?? 0,
      model: internal?.modelName ?? "unknown",
      calibrationBand: internal?.calibrationBand,
    },

    marketReference:
      internal?.marketReference ||
      typeof internal?.impliedProbability === "number" ||
      typeof internal?.probabilityDelta === "number"
        ? {
            impliedYes:
              typeof internal?.marketReference?.impliedYes === "number"
                ? internal.marketReference.impliedYes
                : typeof internal?.impliedProbability === "number"
                ? internal.impliedProbability
                : 0,

            deltaYes:
              typeof internal?.marketReference?.deltaYes === "number"
                ? internal.marketReference.deltaYes
                : typeof internal?.probabilityDelta === "number"
                ? internal.probabilityDelta
                : 0,
          }
        : undefined,

    createdAt: internal?.generatedAt
      ? new Date(internal.generatedAt).toISOString()
      : nowIso,

    updatedAt: internal?.updatedAt
      ? new Date(internal.updatedAt).toISOString()
      : nowIso,

    schemaVersion: 1,
  };
}
