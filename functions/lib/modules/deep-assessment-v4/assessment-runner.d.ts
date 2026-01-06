/**
 * V4 ASSESSMENT RUNNER - Two-phase intelligence pipeline.
 * Phase 1: Analytical Core (probability). Phase 2: Senior Brief (narrative).
 * @version 4.4
 */
import type { V4Assessment } from './types';
import type { AssessmentContext, FormattedIntelligence } from '../assessment-data';
export declare function runV4Assessment(marketId: string, marketQuestion: string, marketDeadline: string | null, region: string, polymarketProb: number, context: AssessmentContext, intelligence: FormattedIntelligence, apiKey: string): Promise<V4Assessment>;
//# sourceMappingURL=assessment-runner.d.ts.map