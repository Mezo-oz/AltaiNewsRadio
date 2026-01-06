import { logger } from "firebase-functions";
import { getDb } from "../../unified-ingestion/context";
import { checkAssessmentEligibility } from "../../assessment-hardening/eligibility-checker";
import { writeSkipRecord } from "../eligibility/skip-writer";

export async function runScheduledAssessment(): Promise<void> {
  logger.info("[Scheduled:Assessment] Starting assessment loop");

  const db = getDb();

  // 🔹 LOAD MARKETS (adjust path ONLY if your schema differs)
  const snap = await db.ref("markets").once("value");
  const marketsObj = snap.val() ?? {};

  const markets = Object.entries(marketsObj).map(
    ([marketId, data]: any) => ({
      marketId,
      country: data.country,
      ...data
    })
  );

  logger.info(`[Scheduled:Assessment] Loaded ${markets.length} markets`);

  if (markets.length === 0) {
    logger.warn("[Scheduled:Assessment] No markets found — exiting");
    return;
  }

  for (const market of markets) {
    logger.info(
      `[Scheduled:Assessment] Evaluating market ${market.marketId}`
    );

    const eligibility = await checkAssessmentEligibility(
      market.marketId,
      market.country
    );

    if (!eligibility.eligibleForAssessment) {
      logger.info(
        `[Scheduled:Assessment] Skipping ${market.marketId}: ${eligibility.eligibilityReason}`
      );

      await writeSkipRecord(
        market.marketId,
        market.country,
        eligibility
      );

      continue;
    }

    // 🔒 V1: assessment execution gated / disabled
    logger.info(
      `[Scheduled:Assessment] ${market.marketId} eligible (${eligibility.allowedAssessmentLevel})`
    );
  }

  logger.info("[Scheduled:Assessment] Assessment loop complete");
}
