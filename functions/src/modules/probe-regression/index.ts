/**
 * PROBE REGRESSION MODULE
 *
 * Exports for programmatic use.
 */

export {
  compareProbeOutput,
  normalizeProbeOutput,
  ExpectedBaseline,
  ComparisonResult,
  ComparisonDiff,
  NormalizedProbeOutput
} from './comparator';

export {
  THRESHOLDS,
  isConfidenceDriftAcceptable,
  hasConfidenceInflationPathology
} from './thresholds';
