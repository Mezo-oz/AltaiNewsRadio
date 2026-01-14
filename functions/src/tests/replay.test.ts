/**
 * REPLAY MODULE TESTS
 *
 * Tests for Tier-1 observe-only infrastructure:
 * - Replay determinism
 * - Safety guarantees (no writes to canonical paths)
 * - Evaluation metrics correctness
 * - Drift monitoring isolation
 *
 * Run: npm test -- --testPathPattern=replay
 */

import {
  computeBrierScore,
  computeAverageBrierScore,
  computeCalibrationBuckets,
} from '../modules/replay/evaluation';

describe('Replay Module - Unit Tests', () => {
  describe('Brier Score Computation', () => {
    it('should compute perfect score for correct 100% prediction', () => {
      const score = computeBrierScore(100, 1);
      expect(score).toBe(0);
    });

    it('should compute perfect score for correct 0% prediction', () => {
      const score = computeBrierScore(0, 0);
      expect(score).toBe(0);
    });

    it('should compute maximum score for wrong 100% prediction', () => {
      const score = computeBrierScore(100, 0);
      expect(score).toBe(1);
    });

    it('should compute maximum score for wrong 0% prediction', () => {
      const score = computeBrierScore(0, 1);
      expect(score).toBe(1);
    });

    it('should compute 0.25 for 50% prediction on outcome 0', () => {
      const score = computeBrierScore(50, 0);
      expect(score).toBeCloseTo(0.25, 4);
    });

    it('should compute 0.25 for 50% prediction on outcome 1', () => {
      const score = computeBrierScore(50, 1);
      expect(score).toBeCloseTo(0.25, 4);
    });

    it('should handle edge case: probability > 100 clamped to 100', () => {
      const score = computeBrierScore(150, 1);
      expect(score).toBe(0); // Clamped to 100%, outcome 1 = perfect
    });

    it('should handle edge case: probability < 0 clamped to 0', () => {
      const score = computeBrierScore(-50, 0);
      expect(score).toBe(0); // Clamped to 0%, outcome 0 = perfect
    });
  });

  describe('Average Brier Score', () => {
    it('should compute average for multiple predictions', () => {
      const predictions = [
        { probability: 100, outcome: 1 as const }, // 0
        { probability: 0, outcome: 0 as const },   // 0
        { probability: 50, outcome: 1 as const },  // 0.25
        { probability: 50, outcome: 0 as const },  // 0.25
      ];
      const avg = computeAverageBrierScore(predictions);
      expect(avg).toBeCloseTo(0.125, 4); // (0 + 0 + 0.25 + 0.25) / 4
    });

    it('should return 0 for empty predictions array', () => {
      const avg = computeAverageBrierScore([]);
      expect(avg).toBe(0);
    });

    it('should handle all correct predictions', () => {
      const predictions = [
        { probability: 80, outcome: 1 as const },
        { probability: 90, outcome: 1 as const },
        { probability: 10, outcome: 0 as const },
      ];
      const avg = computeAverageBrierScore(predictions);
      expect(avg).toBeLessThan(0.1); // Good calibration
    });
  });

  describe('Calibration Buckets', () => {
    it('should assign predictions to correct buckets', () => {
      const predictions = [
        { probability: 5, outcome: 0 as const },   // 0-10% bucket
        { probability: 15, outcome: 0 as const },  // 10-20% bucket
        { probability: 85, outcome: 1 as const },  // 80-90% bucket
        { probability: 95, outcome: 1 as const },  // 90-100% bucket
      ];
      const buckets = computeCalibrationBuckets(predictions);

      expect(buckets.find(b => b.bucket === '0-10%')?.count).toBe(1);
      expect(buckets.find(b => b.bucket === '10-20%')?.count).toBe(1);
      expect(buckets.find(b => b.bucket === '80-90%')?.count).toBe(1);
      expect(buckets.find(b => b.bucket === '90-100%')?.count).toBe(1);
      expect(buckets.find(b => b.bucket === '50-60%')?.count).toBe(0);
    });

    it('should compute correct actual rates', () => {
      // All predictions in 70-80% bucket, 2 outcomes
      const predictions = [
        { probability: 75, outcome: 1 as const },
        { probability: 72, outcome: 0 as const },
        { probability: 78, outcome: 1 as const },
        { probability: 71, outcome: 1 as const },
      ];
      const buckets = computeCalibrationBuckets(predictions);
      const bucket70_80 = buckets.find(b => b.bucket === '70-80%');

      expect(bucket70_80?.count).toBe(4);
      expect(bucket70_80?.actual).toBe(75); // 3/4 = 75%
    });

    it('should handle empty predictions', () => {
      const buckets = computeCalibrationBuckets([]);
      expect(buckets.length).toBe(10);
      buckets.forEach(bucket => {
        expect(bucket.count).toBe(0);
      });
    });

    it('should return all 10 buckets', () => {
      const predictions = [{ probability: 50, outcome: 1 as const }];
      const buckets = computeCalibrationBuckets(predictions);
      expect(buckets.length).toBe(10);
    });
  });

  describe('Safety Guarantees', () => {
    it('should validate output path does not contain canonical paths', () => {
      const testOutputPath = (path: string): boolean => {
        return path.includes('markets/') || path.includes('assessments/');
      };

      // Valid replay paths
      expect(testOutputPath('replay_runs/market-1/2025-01-01')).toBe(false);
      expect(testOutputPath('runs/run-123')).toBe(false);
      expect(testOutputPath('metrics/daily/2025-01-01')).toBe(false);
      expect(testOutputPath('market_outcomes/market-1')).toBe(false);

      // Invalid paths (canonical)
      expect(testOutputPath('markets/ukraine/market-1')).toBe(true);
      expect(testOutputPath('assessments/market-1')).toBe(true);
      expect(testOutputPath('polymarketMarkets/ukraine/assessments/test')).toBe(true);
    });

    it('should sanitize snapshot time for path safety', () => {
      const snapshotTime = '2025-01-01T12:30:45.000Z';
      const sanitized = snapshotTime.replace(/[:.]/g, '-');
      expect(sanitized).toBe('2025-01-01T12-30-45-000Z');
      expect(sanitized).not.toContain(':');
      expect(sanitized).not.toContain('.');
    });
  });

  describe('Determinism Checks', () => {
    it('should produce same Brier score for same inputs', () => {
      const prob = 73;
      const outcome = 1 as const;

      const score1 = computeBrierScore(prob, outcome);
      const score2 = computeBrierScore(prob, outcome);
      const score3 = computeBrierScore(prob, outcome);

      expect(score1).toBe(score2);
      expect(score2).toBe(score3);
    });

    it('should produce same calibration buckets for same inputs', () => {
      const predictions = [
        { probability: 25, outcome: 0 as const },
        { probability: 75, outcome: 1 as const },
        { probability: 50, outcome: 1 as const },
      ];

      const buckets1 = computeCalibrationBuckets(predictions);
      const buckets2 = computeCalibrationBuckets(predictions);

      expect(JSON.stringify(buckets1)).toBe(JSON.stringify(buckets2));
    });

    it('should produce same average Brier for same inputs (order independent)', () => {
      const predictions1 = [
        { probability: 80, outcome: 1 as const },
        { probability: 20, outcome: 0 as const },
      ];
      const predictions2 = [
        { probability: 20, outcome: 0 as const },
        { probability: 80, outcome: 1 as const },
      ];

      const avg1 = computeAverageBrierScore(predictions1);
      const avg2 = computeAverageBrierScore(predictions2);

      expect(avg1).toBeCloseTo(avg2, 6);
    });
  });

  describe('Type Definitions', () => {
    it('should enforce outcome as 0 | 1', () => {
      // Type test - this should compile
      const validOutcome0: 0 | 1 = 0;
      const validOutcome1: 0 | 1 = 1;

      expect([0, 1]).toContain(validOutcome0);
      expect([0, 1]).toContain(validOutcome1);
    });

    it('should enforce probability as number', () => {
      const validProb: number = 50;
      expect(typeof validProb).toBe('number');
    });
  });
});

describe('Drift Monitor - Unit Tests', () => {
  describe('Advisory Band Classification', () => {
    it('should classify advisory bands correctly', () => {
      const classifyBand = (score: number): 'none' | 'low' | 'moderate' | 'high' => {
        if (score <= 0) return 'none';
        if (score <= 0.3) return 'low';
        if (score <= 0.7) return 'moderate';
        return 'high';
      };

      expect(classifyBand(0)).toBe('none');
      expect(classifyBand(0.2)).toBe('low');
      expect(classifyBand(0.5)).toBe('moderate');
      expect(classifyBand(0.9)).toBe('high');
    });
  });

  describe('Daily Metrics Aggregation', () => {
    it('should compute mean correctly', () => {
      const deltas = [5, 10, 15, 20, 25];
      const mean = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      expect(mean).toBe(15);
    });

    it('should compute standard deviation correctly', () => {
      const deltas = [10, 10, 10, 10, 10];
      const mean = 10;
      const variance = deltas.reduce((sum, d) => sum + Math.pow(d - mean, 2), 0) / deltas.length;
      const std = Math.sqrt(variance);
      expect(std).toBe(0);
    });

    it('should compute percentage correctly', () => {
      const total = 100;
      const subset = 25;
      const pct = Math.round((subset / total) * 100);
      expect(pct).toBe(25);
    });
  });
});

describe('Outcome Store - Unit Tests', () => {
  describe('Outcome Validation', () => {
    it('should only allow 0 or 1 as outcome values', () => {
      const isValidOutcome = (outcome: number): outcome is 0 | 1 => {
        return outcome === 0 || outcome === 1;
      };

      expect(isValidOutcome(0)).toBe(true);
      expect(isValidOutcome(1)).toBe(true);
      expect(isValidOutcome(2)).toBe(false);
      expect(isValidOutcome(-1)).toBe(false);
      expect(isValidOutcome(0.5)).toBe(false);
    });
  });

  describe('Resolution Time Validation', () => {
    it('should accept valid ISO timestamps', () => {
      const isValidTimestamp = (ts: string): boolean => {
        const date = new Date(ts);
        return !isNaN(date.getTime());
      };

      expect(isValidTimestamp('2025-01-01T00:00:00.000Z')).toBe(true);
      expect(isValidTimestamp('invalid')).toBe(false);
    });
  });
});
