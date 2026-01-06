/**
 * REPRODUCIBILITY BUNDLE BUILDER
 *
 * Creates complete reproducibility bundles for assessments.
 * Given these inputs, the output can be explained.
 *
 * @version 1.0.0
 */
import { ReproducibilityBundle } from './types-sources';
/**
 * Compute context fingerprint hash.
 *
 * Formula: sha256(sorted(packetIds + articleIds + worldModelHash + promptVersion))
 *
 * Use to detect "same context, different output" cases.
 */
export declare function computeContextHash(packetIds: string[], articleIds: string[], worldModelHash: string, promptVersion: string): string;
/**
 * Compute hash of world model for version tracking.
 */
export declare function computeWorldModelHash(country: string): Promise<string>;
/**
 * Build a complete reproducibility bundle.
 */
export declare function buildReproducibilityBundle(params: {
    country: string;
    osintPacketIds: string[];
    articleIds?: string[];
    proposalIds?: string[];
    model: string;
    promptVersion: string;
    temperature: number;
    maxTokens?: number;
    startTime: Date;
    endTime?: Date;
    additionalParams?: Record<string, any>;
}): Promise<ReproducibilityBundle>;
/**
 * Validate a reproducibility bundle is complete.
 */
export declare function validateBundle(bundle: ReproducibilityBundle): {
    valid: boolean;
    missing: string[];
};
/**
 * Format bundle for logging.
 */
export declare function formatBundleForLog(bundle: ReproducibilityBundle): string;
//# sourceMappingURL=reproducibility.d.ts.map