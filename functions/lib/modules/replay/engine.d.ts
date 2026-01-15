/**
 * REPLAY ENGINE
 *
 * Tier-1 observe-only backtesting engine.
 *
 * SAFETY GUARANTEES:
 * - NEVER writes to canonical assessment paths (/markets, /assessments)
 * - NEVER modifies base rates or parameters
 * - All outputs go to /replay_runs/{marketId}/{snapshotTime}
 * - Deterministic: same inputs always produce same outputs (when not using LLM)
 *
 * DESIGN NOTE:
 * The replay engine supports two modes:
 * 1. Evidence replay (default): Reconstructs evidence snapshot without LLM
 * 2. Full replay (optional): Re-runs assessment with LLM (non-deterministic)
 */
import { ReplayConfig, ReplayResult } from './types';
/**
 * Run a replay assessment for a market at a specific snapshot time.
 *
 * This function:
 * 1. Fetches market data as it existed at snapshotTime
 * 2. Uses frozen base rates and advisory flags
 * 3. Reconstructs the evidence snapshot
 * 4. (Optionally) re-runs assessment using production logic
 * 5. Stores results in /replay_runs/ (NEVER canonical paths)
 */
export declare function runReplay(config: ReplayConfig): Promise<ReplayResult>;
/**
 * Run multiple replays for a market at different snapshot times.
 * Useful for backtesting how assessments would have evolved over time.
 */
export declare function runReplayBatch(marketId: string, region: string, snapshotTimes: string[], frozenBaseRate?: number): Promise<ReplayResult[]>;
/**
 * List all replay runs for a market
 */
export declare function listReplays(marketId: string): Promise<ReplayResult[]>;
/**
 * Get a specific replay result
 */
export declare function getReplayResult(marketId: string, snapshotTime: string): Promise<ReplayResult | null>;
//# sourceMappingURL=engine.d.ts.map