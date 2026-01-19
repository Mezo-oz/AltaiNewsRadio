# Tier-2 & Tier-3 Learning Roadmap

## Definitions

### Tier-1 (Current)
- Deterministic
- No learning
- Observe-only
- Advisory signals only
- Base rates immutable per run

---

## Tier-2 — Shadow Learning (Human-Reviewed)

### Purpose
Suggest improvements without applying them.

### Capabilities
- Offline analysis
- Parameter suggestions only
- No automatic application

### Examples
- “Ceasefire base rate appears overconfident by +4pp historically”
- “High-confidence forecasts show miscalibration in 60–70% bucket”

---

### Tier-2 Outputs (Artifacts)
- Suggested base-rate adjustments
- Calibration reports
- Bias diagnostics

### Tier-2 Rules
- Suggestions written to:
  - `/learning_suggestions/{date}`
- No changes applied automatically
- Human approval required
- Must include:
  - justification
  - affected markets
  - expected impact

---

## Tier-3 — Controlled Auto-Tuning (Future)

### Purpose
Apply learning automatically **within hard constraints**.

### Preconditions
Tier-3 is NOT allowed until:
- ≥200 resolved markets
- Stable calibration curves
- Tier-2 suggestions reviewed for ≥30 days
- No major drift incidents

---

### Tier-3 Constraints
- Maximum adjustment per parameter (e.g., ±2pp)
- Rollback available
- Versioned parameter sets
- Shadow deployment first

---

## CI/CD Gating (All Tiers)

Every deploy must pass:

1. Unit tests
2. Integration tests
3. Regression tests
4. Advisory invariance tests
5. RAG invariance tests
6. Replay determinism tests

---

## Feature Flags

| Tier | Flag |
|----|----|
| Tier-2 Suggestions | TIER2_SUGGESTIONS_ENABLED |
| Tier-2 Apply | TIER2_APPLY_ENABLED |
| Tier-3 Auto-Tune | TIER3_AUTOTUNE_ENABLED |

Defaults:
- Tier-2: OFF
- Tier-3: OFF

---

## Guiding Principle

> “Systems should observe themselves before they change themselves.”

Learning is earned, not assumed.
