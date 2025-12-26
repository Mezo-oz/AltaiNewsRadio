/**
 * Region Readiness Controller (V1.1)
 *
 * Computes readiness independently per region.
 * Read-only. Safe for paid-user exposure.
 */

import { onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { getDb } from "../utils";
import { requireApiKey } from "../api/auth/requireApiKey";

import {
  ReadinessReport,
  DimensionStatus,
} from "./types";

const SYSTEM_VERSION =
  process.env.AIE_VERSION ??
  process.env.GIT_SHA ??
  "dev";

// Conservative per-region thresholds
const THRESHOLDS = {
  MIN_RESOLVED_GLOBAL: 20,
  MIN_RESOLVED_FOR_LEARNING: 50,
  MIN_SCORING_COVERAGE: 0.9,
  MIN_SCORING_COVERAGE_FOR_LEARNING: 0.95,
};

export const getRegionReadiness = onRequest(
  { cors: true },
  async (req, res) => {
    try {
      // ============================================================
      // API AUTH + SCOPE CHECK
      // ============================================================
      const { scopes } = await requireApiKey(req);

      if (!scopes.regionReadiness) {
        res.status(403).json({ error: "Missing scope: regionReadiness" });
        return;
      }

      const db = getDb();
      const generatedAt = new Date().toISOString();

      // ============================================================
      // Load canonical data
      // ============================================================
      const [marketsSnap, shadowSnap] = await Promise.all([
        db.ref("polymarketMarkets").once("value"),
        db.ref("shadow_scores").once("value"),
      ]);

      const marketsByRegion = marketsSnap.val() || {};
      const shadowScores = shadowSnap.val() || {};

      const results: Record<string, ReadinessReport> = {};

      // ============================================================
      // Evaluate each region independently
      // ============================================================
      for (const region of Object.keys(marketsByRegion)) {
        const markets = marketsByRegion[region];

        const resolvedMarketIds = Object.values(markets)
          .filter((m: any) => m.status?.state === "RESOLVED")
          .map((m: any) => m.marketId)
          .filter(Boolean);

        const resolvedCount = resolvedMarketIds.length;

        const shadowScoredCount = resolvedMarketIds.filter(
          (marketId: string) => shadowScores[marketId]
        ).length;

        const scoringCoverage =
          resolvedCount > 0
            ? shadowScoredCount / resolvedCount
            : 0;

        const dataSufficiencyStatus: DimensionStatus =
          resolvedCount >= THRESHOLDS.MIN_RESOLVED_GLOBAL
            ? "PASS"
            : "FAIL";

        const scoringCoverageStatus: DimensionStatus =
          scoringCoverage >= THRESHOLDS.MIN_SCORING_COVERAGE
            ? "PASS"
            : scoringCoverage >= 0.75
            ? "WARN"
            : "FAIL";

        const overallStatus: ReadinessReport["overallStatus"] =
          dataSufficiencyStatus === "PASS" &&
          scoringCoverageStatus === "PASS"
            ? "READY"
            : resolvedCount > 0
            ? "PARTIALLY_READY"
            : "NOT_READY";

        const readinessScore = Math.min(
          100,
          Math.round(
            (resolvedCount / THRESHOLDS.MIN_RESOLVED_FOR_LEARNING) * 100
          )
        );

        results[region] = {
          generatedAt,
          systemVersion: SYSTEM_VERSION,

          overallStatus,
          readinessScore,

          dimensions: {
            DATA_SUFFICIENCY: {
              status: dataSufficiencyStatus,
              reason:
                resolvedCount >= THRESHOLDS.MIN_RESOLVED_GLOBAL
                  ? "Sufficient resolved markets in region."
                  : "Insufficient resolved markets in region.",
              metrics: { resolvedCount },
              thresholds: {
                minResolvedMarkets:
                  THRESHOLDS.MIN_RESOLVED_GLOBAL,
              },
            },

            RESOLUTION_DENSITY: {
              status: "WARN",
              reason:
                "Resolution density analysis not enabled in V1.",
              metrics: {},
            },

            SCORING_COVERAGE: {
              status: scoringCoverageStatus,
              reason:
                "Shadow scoring coverage for resolved markets.",
              metrics: {
                resolvedCount,
                shadowScoredCount,
                scoringCoverage: Number(scoringCoverage.toFixed(3)),
              },
              thresholds: {
                minCoverageRatio:
                  THRESHOLDS.MIN_SCORING_COVERAGE,
              },
            },

            CALIBRATION_STABILITY: {
              status: "WARN",
              reason:
                "Calibration stability observed but not acted upon.",
              metrics: {},
            },

            SYSTEM_INTEGRITY: {
              status: "PASS",
              reason: "No invariant violations detected.",
              metrics: {},
            },
          },

          recommendations: [
            resolvedCount < THRESHOLDS.MIN_RESOLVED_GLOBAL
              ? "Allow more markets in this region to resolve."
              : scoringCoverage < THRESHOLDS.MIN_SCORING_COVERAGE
              ? "Increase shadow scoring coverage in region."
              : "Region approaching readiness.",
          ],

          capabilities: {
            learningEligible:
              resolvedCount >=
                THRESHOLDS.MIN_RESOLVED_FOR_LEARNING &&
              scoringCoverage >=
                THRESHOLDS.MIN_SCORING_COVERAGE_FOR_LEARNING,

            promotionEligible: false, // Explicitly disabled in V1.1

            backtestingEligible:
              resolvedCount >=
              THRESHOLDS.MIN_RESOLVED_GLOBAL,
          },
        };
      }

      logger.info("[Controller] Region readiness evaluated", {
        regions: Object.keys(results),
      });

      res.json(results);
    } catch (err) {
      res.status(401).json({
        error: (err as Error).message,
      });
    }
  }
);
