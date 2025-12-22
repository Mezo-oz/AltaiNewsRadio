import { Assessment } from "../contract/types";

/**
 * Map internal deepAssessment object to external API v1 Assessment shape.
 * This function MUST remain backward compatible once v1 is frozen.
 */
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
      no: noProb ?? 0
    },

    marketReference: {
      impliedYes:
        typeof internal?.marketReference?.impliedYes === "number"
          ? internal.marketReference.impliedYes
          : typeof internal?.impliedProbability === "number"
          ? internal.impliedProbability
          : null,

      deltaYes:
        typeof internal?.marketReference?.deltaYes === "number"
          ? internal.marketReference.deltaYes
          : typeof internal?.probabilityDelta === "number"
          ? internal.probabilityDelta
          : null
    },

    bluf:
      typeof internal?.bluf === "string"
        ? internal.bluf
        : typeof internal?.summary === "string"
        ? internal.summary
        : "",

    rationale:
      Array.isArray(internal?.rationale)
        ? internal.rationale.join("\n")
        : typeof internal?.rationale === "string"
        ? internal.rationale
        : "",

    indicators:
      Array.isArray(internal?.indicators)
        ? internal.indicators.map((ind: any) => ({
            id: String(ind.id ?? ind.indicatorId ?? "unknown"),
            direction: ind.direction ?? "neutral",
            weight: typeof ind.weight === "number" ? ind.weight : 0
          }))
        : [],

    provenance: {
      model: internal?.modelName ?? "deep-assessment-v3",
      generatedAt: internal?.generatedAt
        ? new Date(internal.generatedAt).toISOString()
        : new Date().toISOString()
    },

    createdAt: internal?.generatedAt
      ? new Date(internal.generatedAt).toISOString()
      : new Date().toISOString(),

    schemaVersion: "1.0.0"
  };
}
