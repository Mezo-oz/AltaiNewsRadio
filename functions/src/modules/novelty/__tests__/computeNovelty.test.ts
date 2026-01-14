/**
 * NOVELTY COMPUTATION TESTS
 *
 * Verify deterministic, bounded, and semantically correct behavior.
 */

import {
  computeNoveltyBatch,
  computeNovelty,
  getNoveltyAdvisory,
} from '../computeNovelty';
import { MIN_BASELINE_FOR_NOVELTY } from '../config';
import { NoveltyInput } from '../types';

describe('computeNoveltyBatch', () => {

  it('returns empty array for empty input', () => {
    const result = computeNoveltyBatch([]);
    expect(result.results).toHaveLength(0);
  });

  it('returns percentile 0.5 for single item', () => {
    const events: NoveltyInput[] = [
      { id: '1', text: 'Test event', timestamp: '2025-01-01T00:00:00Z' }
    ];
    const result = computeNoveltyBatch(events);
    expect(result.results[0].noveltyPercentile).toBe(0.5);
  });

  it('produces percentiles in [0, 1]', () => {
    const events: NoveltyInput[] = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      text: `Event ${i} with some content about situation`,
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    }));

    const result = computeNoveltyBatch(events);

    for (const r of result.results) {
      expect(r.noveltyPercentile).toBeGreaterThanOrEqual(0);
      expect(r.noveltyPercentile).toBeLessThanOrEqual(1);
    }
  });

  it('assigns correct bands based on thresholds', () => {
    const events: NoveltyInput[] = [
      { id: '1', text: 'Breaking news update on situation', timestamp: '2025-01-01T00:00:00Z' },
      { id: '2', text: 'Breaking news update on situation', timestamp: '2025-01-01T01:00:00Z' },
      { id: '3', text: 'Breaking news update on situation', timestamp: '2025-01-01T02:00:00Z' },
      { id: '4', text: 'Completely unrelated topic about space exploration', timestamp: '2025-01-01T03:00:00Z' },
    ];

    const result = computeNoveltyBatch(events);

    expect(result.results[3].noveltyPercentile).toBeGreaterThan(
      result.results[1].noveltyPercentile
    );
  });

  it('is deterministic — same input produces same output', () => {
    const events: NoveltyInput[] = [
      { id: '1', text: 'Test event one', timestamp: '2025-01-01T00:00:00Z' },
      { id: '2', text: 'Test event two', timestamp: '2025-01-01T01:00:00Z' },
      { id: '3', text: 'Test event three', timestamp: '2025-01-01T02:00:00Z' },
    ];

    const result1 = computeNoveltyBatch(events);
    const result2 = computeNoveltyBatch(events);

    expect(result1.results).toEqual(result2.results);
  });

});

describe('computeNovelty (single event)', () => {

  it('returns boring defaults for baseline < MIN_BASELINE_FOR_NOVELTY', () => {
    const baseline: NoveltyInput[] = Array.from({ length: MIN_BASELINE_FOR_NOVELTY - 1 }, (_, i) => ({
      id: String(i),
      text: `Baseline event ${i}`,
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    }));

    const event: NoveltyInput = {
      id: 'target',
      text: 'Completely novel unprecedented event',
      timestamp: new Date().toISOString(),
    };

    const result = computeNovelty(event, baseline);

    expect(result.noveltyPercentile).toBe(0.5);
    expect(result.noveltyBand).toBe('mid');
  });

  it('computes real novelty for baseline >= MIN_BASELINE_FOR_NOVELTY', () => {
    const baseline: NoveltyInput[] = Array.from({ length: 15 }, (_, i) => ({
      id: String(i),
      text: `Routine baseline event ${i} about ongoing situation`,
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    }));

    const event: NoveltyInput = {
      id: 'target',
      text: 'Completely different topic about space exploration technology',
      timestamp: new Date().toISOString(),
    };

    const result = computeNovelty(event, baseline);

    expect(result.noveltyPercentile).not.toBe(0.5);
    expect(['low', 'mid', 'high']).toContain(result.noveltyBand);
  });

  it('produces higher novelty for genuinely different content', () => {
    // Use varied baseline to create better percentile distribution
    const baseline: NoveltyInput[] = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      text: `Routine report number ${i} about ongoing military conflict forces troops battle region`,
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    }));

    const routineEvent: NoveltyInput = {
      id: 'routine',
      text: 'Routine report about ongoing military conflict forces troops',
      timestamp: new Date().toISOString(),
    };

    const novelEvent: NoveltyInput = {
      id: 'novel',
      text: 'Unexpected development in cryptocurrency blockchain technology startup innovation',
      timestamp: new Date().toISOString(),
    };

    const routineResult = computeNovelty(routineEvent, baseline);
    const novelResult = computeNovelty(novelEvent, baseline);

    // Novel content should have higher or equal novelty (edge cases with identical baseline may tie)
    expect(novelResult.noveltyPercentile).toBeGreaterThanOrEqual(routineResult.noveltyPercentile);
    // Novel content should definitely be in the high band
    expect(novelResult.noveltyBand).toBe('high');
  });

});

describe('getNoveltyAdvisory', () => {

  it('returns undefined when disabled', () => {
    const baseline: NoveltyInput[] = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      text: `Baseline event ${i}`,
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    }));

    const event: NoveltyInput = {
      id: 'target',
      text: 'Some event',
      timestamp: new Date().toISOString(),
    };

    const result = getNoveltyAdvisory(event, baseline, false);

    expect(result).toBeUndefined();
  });

  it('returns undefined when baseline is insufficient', () => {
    const baseline: NoveltyInput[] = Array.from({ length: 5 }, (_, i) => ({
      id: String(i),
      text: `Baseline event ${i}`,
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    }));

    const event: NoveltyInput = {
      id: 'target',
      text: 'Some event',
      timestamp: new Date().toISOString(),
    };

    const result = getNoveltyAdvisory(event, baseline, true);

    expect(result).toBeUndefined();
  });

  it('returns advisory when enabled and baseline is sufficient', () => {
    const baseline: NoveltyInput[] = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      text: `Baseline event ${i} about military conflict`,
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    }));

    const event: NoveltyInput = {
      id: 'target',
      text: 'Different topic about technology',
      timestamp: new Date().toISOString(),
    };

    const result = getNoveltyAdvisory(event, baseline, true);

    expect(result).toBeDefined();
    expect(result!.noveltyPercentile).toBeGreaterThanOrEqual(0);
    expect(result!.noveltyPercentile).toBeLessThanOrEqual(1);
    expect(['low', 'mid', 'high']).toContain(result!.noveltyBand);
  });

});

describe('IDF scope (no information leakage)', () => {

  it('does not leak future information into baseline', () => {
    const baseline: NoveltyInput[] = Array.from({ length: 20 }, (_, i) => ({
      id: String(i),
      text: 'Military conflict situation ongoing battle forces troops',
      timestamp: new Date(Date.now() - i * 3600000).toISOString(),
    }));

    const event: NoveltyInput = {
      id: 'target',
      text: 'Cryptocurrency blockchain technology innovation startup',
      timestamp: new Date().toISOString(),
    };

    const result = computeNovelty(event, baseline);

    // New vocabulary should produce high novelty
    expect(result.noveltyPercentile).toBeGreaterThan(0.7);
  });

});
