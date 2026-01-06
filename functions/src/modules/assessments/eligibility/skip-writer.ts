import { getDb } from "../../unified-ingestion/context";
import { logger } from "firebase-functions";
import { EligibilityCheckResult } from "./eligibility-checker";

export async function writeSkipRecord(
  marketId: string,
  country: string,
  eligibility: EligibilityCheckResult
): Promise<void> {
  const db = getDb();

  // ✅ RTDB-safe key
  const timestampMs = Date.now().toString();

  const record = {
    status: "skipped",
    marketId,
    country,
    skipReason: eligibility.eligibilityReason,
    eligibility,
    createdAt: new Date(Number(timestampMs)).toISOString(),
    retryable: true,
    retryAfter: eligibility.retryAfter ?? null
  };

  logger.info(
    `[AssessmentSkip] Writing skip for ${marketId}: ${eligibility.eligibilityReason}`
  );

  await db
    .ref(`assessment_skips/${marketId}/${timestampMs}`)
    .set(record);
}
