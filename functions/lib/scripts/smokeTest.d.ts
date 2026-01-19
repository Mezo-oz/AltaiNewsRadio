/**
 * SMOKE TEST SUITE
 *
 * Comprehensive smoke test for the OSINT probabilistic assessment system.
 *
 * Tests:
 * A. Unit tests: novelty/source-diversity modules
 * B. Probe tests: base-rate + delta audit correctness
 * C. Regression tests: multi-mode feature flags (N/C/D on/off)
 * D. Integration tests: full assessment endpoint
 * E. Safety tests: edge cases
 *
 * Hard invariants (FAIL if violated):
 * - Delta must be integer in [-10, +10]
 * - Final probability must be integer in [0, 100]
 * - Advisory ON/OFF must produce identical delta/confidence/decision
 * - Novelty only mentioned when HIGH, never as causal justification
 *
 * Usage:
 *   GEMINI_API_KEY=xxx npx ts-node src/scripts/smokeTest.ts
 */
export {};
//# sourceMappingURL=smokeTest.d.ts.map