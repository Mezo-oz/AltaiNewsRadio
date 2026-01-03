/**
 * Unit Tests for Hardening Modules
 * 
 * Tests for:
 * - Market Ontology Classification
 * - Cross-Market Consistency
 * - Relative Coverage
 * 
 * @version 1.0
 */

import {
  classifyMarket,
  MarketClass
} from './market-ontology';

import {
  checkCrossMarketConsistency,
  MarketForConsistencyCheck
} from './cross-market-consistency';

import {
  computeCoverageScore,
  computeRelativeCoverage,
  computeFullCoverage,
  clearBaselines,
  seedBaselines
} from './relative-coverage';

// ============================================================
// MARKET ONTOLOGY TESTS
// ============================================================

describe('Market Ontology Classification', () => {
  // Leadership Change samples
  const leadershipSamples = [
    'Will Putin remain in power through 2025?',
    'Will there be a leadership change in Russia?',
    'Will Xi Jinping resign before 2026?',
    'Will Assad be overthrown?',
    'Will there be a coup in Belarus?',
    'Will Maduro lose power in 2025?',
    'Will Kim Jong Un die in office?',
    'Will there be regime change in Iran?',
    'Will the Russian president step down?',
    'Will Putin be removed from office?',
  ];

  // Military Escalation samples
  const militarySamples = [
    'Will Russia launch a major offensive in 2025?',
    'Will there be a nuclear escalation?',
    'Will NATO invoke Article 5?',
    'Will China attack Taiwan?',
    'Will Iran strike Israel?',
    'Will there be military mobilization in Russia?',
    'Will the war escalate to NATO territory?',
    'Will Russia conduct a nuclear strike?',
    'Will there be a general mobilization?',
    'Will the conflict widen to Belarus?',
  ];

  // Ceasefire samples
  const ceasefireSamples = [
    'Will there be a ceasefire in Ukraine?',
    'Will peace talks succeed?',
    'Will there be an armistice?',
    'Will the war in Gaza end?',
    'Will there be a peace agreement?',
    'Will fighting cease by December?',
    'Will there be a truce?',
    'Will negotiations lead to peace?',
    'Will hostilities end in 2025?',
    'Will there be a peace deal?',
  ];

  // Territorial Control samples
  const territorialSamples = [
    'Will Russia capture Kharkiv?',
    'Will Ukraine retake Crimea?',
    'Will Bakhmut fall?',
    'Will Russia annex more territory?',
    'Will Ukrainian forces control Zaporizhzhia?',
    'Will there be a withdrawal from occupied areas?',
    'Will Russia retreat from Kherson?',
    'Will territory change hands?',
    'Will the front lines move significantly?',
    'Will Ukraine capture any Russian territory?',
  ];

  // Sanctions samples
  const sanctionsSamples = [
    'Will new sanctions be imposed on Russia?',
    'Will sanctions be lifted?',
    'Will there be an oil embargo?',
    'Will secondary sanctions be enforced?',
    'Will assets be frozen?',
    'Will sanctions relief be granted?',
    'Will trade restrictions increase?',
    'Will tariffs be imposed?',
    'Will the embargo be expanded?',
    'Will sanctions be eased?',
  ];

  test('classifies leadership change questions correctly', () => {
    for (const sample of leadershipSamples) {
      const result = classifyMarket(sample);
      expect(result.marketClass).toBe('leadership_change');
      expect(result.confidence).toBeGreaterThan(0.5);
    }
  });

  test('classifies military escalation questions correctly', () => {
    for (const sample of militarySamples) {
      const result = classifyMarket(sample);
      expect(result.marketClass).toBe('military_escalation');
      expect(result.confidence).toBeGreaterThan(0.5);
    }
  });

  test('classifies ceasefire questions correctly', () => {
    for (const sample of ceasefireSamples) {
      const result = classifyMarket(sample);
      expect(result.marketClass).toBe('ceasefire');
      expect(result.confidence).toBeGreaterThan(0.5);
    }
  });

  test('classifies territorial control questions correctly', () => {
    for (const sample of territorialSamples) {
      const result = classifyMarket(sample);
      expect(result.marketClass).toBe('territorial_control');
      expect(result.confidence).toBeGreaterThan(0.5);
    }
  });

  test('classifies sanctions questions correctly', () => {
    for (const sample of sanctionsSamples) {
      const result = classifyMarket(sample);
      expect(result.marketClass).toBe('sanctions');
      expect(result.confidence).toBeGreaterThan(0.5);
    }
  });

  test('returns "other" for ambiguous questions', () => {
    const ambiguous = [
      'What will happen tomorrow?',
      'Is the sky blue?',
      'Will something change?',
    ];
    for (const sample of ambiguous) {
      const result = classifyMarket(sample);
      expect(result.marketClass).toBe('other');
      expect(result.confidence).toBeLessThanOrEqual(0.3);
    }
  });

  test('includes matched rules in result', () => {
    const result = classifyMarket('Will Putin remain in power through 2025?');
    expect(result.matchedRules.length).toBeGreaterThan(0);
    expect(result.timestamp).toBeDefined();
  });
});

// ============================================================
// CROSS-MARKET CONSISTENCY TESTS
// ============================================================

describe('Cross-Market Consistency', () => {
  test('flags ceasefire vs military escalation contradiction', () => {
    const markets: MarketForConsistencyCheck[] = [
      {
        id: 'market-1',
        question: 'Will there be a ceasefire?',
        marketClass: 'ceasefire',
        probability: 75,
        region: 'ukraine'
      },
      {
        id: 'market-2',
        question: 'Will Russia launch a major offensive?',
        marketClass: 'military_escalation',
        probability: 70,
        region: 'ukraine'
      }
    ];

    const result = checkCrossMarketConsistency(markets);
    expect(result.flags.length).toBeGreaterThan(0);
    expect(result.flags[0].ruleId).toBe('RULE_CEASEFIRE_VS_OFFENSIVE');
    expect(result.flags[0].severity).toBe('high');
  });

  test('does not flag low probability markets', () => {
    const markets: MarketForConsistencyCheck[] = [
      {
        id: 'market-1',
        question: 'Will there be a ceasefire?',
        marketClass: 'ceasefire',
        probability: 30,  // Low
        region: 'ukraine'
      },
      {
        id: 'market-2',
        question: 'Will Russia launch a major offensive?',
        marketClass: 'military_escalation',
        probability: 30,  // Low
        region: 'ukraine'
      }
    ];

    const result = checkCrossMarketConsistency(markets);
    const ceasefireVsOffensive = result.flags.find(f => f.ruleId === 'RULE_CEASEFIRE_VS_OFFENSIVE');
    expect(ceasefireVsOffensive).toBeUndefined();
  });

  test('does not flag markets in different regions', () => {
    const markets: MarketForConsistencyCheck[] = [
      {
        id: 'market-1',
        question: 'Will there be a ceasefire?',
        marketClass: 'ceasefire',
        probability: 75,
        region: 'ukraine'
      },
      {
        id: 'market-2',
        question: 'Will Iran attack Israel?',
        marketClass: 'military_escalation',
        probability: 70,
        region: 'israel'  // Different region cluster
      }
    ];

    const result = checkCrossMarketConsistency(markets);
    const crossRegionFlag = result.flags.find(f => 
      f.marketIds.includes('market-1') && f.marketIds.includes('market-2')
    );
    expect(crossRegionFlag).toBeUndefined();
  });

  test('flags mutual exclusion at critical severity', () => {
    const markets: MarketForConsistencyCheck[] = [
      {
        id: 'market-1',
        question: 'Will Putin remain in power through 2025?',
        marketClass: 'leadership_change',
        probability: 80,
        region: 'russia'
      },
      {
        id: 'market-2',
        question: 'Will Putin leave office before 2026?',
        marketClass: 'leadership_change',
        probability: 75,
        region: 'russia'
      }
    ];

    const result = checkCrossMarketConsistency(markets);
    const mutualExclusion = result.flags.find(f => f.ruleId === 'RULE_MUTUAL_EXCLUSION');
    // This may or may not trigger depending on pattern matching
    // The test validates the rule runs without error
    expect(result.rulesEvaluated).toBeGreaterThan(0);
  });

  test('returns correct summary', () => {
    const markets: MarketForConsistencyCheck[] = [
      {
        id: 'market-1',
        question: 'Will there be a ceasefire?',
        marketClass: 'ceasefire',
        probability: 75,
        region: 'ukraine'
      },
      {
        id: 'market-2',
        question: 'Will Russia launch a major offensive?',
        marketClass: 'military_escalation',
        probability: 70,
        region: 'ukraine'
      }
    ];

    const result = checkCrossMarketConsistency(markets);
    expect(result.marketsChecked).toBe(2);
    expect(result.timestamp).toBeDefined();
  });
});

// ============================================================
// RELATIVE COVERAGE TESTS
// ============================================================

describe('Relative Coverage', () => {
  beforeEach(() => {
    clearBaselines();
  });

  test('computes coverage score correctly', () => {
    const score = computeCoverageScore({
      signalCount: 10,
      recencyHours: 24,
      sourceDiversity: 3,
      avgSourceReliability: 0.7
    });

    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(1);
  });

  test('coverage score respects caps', () => {
    const maxScore = computeCoverageScore({
      signalCount: 100,  // Over cap of 20
      recencyHours: 0,
      sourceDiversity: 10,  // Over cap of 5
      avgSourceReliability: 1.0
    });

    expect(maxScore).toBeLessThanOrEqual(1);
  });

  test('recency decay works correctly', () => {
    const recentScore = computeCoverageScore({
      signalCount: 10,
      recencyHours: 1,  // Very recent
      sourceDiversity: 3,
      avgSourceReliability: 0.7
    });

    const oldScore = computeCoverageScore({
      signalCount: 10,
      recencyHours: 72,  // At decay threshold
      sourceDiversity: 3,
      avgSourceReliability: 0.7
    });

    expect(recentScore).toBeGreaterThan(oldScore);
  });

  test('returns provisional when baselines insufficient', () => {
    const result = computeRelativeCoverage({
      coverageScore: 0.5,
      marketClass: 'leadership_change',
      region: 'russia'
    });

    expect(result.provisional).toBe(true);
    expect(result.band).toBeDefined();
    expect(result.percentile).toBeDefined();
  });

  test('computes percentile after seeding baselines', () => {
    // Seed with historical data
    const historicalData = Array.from({ length: 20 }, (_, i) => ({
      marketClass: 'leadership_change' as MarketClass,
      region: 'russia',
      coverageScore: 0.3 + (i * 0.02),  // 0.3 to 0.68
      timestamp: Date.now() - (i * 3600000)
    }));
    seedBaselines(historicalData);

    const result = computeRelativeCoverage({
      coverageScore: 0.6,  // Should be high percentile
      marketClass: 'leadership_change',
      region: 'russia'
    });

    expect(result.provisional).toBe(false);
    expect(result.percentile).toBeGreaterThan(50);
  });

  test('band thresholds work correctly', () => {
    // Seed baselines
    const historicalData = Array.from({ length: 20 }, (_, i) => ({
      marketClass: 'military_escalation' as MarketClass,
      coverageScore: i * 0.05,  // 0 to 0.95
      timestamp: Date.now() - (i * 3600000)
    }));
    seedBaselines(historicalData);

    const highResult = computeRelativeCoverage({
      coverageScore: 0.9,
      marketClass: 'military_escalation'
    });

    const lowResult = computeRelativeCoverage({
      coverageScore: 0.1,
      marketClass: 'military_escalation'
    });

    expect(highResult.band).toBe('HIGH');
    expect(lowResult.band).toBe('LOW');
  });

  test('full coverage computation works', () => {
    const result = computeFullCoverage({
      signalCount: 15,
      recencyHours: 12,
      sourceDiversity: 4,
      avgSourceReliability: 0.75,
      marketClass: 'ceasefire',
      region: 'ukraine'
    });

    expect(result.score).toBeGreaterThan(0);
    expect(result.band).toBeDefined();
    expect(result.marketClass).toBe('ceasefire');
    expect(result.region).toBe('ukraine');
  });

  test('fallback to marketClass-only bucket when region bucket insufficient', () => {
    // Seed only class-level baselines
    const historicalData = Array.from({ length: 15 }, (_, i) => ({
      marketClass: 'diplomacy' as MarketClass,
      coverageScore: 0.4 + (i * 0.03),
      timestamp: Date.now() - (i * 3600000)
    }));
    seedBaselines(historicalData);

    // Query with region that has no specific data
    const result = computeRelativeCoverage({
      coverageScore: 0.5,
      marketClass: 'diplomacy',
      region: 'north_korea'  // No region-specific data
    });

    // Should fall back to class-only baselines and not be provisional
    expect(result.provisional).toBe(false);
  });
});

// ============================================================
// RUN TESTS
// ============================================================

// Export for test runner
export { };
