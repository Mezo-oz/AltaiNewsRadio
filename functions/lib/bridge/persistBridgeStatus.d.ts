import { BridgeEvaluation } from "./bridge.types";
/**
 * Persist bridge evaluation status for a region.
 *
 * Rules:
 * - Overwrites previous status
 * - No side effects beyond writing status
 * - Must never mutate intelligence or learning paths
 */
export declare function persistBridgeStatus(evaluation: BridgeEvaluation): Promise<void>;
//# sourceMappingURL=persistBridgeStatus.d.ts.map