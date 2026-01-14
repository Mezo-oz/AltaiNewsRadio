/**
 * NOVELTY MODULE EXPORTS
 *
 * Novelty is ADVISORY ONLY.
 * It guides attention; base rates govern belief.
 */

export {
  computeNoveltyBatch,
  computeNovelty,
  getNoveltyAdvisory,
} from './computeNovelty';

export {
  isNoveltyEnabled,
  NOVELTY_WINDOW_SIZE,
  NOVELTY_BAND_THRESHOLDS,
  MIN_BASELINE_FOR_NOVELTY,
} from './config';

export type {
  NoveltyAdvisory,
  NoveltyInput,
  NoveltyOutput,
  NoveltyBatchOutput,
} from './types';
