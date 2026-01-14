/**
 * SOURCE DIVERSITY COMPUTATION TESTS
 *
 * Verify deterministic, bounded, and semantically correct behavior.
 */

import {
  computeSourceDiversity,
  getSourceDiversityAdvisory,
  computeSourceDiversityDetailed,
  computeDiversityFromEvidencePacket,
} from '../computeSourceDiversity';
import { MIN_BASELINE_FOR_DIVERSITY } from '../config';
import { SourceDiversityInput } from '../types';

describe('computeSourceDiversity', () => {

  it('returns undefined for empty input', () => {
    const result = computeSourceDiversity([]);
    expect(result).toBeUndefined();
  });

  it('returns undefined for input < MIN_BASELINE_FOR_DIVERSITY', () => {
    const events: SourceDiversityInput[] = Array.from(
      { length: MIN_BASELINE_FOR_DIVERSITY - 1 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `source_${i}`,
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );

    const result = computeSourceDiversity(events);
    expect(result).toBeUndefined();
  });

  it('returns low diversity for single-source window', () => {
    const events: SourceDiversityInput[] = Array.from(
      { length: 20 },
      (_, i) => ({
        id: String(i),
        sourceChannel: 'telegram:same_channel',
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );

    const result = computeSourceDiversity(events);

    expect(result).toBeDefined();
    expect(result!.diversityScore).toBe(1 / 20); // 0.05
    expect(result!.diversityBand).toBe('low');
  });

  it('returns high diversity for all-unique sources', () => {
    const events: SourceDiversityInput[] = Array.from(
      { length: 20 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `unique_source_${i}`,
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );

    const result = computeSourceDiversity(events);

    expect(result).toBeDefined();
    expect(result!.diversityScore).toBe(1.0); // 20/20
    expect(result!.diversityBand).toBe('high');
  });

  it('calculates correct score for mixed sources', () => {
    // 10 unique sources across 20 events → 0.5 diversity
    const sources = Array.from({ length: 10 }, (_, i) => `source_${i}`);
    const events: SourceDiversityInput[] = Array.from(
      { length: 20 },
      (_, i) => ({
        id: String(i),
        sourceChannel: sources[i % 10],
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );

    const result = computeSourceDiversity(events);

    expect(result).toBeDefined();
    expect(result!.diversityScore).toBe(0.5); // 10/20
    expect(result!.diversityBand).toBe('mid');
  });

  it('produces scores in [0, 1]', () => {
    const events: SourceDiversityInput[] = Array.from(
      { length: 50 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `source_${i % 7}`, // 7 unique sources
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );

    const result = computeSourceDiversity(events);

    expect(result).toBeDefined();
    expect(result!.diversityScore).toBeGreaterThanOrEqual(0);
    expect(result!.diversityScore).toBeLessThanOrEqual(1);
  });

  it('is deterministic — same input produces same output', () => {
    const events: SourceDiversityInput[] = Array.from(
      { length: 15 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `source_${i % 5}`,
        timestamp: new Date(Date.UTC(2025, 0, 1, i)).toISOString(),
      })
    );

    const result1 = computeSourceDiversity(events);
    const result2 = computeSourceDiversity(events);

    expect(result1).toEqual(result2);
  });

  it('is case-insensitive for source comparison', () => {
    const events: SourceDiversityInput[] = [
      { id: '1', sourceChannel: 'Telegram:Channel', timestamp: '2025-01-01T00:00:00Z' },
      { id: '2', sourceChannel: 'telegram:channel', timestamp: '2025-01-01T01:00:00Z' },
      { id: '3', sourceChannel: 'TELEGRAM:CHANNEL', timestamp: '2025-01-01T02:00:00Z' },
      { id: '4', sourceChannel: 'twitter:other', timestamp: '2025-01-01T03:00:00Z' },
      { id: '5', sourceChannel: 'twitter:other', timestamp: '2025-01-01T04:00:00Z' },
      { id: '6', sourceChannel: 'rss:feed', timestamp: '2025-01-01T05:00:00Z' },
      { id: '7', sourceChannel: 'rss:feed', timestamp: '2025-01-01T06:00:00Z' },
      { id: '8', sourceChannel: 'rss:feed', timestamp: '2025-01-01T07:00:00Z' },
      { id: '9', sourceChannel: 'rss:feed', timestamp: '2025-01-01T08:00:00Z' },
      { id: '10', sourceChannel: 'rss:feed', timestamp: '2025-01-01T09:00:00Z' },
    ];

    const result = computeSourceDiversity(events);

    expect(result).toBeDefined();
    // Should be 3 unique sources: telegram:channel, twitter:other, rss:feed
    expect(result!.diversityScore).toBe(3 / 10); // 0.30
    expect(result!.diversityBand).toBe('low');
  });

  it('assigns correct bands based on thresholds', () => {
    // Test high band (>= 0.60)
    const highEvents: SourceDiversityInput[] = Array.from(
      { length: 10 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `unique_${i}`, // All unique
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );
    expect(computeSourceDiversity(highEvents)?.diversityBand).toBe('high');

    // Test low band (<= 0.30)
    const lowEvents: SourceDiversityInput[] = Array.from(
      { length: 20 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `source_${i % 2}`, // Only 2 sources → 0.10
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );
    expect(computeSourceDiversity(lowEvents)?.diversityBand).toBe('low');

    // Test mid band (0.30 < x < 0.60)
    const midEvents: SourceDiversityInput[] = Array.from(
      { length: 20 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `source_${i % 8}`, // 8 sources → 0.40
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );
    expect(computeSourceDiversity(midEvents)?.diversityBand).toBe('mid');
  });

});

describe('getSourceDiversityAdvisory', () => {

  it('returns undefined when disabled', () => {
    const events: SourceDiversityInput[] = Array.from(
      { length: 20 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `source_${i}`,
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );

    const result = getSourceDiversityAdvisory(events, false);
    expect(result).toBeUndefined();
  });

  it('returns undefined when baseline is insufficient', () => {
    const events: SourceDiversityInput[] = Array.from(
      { length: 5 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `source_${i}`,
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );

    const result = getSourceDiversityAdvisory(events, true);
    expect(result).toBeUndefined();
  });

  it('returns advisory when enabled and baseline is sufficient', () => {
    const events: SourceDiversityInput[] = Array.from(
      { length: 20 },
      (_, i) => ({
        id: String(i),
        sourceChannel: `source_${i % 5}`,
        timestamp: new Date(Date.now() - i * 3600000).toISOString(),
      })
    );

    const result = getSourceDiversityAdvisory(events, true);

    expect(result).toBeDefined();
    expect(result!.diversityScore).toBeGreaterThanOrEqual(0);
    expect(result!.diversityScore).toBeLessThanOrEqual(1);
    expect(['low', 'mid', 'high']).toContain(result!.diversityBand);
  });

});

describe('computeSourceDiversityDetailed', () => {

  it('returns source list and counts', () => {
    const events: SourceDiversityInput[] = [
      { id: '1', sourceChannel: 'telegram:a', timestamp: '2025-01-01T00:00:00Z' },
      { id: '2', sourceChannel: 'telegram:b', timestamp: '2025-01-01T01:00:00Z' },
      { id: '3', sourceChannel: 'telegram:a', timestamp: '2025-01-01T02:00:00Z' },
      { id: '4', sourceChannel: 'twitter:c', timestamp: '2025-01-01T03:00:00Z' },
      { id: '5', sourceChannel: 'twitter:c', timestamp: '2025-01-01T04:00:00Z' },
      { id: '6', sourceChannel: 'rss:d', timestamp: '2025-01-01T05:00:00Z' },
      { id: '7', sourceChannel: 'rss:d', timestamp: '2025-01-01T06:00:00Z' },
      { id: '8', sourceChannel: 'rss:d', timestamp: '2025-01-01T07:00:00Z' },
      { id: '9', sourceChannel: 'official:e', timestamp: '2025-01-01T08:00:00Z' },
      { id: '10', sourceChannel: 'official:e', timestamp: '2025-01-01T09:00:00Z' },
    ];

    const result = computeSourceDiversityDetailed(events);

    expect(result).toBeDefined();
    expect(result!.uniqueSourceCount).toBe(5);
    expect(result!.windowSize).toBe(10);
    expect(result!.diversityScore).toBe(0.5);
    expect(result!.sources).toEqual([
      'official:e',
      'rss:d',
      'telegram:a',
      'telegram:b',
      'twitter:c',
    ]);
  });

});

describe('computeDiversityFromEvidencePacket', () => {

  it('maps sourceType to sourceChannel', () => {
    const evidencePacket = [
      { id: '1', sourceType: 'osint', timestamp: '2025-01-01T00:00:00Z' },
      { id: '2', sourceType: 'osint', timestamp: '2025-01-01T01:00:00Z' },
      { id: '3', sourceType: 'official', timestamp: '2025-01-01T02:00:00Z' },
      { id: '4', sourceType: 'media', timestamp: '2025-01-01T03:00:00Z' },
      { id: '5', sourceType: 'media', timestamp: '2025-01-01T04:00:00Z' },
      { id: '6', sourceType: 'social', timestamp: '2025-01-01T05:00:00Z' },
      { id: '7', sourceType: 'expert', timestamp: '2025-01-01T06:00:00Z' },
      { id: '8', sourceType: 'expert', timestamp: '2025-01-01T07:00:00Z' },
      { id: '9', sourceType: 'expert', timestamp: '2025-01-01T08:00:00Z' },
      { id: '10', sourceType: 'expert', timestamp: '2025-01-01T09:00:00Z' },
    ];

    const result = computeDiversityFromEvidencePacket(evidencePacket);

    expect(result).toBeDefined();
    expect(result!.diversityScore).toBe(5 / 10); // 5 unique source types
    expect(result!.diversityBand).toBe('mid');
  });

});
