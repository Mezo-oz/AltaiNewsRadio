# Automation, Operations, and Learning Plan

## Scope

This document defines:
1. What is automated today (Tier-1)
2. What remains human-controlled
3. How Tier-2 and Tier-3 will be introduced safely

---

## Tier-1: Fully Automated (Current)

### CI/CD Automation
On every commit / PR:
- Unit tests (advisory signals, Brier, drift)
- Integration tests (replay, outcome store)
- Regression tests (advisory ON/OFF invariance)
- RAG invariance tests (delta/confidence unchanged)

**Rule:** Any failure blocks deployment.

---

### Daily Operations Automation

#### Batch Assessments
- Frequency: once per day (01:00 UTC)
- Endpoint: `batchDeepAssessV4`
- Caps enforced by gating logic

#### Drift Monitoring
Each assessment writes:
- `/runs/{runId}`

Daily aggregation writes:
- `/metrics/daily/{date}`

Metrics include:
- runCount
- meanDelta
- confidence distribution
- advisory mention rates
- RAG stats

---

### Ingestion Automation (Pi)

- MTProto relay runs continuously
- Scheduled fetch every 10–15 minutes
- Heartbeat written to Firebase
- Alert if:
  - No snapshots in >30 min
- Automatic service restart enabled

---

## Tier-1: Human-in-the-Loop (By Design)

These are intentionally **not automated**:
- Base rate changes
- Threshold tuning
- Evidence promotion from RAG
- Confidence policy changes

Tier-1 systems observe; they do not adapt.

---

## Tier-2: Shadow Learning (Planned)

### What Tier-2 Can Do
- Analyze replay + outcomes
- Compute calibration errors
- Propose parameter adjustments

### What Tier-2 Cannot Do
- Apply changes automatically
- Modify live behavior

### Outputs
- `/learning_suggestions/{date}`:
  - suggested base rate deltas
  - justification
  - impacted markets
  - expected effect

Human approval required.

---

## Tier-3: Controlled Auto-Tuning (Future)

Tier-3 is disabled until:
- ≥200 resolved markets
- Stable calibration curves
- ≥30 days of Tier-2 review
- No recent drift incidents

### Constraints
- Small bounded adjustments only
- Versioned parameter sets
- Shadow deployment first
- Immediate rollback available

---

## Guiding Principles

- Canonical data is immutable
- Derived data is rebuildable
- Advisory signals never override belief
- Learning follows observation
- Automation enforces discipline, not speed

> “The system must understand itself before it changes itself.”
