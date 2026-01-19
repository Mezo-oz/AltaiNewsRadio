# Production Runbook — Tier-1 System

## System Status

This system is operating in **Tier-1 (Observe-Only)** mode.

- Deterministic
- Non-learning
- Advisory-safe
- Regression-guarded

---

## Daily Operator Checklist (≤5 minutes)

### 1. Confirm Assessments Ran
- Check logs for successful `batchDeepAssessV4` execution
- Confirm at least one `/runs/{runId}` entry exists for today

### 2. Confirm No Errors
- Firebase Functions logs:
  - No repeated errors
  - No unhandled exceptions
  - No timeouts

### 3. Confirm Drift Logging
- Verify `/runs/{runId}` documents contain:
  - baseRate
  - delta
  - finalProb
  - confidence
  - evidenceCount
  - tierCounts
  - advisoryBands
  - ragStats

### 4. Confirm No Canonical Path Writes
- No writes to:
  - `osint_packets/*`
  - `articles_by_region/*`
- Only derived paths updated

---

## Daily Metrics Check

Expected path:
- `/metrics/daily/{date}`

Review:
- Mean delta (should be stable)
- % |delta| ≥ 7 (should be rare)
- Confidence distribution (high confidence should be uncommon)
- Advisory mention rates (low frequency)

---

## Incident Response

### If deltas become aggressive
1. Disable RAG:
RAG_ENABLED=false

2. Re-run one probe + one assessment
3. Compare outputs
4. If unchanged → advisory safe
5. If changed → halt batch runs and inspect gating

---

### If confidence inflates
1. Check evidence counts
2. Check tier distribution
3. Confirm advisory text is not cited causally
4. Run regression suite

---

## Kill Switches

| Feature | Flag |
|------|------|
| RAG | RAG_ENABLED=false |
| Novelty | OSINT_NOVELTY_ADVISORY_ENABLED=false |
| Cohesion | OSINT_COHESION_ADVISORY_ENABLED=false |
| Diversity | OSINT_SOURCE_DIVERSITY_ADVISORY_ENABLED=false |

---

## Weekly Operator Tasks

- Review Brier score summaries
- Review calibration buckets
- Spot-check 2–3 assessments manually
- Confirm replay determinism matches live runs

---

## Definition of “Healthy”

- Stable delta distribution
- Confidence aligned with delta bands
- No advisory-driven probability changes
- No unexplained drift

If healthy → **do nothing**.