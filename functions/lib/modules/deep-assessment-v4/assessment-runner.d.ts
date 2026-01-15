/**
 * V4 ASSESSMENT RUNNER - Two-phase intelligence pipeline.
 * Phase 1: Analytical Core (probability). Phase 2: Senior Brief (narrative).
 * @version 4.5-osint
 *
 * V1.1 OSINT UPGRADE:
 *   - OSINT packets clustered into derived signals (tier-2-like)
 *   - ISW + OSINT reconciliation affects confidence
 *   - Devil's Advocate triggers on |Δ| ≥ 30pp from market
 */
import type { V4Assessment } from './types';
import type { AssessmentContext, FormattedIntelligence } from '../assessment-data';
export declare function runV4Assessment(marketId: string, marketQuestion: string, marketDeadline: string | null, region: string, polymarketProb: number, context: AssessmentContext, intelligence: FormattedIntelligence, apiKey: string, probeOutput?: import('../probe-mode/types').ProbeOutput): Promise<V4Assessment>;
//# sourceMappingURL=assessment-runner.d.ts.map