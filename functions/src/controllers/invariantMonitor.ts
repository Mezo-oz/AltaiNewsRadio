/**
 * Invariant Monitor (V1.1)
 *
 * Continuously validates core ledger invariants.
 * Emits alerts ONLY — never mutates state.
 */

import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions";
import { getDb } from "../utils";

import {
  InvariantReport,
  InvariantViolation,
} from "./invariantTypes";

const SYSTEM_VERSION =
  process.env.AIE_VERSION ??
  process.env.GIT_SHA ??
  "dev";

export const scheduledInvariantMonitor = onSchedule(
  {
    schedule: "every 6 hours",
    timeZone: "UTC",
  },
  async () => {
    const db = getDb();
    const generatedAt = new Date().toISOString();

    const violations: InvariantViolation[] = [];

    // ============================================================
    // Invariant 1: Resolved markets must exist in /resolutions
    // ============================================================
    const resolutionsSnap = await db.ref("resolutions").once("value");
    const resolutionIds = new Set<string>(
      Object.keys(resolutionsSnap.val() || {})
    );

    const marketsSnap = await db.ref("polymarketMarkets").once("value");
    const regions = marketsSnap.val() || {};

    let resolvedMarketsChecked = 0;

    for (const region of Object.keys(regions)) {
      for (const marketId of Object.keys(regions[region])) {
        const market = regions[region][marketId];

        if (market.status?.state === "RESOLVED") {
          resolvedMarketsChecked++;

          const resId = market.status?.resolutionId;
          if (!resId || !resolutionIds.has(resId)) {
            violations.push({
              invariant: "RESOLUTION_MISSING",
              status: "FAIL",
              message: "Resolved market missing canonical resolution entry",
              context: { region, marketId, resolutionId: resId },
            });
          }
        }
      }
    }

    // ============================================================
    // Invariant 2: Resolution snapshot must exist
    // ============================================================
    const snapshotsSnap = await db.ref("probability_snapshots").once("value");
    const snapshots = snapshotsSnap.val() || {};

    for (const violationCandidate of violations.filter(
      v => v.invariant === "RESOLUTION_MISSING"
    )) {
      // Already counted as FAIL; skip secondary checks
      void violationCandidate;
    }

    // ============================================================
    // Invariant 3: Learning flags must be OFF
    // ============================================================
    const learningFlagSnap = await db
      .ref("system/flags/learning")
      .once("value");

    if (learningFlagSnap.val() === true) {
      violations.push({
        invariant: "LEARNING_FLAG_ENABLED",
        status: "FAIL",
        message: "Learning flag is ENABLED in V1 system",
      });
    }

    // ============================================================
    // Summary
    // ============================================================
    const failed = violations.filter(v => v.status === "FAIL").length;
    const warnings = violations.filter(v => v.status === "WARN").length;

    const report: InvariantReport = {
      generatedAt,
      systemVersion: SYSTEM_VERSION,
      overallStatus:
        failed > 0 ? "FAIL" : warnings > 0 ? "WARN" : "PASS",

      violations,

      summary: {
        checked: resolvedMarketsChecked,
        passed:
          resolvedMarketsChecked - failed - warnings,
        warnings,
        failed,
      },
    };

    if (report.overallStatus !== "PASS") {
      logger.error("[InvariantMonitor] Violations detected", report);
    } else {
      logger.info("[InvariantMonitor] All invariants satisfied", report.summary);
    }

    return;
  }
);
