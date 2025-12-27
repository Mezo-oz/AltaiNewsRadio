/**
 * Promotion Engine Controller (V1.1)
 *
 * READ-ONLY.
 * This controller NEVER:
 * - enables learning
 * - writes flags
 * - mutates beliefs
 *
 * It only reports eligibility under defined rules.
 */

import { onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { defineSecret } from "firebase-functions/params";

import { getDb } from "../../utils";
import { requireApiKey } from "../../api/auth/requireApiKey";
import { PromotionEligibility } from "./types";

// Secret required because requireApiKey -> getApiKeysDb
const API_KEYS_FIRESTORE_DB_ID = defineSecret("API_KEYS_FIRESTORE_DB_ID");

const THRESHOLDS = {
  MIN_RESOLVED_GLOBAL: 100,
  MIN_SCORING_COVERAGE: 0.95,
  MIN_TEMPORAL_DAYS: 90,
};

export const getPromotionEligibility = onRequest(
  {
    cors: true,
    secrets: [API_KEYS_FIRESTORE_DB_ID],
  },
  async (req, res) => {
    try {
      // ------------------------------------------------------------
      // Auth (read-only governance endpoint)
      // ------------------------------------------------------------
      const { scopes } = await requireApiKey(req);

      if (!scopes.readiness) {
        res.status(403).json({ error: "Missing scope: readiness" });
        return;
      }

      const db = getDb();

      // ------------------------------------------------------------
      // Gather signals
      // ------------------------------------------------------------
      const [resolutionsSnap, shadowSnap, invariantSnap] =
        await Promise.all([
          db.ref("resolutions").once("value"),
          db.ref("shadow_scores").once("value"),
          db.ref("system/invariants").once("value"), // may not exist yet
        ]);

      const resolvedCount = resolutionsSnap.numChildren();
      const shadowScoredCount = shadowSnap.numChildren();

      const scoringCoverage =
        resolvedCount > 0
          ? shadowScoredCount / resolvedCount
          : 0;

      const invariantFailures =
        invariantSnap.exists()
          ? invariantSnap.val().failed ?? 0
          : 0;

      // ------------------------------------------------------------
      // Gates (hard requirements)
      // ------------------------------------------------------------
      const gates = {
        dataSufficiency:
          resolvedCount >= THRESHOLDS.MIN_RESOLVED_GLOBAL,

        scoringCoverage:
          scoringCoverage >= THRESHOLDS.MIN_SCORING_COVERAGE,

        calibrationStability: false, // intentionally stubbed

        temporalCoverage: false, // requires historical span calc (future)

        invariantIntegrity:
          invariantFailures === 0,
      };

      // ------------------------------------------------------------
      // Eligibility logic (conservative)
      // ------------------------------------------------------------
      let eligibleLevel: 0 | 1 | 2 | 3 = 0;
      const reasons: string[] = [];

      if (!gates.dataSufficiency) {
        reasons.push("Insufficient resolved markets");
      }
      if (!gates.scoringCoverage) {
        reasons.push("Shadow scoring coverage below threshold");
      }
      if (!gates.invariantIntegrity) {
        reasons.push("Invariant failures detected");
      }
      if (!gates.calibrationStability) {
        reasons.push("Calibration stability not evaluated");
      }
      if (!gates.temporalCoverage) {
        reasons.push("Temporal coverage insufficient");
      }

      if (
        gates.dataSufficiency &&
        gates.scoringCoverage &&
        gates.invariantIntegrity
      ) {
        eligibleLevel = 1; // Shadow learning only
      }

      const result: PromotionEligibility = {
        eligibleLevel,
        promotionEligible: eligibleLevel > 0,

        reasons,

        metrics: {
          resolvedCount,
          scoringCoverage: Number(scoringCoverage.toFixed(3)),
          invariantFailures,
        },

        gates,
      };

      logger.info("[PromotionEngine] Eligibility evaluated", result);

      res.json(result);
    } catch (err) {
      res.status(401).json({
        error: (err as Error).message,
      });
    }
  }
);
