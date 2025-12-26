/**
 * BACKTEST REPLAY ENGINE (STUB)
 *
 * No replay logic in V1 / V1.1.
 */

import { BacktestConfig, BacktestResult } from "./types";

export function runBacktest(
  _config: BacktestConfig
): BacktestResult {
  return {
    executed: false,
    reason: "Backtesting disabled in V1",
  };
}
