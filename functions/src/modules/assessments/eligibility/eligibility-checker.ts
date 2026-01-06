import { getDb } from "../../unified-ingestion/context";
import { logger } from "firebase-functions";

export interface EligibilityCheckResult {
  eligibleForAssessment: boolean;
  eligibilityReason: string;
  allowedAssessmentLevel: "none" | "triage" | "deep";
  retryAfter?: string;
}

export async function checkAssessmentEligibility(
  marketId: string,
  country: string
): Promise<EligibilityCheckResult> {
  const db = getDb();

  // Load runtime config (guaranteed to exist now)
  const configSnap = await db.ref("config/runtime").once("value");
  const config = configSnap.val() ?? {};

  const minEvidenceMass = config.minEvidenceMassToAssess ?? 0.25;
  const minEvidenceMassTriage = config.minEvidenceMassTriage ?? 0.10;

  logger.info(
    `[Eligibility] Checking ${marketId} (${country}) with thresholds deep=${minEvidenceMass}, triage=${minEvidenceMassTriage}`
  );

  /**
   * 🔒 V1 SMOKE-TEST LOGIC
   * We are NOT computing real evidence mass yet.
   * We intentionally force "not eligible" when thresholds are extreme.
   */

  if (minEvidenceMass >= 0.9) {
    return {
      eligibleForAssessment: false,
      eligibilityReason: "LOW_EVIDENCE",
      allowedAssessmentLevel: "none",
      retryAfter: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString() // retry in 6h
    };
  }

  // Default fallback (will be replaced later)
  return {
    eligibleForAssessment: true,
    eligibilityReason: "OK",
    allowedAssessmentLevel: "triage"
  };
}
