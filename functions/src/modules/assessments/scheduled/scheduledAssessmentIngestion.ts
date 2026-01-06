import { onSchedule } from "firebase-functions/v2/scheduler";
import { runScheduledAssessment } from "./scheduledAssessmentCore";

/**
 * Daily assessment scheduler (07:00 UTC)
 * 
 * V1 Hardening: Uses markets/ collection with eligibility gating.
 * Ineligible markets write skip records to assessment_skips/{marketId}/{timestamp}
 */
export const scheduledAssessmentIngestion = onSchedule(
  {
    schedule: "0 7 * * *",
    timeZone: "UTC",
    memory: "1GiB",
    timeoutSeconds: 540
  },
  async (): Promise<void> => {
    await runScheduledAssessment();
  }
);
