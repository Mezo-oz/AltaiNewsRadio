/**
 * ADVANCED ANALYTICS (STUB)
 *
 * Shadow scoring is the only analytics in V1.
 */

import { AnalyticsQuery, AnalyticsResult } from "./types";

export function runAnalytics(
  _query: AnalyticsQuery
): AnalyticsResult {
  return {
    available: false,
    reason: "Advanced analytics disabled in V1",
  };
}
