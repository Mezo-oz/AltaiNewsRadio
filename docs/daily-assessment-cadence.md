# Daily Assessment Cadence (Tier-1)

## Objective

Run deterministic, non-learning probabilistic assessments daily to:
- Generate forecasts
- Populate drift monitoring
- Seed replay, evaluation, and calibration pipelines
- Establish stable behavioral baselines prior to learning

This cadence is intentionally conservative.

---

## Schedule

### Primary Batch Run
- **Frequency:** Once per day
- **Time:** 01:00 UTC
- **Endpoint:** POST /batchDeepAssessV4
- **Scope:** All active markets eligible for assessment
- **Caps:**
  - MAX_MARKETS_PER_RUN = 10
  - MAX_FULL_ASSESSMENTS = 5
  - Remaining markets evaluated via probe or skipped by gating

### On-Demand Runs
- Triggered manually for:
  - Breaking events
  - Analyst review
  - Featured markets
- Endpoint: POST /deepAssessV4
- Logged identically to scheduled runs

---

## Feature Flags (Expected State)

| Feature | State |
|------|------|
| Advisory signals (Novelty / Cohesion / Diversity) | ENABLED |
| RAG (context-only) | ENABLED |
| RAG Evidence Promotion | DISABLED |
| Tier-2 Suggestions | DISABLED |
| Tier-3 Auto-tuning | DISABLED |

---

## Expected Outputs (Per Run)

1. Assessment written:
   - `polymarketMarkets/{region}/{marketId}/deepAssessment`
2. Run log written:
   - `/runs/{runId}`
3. Advisory bands recorded (non-authoritative)
4. No writes to canonical OSINT paths

---

## Non-Goals

- No parameter learning
- No tuning
- No probability optimization
- No adaptive behavior

Tier-1 cadence is **observe-only**.
