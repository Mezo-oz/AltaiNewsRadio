# Regression Test Fixtures

## Purpose

These fixtures represent **fragile cases** where probe behavior matters most:

- Weak evidence
- Mixed signals
- Short time horizons
- Historically rare events

## Guidelines

### Adding Fixtures

1. Choose cases where small reasoning changes have large downstream impact
2. Keep evidence packets minimal (2-4 items)
3. Include a mix of source types and reliability tiers
4. Document why this case matters

### Fixture Requirements

- `marketId`: Prefix with `regression-` for clarity
- `baseRatePrior`: Must come from base-rates.ts or be explicitly justified
- `evidencePacket`: Static, curated, never auto-generated
- `marketProbability`: Optional but recommended for disagreement checks

### Updating Fixtures

Never modify fixtures to make tests pass. If a fixture is wrong:
1. Document why
2. Create a new fixture
3. Delete the old one explicitly

## Current Fixtures

| Fixture | Purpose |
|---------|---------|
| ukraine_ceasefire_low_signal | Low signal, should produce small negative delta |
| taiwan_invasion_sparse | Minimal evidence, should produce no adjustment |
| leadership_change_autocracy | Conflicting signals, should net to zero |
| sanctions_mixed_signals | Mixed up/down signals, tests netting behavior |
| territorial_no_evidence | Empty evidence packet, tests baseRateOverridden flag |
| compound_gate_moderate_strong | Moderate confidence + strong signal (│δ│≥3), should RUN FULL |
| compound_gate_moderate_weak | Designed for moderate + weak signal, model returned low confidence |
| compound_gate_moderate_edge | Designed for moderate edge case, model returned low confidence |

### Compound Gate Fixtures (Added v1.1)

These fixtures were added to test the compound gate implementation (Option B):
- **moderate_strong**: Tests that moderate confidence + |delta| ≥ 3pp → RUN FULL
- **moderate_weak/edge**: Designed to potentially trigger moderate + weak signal

**Note:** The model (Gemini 2.0 Flash, temp=0.0) conservatively returns `low` confidence for weak/edge cases rather than inflating to `moderate`. This is desirable behavior - it means we don't need the compound gate to protect against these specific cases, but the gate remains as protection against future model drift.
