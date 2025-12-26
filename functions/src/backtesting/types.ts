/**
 * Backtesting Types (Scaffold Only)
 */

export interface BacktestConfig {
  startDate: string;
  endDate: string;
  region?: string;
}

export interface BacktestResult {
  executed: false;
  reason: string;
}
