/**
 * SOURCE DIVERSITY MODULE EXPORTS
 *
 * Source Diversity is ADVISORY ONLY.
 * It counts independent channels; base rates govern belief.
 *
 * Multiple independent sources can all be wrong.
 * Independence ≠ correctness.
 *
 * This signal is STRUCTURAL, not SEMANTIC.
 * It does not analyze text content.
 */

export {
  computeSourceDiversity,
  getSourceDiversityAdvisory,
  computeSourceDiversityDetailed,
  computeDiversityFromEvidencePacket,
} from './computeSourceDiversity';

export {
  isSourceDiversityEnabled,
  DIVERSITY_WINDOW_SIZE,
  DIVERSITY_BAND_THRESHOLDS,
  MIN_BASELINE_FOR_DIVERSITY,
} from './config';

export type {
  SourceDiversityAdvisory,
  SourceDiversityInput,
  SourceDiversityOutput,
} from './types';
