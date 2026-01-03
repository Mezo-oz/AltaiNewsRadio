/**
 * Temporal Validity Guard Tests
 * 
 * Verifies correct behavior for edge cases:
 * - "before 2027" should NOT be expired in Jan 2026
 * - "in 2025" should BE expired in Jan 2026
 * - endDate always wins over text parsing
 * 
 * @version 1.0
 */

import {
  checkTemporalValidity,
  extractTemporalBound
} from './temporal-validity-guard';

// ============================================================
// TEST HELPERS
// ============================================================

// Reference date: January 2, 2026 UTC
const JAN_2026 = new Date(Date.UTC(2026, 0, 2, 12, 0, 0));

// Reference date: March 15, 2026 UTC
const MAR_2026 = new Date(Date.UTC(2026, 2, 15, 12, 0, 0));

// Reference date: January 2, 2027 UTC
const JAN_2027 = new Date(Date.UTC(2027, 0, 2, 12, 0, 0));

// ============================================================
// EDGE CASE TESTS
// ============================================================

describe('Temporal Validity Guard', () => {
  
  // ────────────────────────────────────────────────────────────
  // SHOULD BE RESOLVED (expired) - as of Jan 2026
  // ────────────────────────────────────────────────────────────
  
  describe('Markets that SHOULD be expired (as of Jan 2026)', () => {
    
    test('assad-leaves-russia-before-2026 - "before 2026" expired on Jan 1 2026', () => {
      const result = checkTemporalValidity(
        { question: 'Will Assad leave Russia before 2026?', slug: 'assad-leaves-russia-before-2026' },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(false);
      expect(result.status).toBe('VOIDED');
      expect(result.metadata?.temporalVoidSource).toBe('TEXT_INFERENCE');
    });
    
    test('putin-out-as-president-of-russia-in-2025 - "in 2025" expired Dec 31 2025', () => {
      const result = checkTemporalValidity(
        { question: 'Will Putin be out as president of Russia in 2025?', slug: 'putin-out-in-2025' },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(false);
      expect(result.status).toBe('VOIDED');
    });
    
    test('nato-x-russia-military-clash-in-2025 - "in 2025" expired Dec 31 2025', () => {
      const result = checkTemporalValidity(
        { question: 'Will there be a NATO-Russia military clash in 2025?', slug: 'nato-russia-clash-2025' },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(false);
      expect(result.status).toBe('VOIDED');
    });
    
    test('russia-coup-attempt-in-2025 - "in 2025" expired Dec 31 2025', () => {
      const result = checkTemporalValidity(
        { question: 'Will there be a coup attempt in Russia in 2025?', slug: 'russia-coup-2025' },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(false);
      expect(result.status).toBe('VOIDED');
    });
    
    test('natoeu-troops-fighting-in-ukraine-in-2025 - "in 2025" expired Dec 31 2025', () => {
      const result = checkTemporalValidity(
        { question: 'Will NATO/EU troops be fighting in Ukraine in 2025?', slug: 'nato-eu-troops-2025' },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(false);
      expect(result.status).toBe('VOIDED');
    });
    
  });
  
  // ────────────────────────────────────────────────────────────
  // SHOULD REMAIN ACTIVE (not expired) - as of Jan 2026
  // ────────────────────────────────────────────────────────────
  
  describe('Markets that should REMAIN ACTIVE (as of Jan 2026)', () => {
    
    test('china-coup-attempt-before-2027 - "before 2027" NOT expired until Jan 1 2027', () => {
      const result = checkTemporalValidity(
        { question: 'Will there be a coup attempt in China before 2027?', slug: 'china-coup-before-2027' },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(true);
      expect(result.status).toBe('VALID');
    });
    
    test('nato-x-russia-military-clash-by-march-31-2026 - "by March 31 2026" NOT expired in Jan', () => {
      const result = checkTemporalValidity(
        { question: 'Will there be a NATO-Russia military clash by March 31 2026?', slug: 'nato-russia-march-2026' },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(true);
      expect(result.status).toBe('VALID');
    });
    
    test('natoeu-troops-in-june-2026 - "in June 2026" NOT expired in Jan', () => {
      const result = checkTemporalValidity(
        { question: 'Will NATO/EU troops be fighting in Ukraine in June 2026?', slug: 'nato-eu-june-2026' },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(true);
      expect(result.status).toBe('VALID');
    });
    
    test('before-2027 should expire on Jan 1 2027', () => {
      // Check it's valid in Dec 2026 (UTC)
      const resultDec = checkTemporalValidity(
        { question: 'Will X happen before 2027?', slug: 'x-before-2027' },
        { referenceDate: new Date(Date.UTC(2026, 11, 31, 23, 59, 59)) }
      );
      expect(resultDec.canProceed).toBe(true);
      
      // Check it's expired on Jan 2 2027 (UTC)
      const resultJan = checkTemporalValidity(
        { question: 'Will X happen before 2027?', slug: 'x-before-2027' },
        { referenceDate: JAN_2027 }
      );
      expect(resultJan.canProceed).toBe(false);
      expect(resultJan.status).toBe('VOIDED');
    });
    
  });
  
  // ────────────────────────────────────────────────────────────
  // RULE 1: endDate ALWAYS wins
  // ────────────────────────────────────────────────────────────
  
  describe('endDate precedence', () => {
    
    test('endDate wins even if question says "before 2026"', () => {
      // Question says "before 2026" (would be expired)
      // But endDate is March 2026 (not expired yet)
      const result = checkTemporalValidity(
        { 
          question: 'Will X happen before 2026?', 
          endDate: '2026-03-31',
          slug: 'x-with-enddate'
        },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(true);
      expect(result.status).toBe('VALID');
    });
    
    test('endDate expired takes precedence over future question year', () => {
      // Question says "before 2027" (would not be expired)
      // But endDate is Dec 2025 (already expired)
      const result = checkTemporalValidity(
        { 
          question: 'Will X happen before 2027?', 
          endDate: '2025-12-31',
          slug: 'x-with-past-enddate'
        },
        { referenceDate: JAN_2026 }
      );
      
      expect(result.canProceed).toBe(false);
      expect(result.status).toBe('VOIDED');
      expect(result.metadata?.temporalVoidSource).toBe('END_DATE');
    });
    
  });
  
});

// ============================================================
// TEMPORAL BOUND EXTRACTION TESTS
// ============================================================

describe('extractTemporalBound', () => {
  
  test('before YYYY - upperBound is Jan 1 of that year', () => {
    const bound = extractTemporalBound('Will X happen before 2027?');
    
    expect(bound).not.toBeNull();
    expect(bound!.pattern).toBe('before 2027');
    expect(bound!.upperBound.getFullYear()).toBe(2027);
    expect(bound!.upperBound.getMonth()).toBe(0); // January
    expect(bound!.upperBound.getDate()).toBe(1);
    expect(bound!.inclusive).toBe(false);
  });
  
  test('before Month YYYY - upperBound is 1st of that month', () => {
    const bound = extractTemporalBound('Will X happen before March 2026?');
    
    expect(bound).not.toBeNull();
    expect(bound!.pattern).toBe('before march 2026');
    expect(bound!.upperBound.getFullYear()).toBe(2026);
    expect(bound!.upperBound.getMonth()).toBe(2); // March
    expect(bound!.upperBound.getDate()).toBe(1);
  });
  
  test('in YYYY - upperBound is Dec 31 of that year', () => {
    const bound = extractTemporalBound('Will X happen in 2025?');
    
    expect(bound).not.toBeNull();
    expect(bound!.pattern).toBe('in 2025');
    expect(bound!.upperBound.getFullYear()).toBe(2025);
    expect(bound!.upperBound.getMonth()).toBe(11); // December
    expect(bound!.upperBound.getDate()).toBe(31);
    expect(bound!.inclusive).toBe(true);
  });
  
  test('by Month Day YYYY - upperBound is end of that day', () => {
    const bound = extractTemporalBound('Will X happen by March 31 2026?');
    
    expect(bound).not.toBeNull();
    expect(bound!.pattern).toBe('by march 31 2026');
    expect(bound!.upperBound.getFullYear()).toBe(2026);
    expect(bound!.upperBound.getMonth()).toBe(2); // March
    expect(bound!.upperBound.getDate()).toBe(31);
    expect(bound!.upperBound.getHours()).toBe(23);
    expect(bound!.inclusive).toBe(true);
  });
  
  test('through YYYY - upperBound is Dec 31 of that year', () => {
    const bound = extractTemporalBound('Will X continue through 2026?');
    
    expect(bound).not.toBeNull();
    expect(bound!.pattern).toBe('through 2026');
    expect(bound!.upperBound.getFullYear()).toBe(2026);
    expect(bound!.upperBound.getMonth()).toBe(11);
    expect(bound!.upperBound.getDate()).toBe(31);
  });
  
});

// Run tests if this file is executed directly
if (require.main === module) {
  console.log('Running temporal validity guard tests...');
  
  // Simple test runner for verification
  const tests = [
    // Expired tests
    () => {
      const r = checkTemporalValidity(
        { question: 'Will Assad leave Russia before 2026?' },
        { referenceDate: JAN_2026 }
      );
      console.log('before 2026 (Jan 2026):', r.canProceed ? 'FAIL (should be expired)' : 'PASS (expired)');
    },
    () => {
      const r = checkTemporalValidity(
        { question: 'Will Putin be out in 2025?' },
        { referenceDate: JAN_2026 }
      );
      console.log('in 2025 (Jan 2026):', r.canProceed ? 'FAIL (should be expired)' : 'PASS (expired)');
    },
    // Active tests
    () => {
      const r = checkTemporalValidity(
        { question: 'Will there be a coup in China before 2027?' },
        { referenceDate: JAN_2026 }
      );
      console.log('before 2027 (Jan 2026):', r.canProceed ? 'PASS (still active)' : 'FAIL (should be active)');
    },
    () => {
      const r = checkTemporalValidity(
        { question: 'Will X happen by March 31 2026?' },
        { referenceDate: JAN_2026 }
      );
      console.log('by March 31 2026 (Jan 2026):', r.canProceed ? 'PASS (still active)' : 'FAIL (should be active)');
    },
    // endDate precedence
    () => {
      const r = checkTemporalValidity(
        { question: 'Will X happen before 2026?', endDate: '2026-03-31' },
        { referenceDate: JAN_2026 }
      );
      console.log('endDate wins (future endDate):', r.canProceed ? 'PASS (endDate wins)' : 'FAIL (endDate should win)');
    },
  ];
  
  tests.forEach(t => t());
}
