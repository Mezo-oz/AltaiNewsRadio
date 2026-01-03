# Precursor Evidence Tier System

## Overview

The Precursor Evidence Tier system adds a formal evidence classification layer to the Altai Intelligence Engine (AIE). It enables early-stage assessments using indirect/precursor signals from Telegram OSINT and curated news without compromising epistemic safety.

### The Problem It Solves

Previously, AIE treated OSINT as "valid only if it's explicit evidence for this exact market." This made the system silent until confirmation-level signals appeared, missing valuable early warning opportunities.

### The Solution

Precursor Tier adds a formal middle layer:

| Evidence Level | Action |
|---------------|--------|
| **No evidence** | ABSTAIN |
| **Only precursor evidence** | ASSESS, but bounded + low-confidence |
| **Confirmed evidence** | Normal assessment |

This provides useful early warning without hallucinating probabilities.

---

## Evidence Tiers

### NONE (T0)
- No recent relevant packets
- Only stale/general content
- **Action:** ABSTAIN with code `NO_RELEVANT_SIGNALS`

### PRECURSOR_ONLY (T1)
- Weak, indirect, early indicators
- Rhetoric shifts, info ops, posture hints, diplomatic tone shifts
- **Action:** Bounded assessment with forced `low` confidence

### CONFIRMATORY (T2)
- Concrete actions or verified events
- Talks announced, terms leaked, troop movements confirmed, signed agreements
- **Action:** Normal assessment flow

### TERMINAL (T3)
- Outcome known (market resolved/expired)
- **Action:** Handled by Temporal Gate + Finalization (existing)

---

## Architecture Integration

```
┌─────────────────────────────────────┐
│     Temporal Validity Gate          │  ← Existing
│     (void/resolve past markets)     │
└─────────────────┬───────────────────┘
                  ▼
┌─────────────────────────────────────┐
│   Pre-Assessment Abstention Gate    │  ← Existing  
│   (min articles, words, sources)    │
└─────────────────┬───────────────────┘
                  ▼
┌─────────────────────────────────────┐
│     Precursor Evidence Gate         │  ← NEW
│                                     │
│  ├─ NONE → ABSTAIN                  │
│  ├─ PRECURSOR_ONLY → bounded mode   │
│  └─ CONFIRMATORY → normal mode      │
└─────────────────┬───────────────────┘
                  ▼
┌─────────────────────────────────────┐
│     Belief-layer LLM (Gemini Pro)   │
│     (probability computation)       │
└─────────────────┬───────────────────┘
                  ▼
┌─────────────────────────────────────┐
│   Epistemic Guardrails + Decay      │  ← Existing
└─────────────────┬───────────────────┘
                  ▼
┌─────────────────────────────────────┐
│   Precursor Constraint Enforcement  │  ← NEW (if PRECURSOR_ONLY)
│   (bounds, confidence=low, pricing) │
└─────────────────┬───────────────────┘
                  ▼
┌─────────────────────────────────────┐
│     Firebase Write + Audit          │
└─────────────────────────────────────┘
```

---

## Precursor Signal Types

| Type | Description | Example |
|------|-------------|---------|
| `RHETORIC_SHIFT` | Tone change from key actors | "open to talks", "willing to negotiate" |
| `INFO_OPS` | Disinformation/framing campaign | "fake ceasefire", "propaganda campaign" |
| `DIPLOMATIC_POSTURE` | Mediator engagement, backchannels | "envoy", "peace initiative", "shuttle diplomacy" |
| `FORCE_POSTURE_HINT` | Indirect military indicators | "troop movements", "exercises near border" |
| `ECONOMIC_PRESSURE` | Sanctions rhetoric, leverage | "war economy", "sanctions anticipation" |
| `ELITE_SIGNAL` | Reshuffles, resignations (unconfirmed) | "defection", "purge", "inner circle changes" |
| `PUBLIC_OPINION` | Protests, polling, domestic pressure | "war fatigue", "peace protests" |
| `THIRD_PARTY_SIGNAL` | UN/OSCE/major power engagement | "UN proposal", "China peace plan" |
| `NEGATIVE_EVIDENCE` | Absence of expected signals | "no progress", "talks stalled" |
| `STRUCTURAL_DIPLOMATIC_CONTEXT` | **DERIVED**: Aggregated diplomatic context | (auto-generated from contributing signals) |

### Derived Signal: STRUCTURAL_DIPLOMATIC_CONTEXT

This is a **derived signal type** created by Contextual Precursor Aggregation (CPA) for long-horizon structural markets (e.g., "ceasefire-before-2027").

**Eligibility Requirements:**
- Market horizon ≥ 6 months
- Market class is `ceasefire`, `peace_process`, or `negotiated_settlement`
- At least 3 distinct contributing signal types within 7 days
- At least 2 distinct sources

**Contributing Signal Types:**
- `DIPLOMATIC_POSTURE`
- `THIRD_PARTY_SIGNAL`
- `NEGATIVE_EVIDENCE`
- `PUBLIC_OPINION`

**Invariants:**
- Strength is **ALWAYS WEAK** (never MODERATE or STRONG)
- Cannot exist alone
- Cannot be the deciding signal for tier upgrade
- Cannot override explicit precursor signals
- Max 25% contribution to total net score

**Purpose:**
> This does not predict peace. It acknowledges that peace is being attempted.

### Signal Properties

Each signal includes:
- **direction**: `UP` or `DOWN` (toward YES probability)
- **strength**: `WEAK`, `MODERATE`, or `STRONG`
- **credibility**: 0-1 score based on source quality
- **timestamp**: When signal was observed
- **sourceIds**: Canonical source identifiers
- **excerpt**: First ~200 chars of source text
- **url**: Link to original source

---

## Probability Bounds

### Default Bounds by Market Class

| Market Class | Min | Max | Reason |
|-------------|-----|-----|--------|
| **DEFAULT** | 35% | 65% | Conservative default, near 50% |
| **military_escalation** | 1% | 25% | Kinetic escalation requires confirmatory evidence |
| **ceasefire** | 30% | 60% | Bounded until formal talks confirmed |
| **leadership_change** | 15% | 45% | Bounded until concrete evidence of instability |
| **territorial_control** | 5% | 30% | Territorial changes require confirmed action |
| **great_power_conflict** | 1% | 15% | Extremely constrained - precursor insufficient |

### Bound Enforcement

If `evidenceTier = PRECURSOR_ONLY`:
1. Raw probability is computed by belief-layer LLM
2. Probability is clamped to `[min, max]` bounds
3. Confidence is forced to `low`
4. Pricing forced to `SPECULATIVE` (no UNDERPRICED/OVERPRICED)

---

## Recency Windows

| Window | Duration | Purpose |
|--------|----------|---------|
| **Confirmatory** | 72 hours | Packets must be this fresh for T2 signals |
| **Precursor** | 7 days (168 hours) | Packets can be older for T1 signals |
| **Decay Half-Life** | 48 hours | Recency weight decay for scoring |

**Recency Weight Buckets:**
| Age | Weight |
|-----|--------|
| < 24h | 1.0 |
| 24-72h | 0.7 |
| 72-168h | 0.4 |
| > 168h | 0.2 (stale) |

---

## Source Diversity Requirements

**PRECURSOR_ONLY requires:**
- ≥ 2 distinct sources, OR
- 1 source with credibility ≥ 0.80

**Per-Source Contribution Cap:**
- No single source can contribute > 40% of net score
- Prevents Telegram spam domination

**Minimum Thresholds:**
| Threshold | Value |
|-----------|-------|
| Min signals | 2 |
| Min avg credibility | 0.45 |
| Min net score magnitude | 0.80 |

---

## NEGATIVE_EVIDENCE Constraints

Absence-of-evidence is dangerous and must be conservative:

1. **Max strength:** MODERATE (never STRONG)
2. **Cannot produce T1 alone:** Must have non-negative signals
3. **Max score contribution:** 30% of total score

---

## Invariants (Non-Negotiable)

### PRECURSOR_ONLY Assessments MUST:

1. ✅ Have `confidence = 'low'`
2. ✅ Have probability within bounds `[min, max]`
3. ✅ Have `pricing.signal = 'SPECULATIVE'`
4. ✅ Include `precursor` block with signals used
5. ✅ Include `upgradeConditions` (what would confirm)
6. ✅ Include `invalidationConditions` (what would invalidate)

### PRECURSOR_ONLY Assessments MUST NOT:

1. ❌ Claim `medium` or `high` confidence
2. ❌ Exceed hard probability caps
3. ❌ Claim `UNDERPRICED` or `OVERPRICED` definitively
4. ❌ Omit precursor audit trail

---

## Output Schema

### Assessment Response with Precursor Block

```json
{
  "success": true,
  "marketId": "russia-ukraine-ceasefire-q1-2026",
  "region": "ukraine",
  "assessment": {
    "probability": 32,
    "dominantOutcome": "NO",
    "confidence": "low",
    "bluf": "Early diplomatic signals suggest...",
    "delta": 7,
    "version": "v4.4"
  },
  "pricing": {
    "signal": "SPECULATIVE",
    "explanation": "Precursor-only assessment: ...",
    "isMaterialDivergence": false
  },
  "evidenceTier": "PRECURSOR_ONLY",
  "precursor": {
    "enabled": true,
    "signalsUsed": [
      {
        "type": "DIPLOMATIC_POSTURE",
        "direction": "UP",
        "strength": "MODERATE",
        "credibility": 0.72,
        "sourceIds": ["reuters:abc123", "telegram:war_monitor"],
        "timestamp": 1767217442000,
        "excerpt": "Turkish mediators reportedly in contact with both sides...",
        "url": "https://..."
      }
    ],
    "summary": {
      "netDirection": "UP",
      "netStrength": "MODERATE",
      "confidence": "low",
      "signalCount": 3,
      "countByType": {
        "DIPLOMATIC_POSTURE": 2,
        "RHETORIC_SHIFT": 1
      },
      "avgCredibility": 0.68
    },
    "bounds": {
      "min": 0.10,
      "max": 0.55,
      "reason": "Ceasefire markets bounded until formal talks confirmed",
      "marketClass": "ceasefire"
    },
    "upgradeConditions": [
      "Official announcement of negotiations or talks",
      "UN/OSCE/major power official involvement confirmed"
    ],
    "invalidationConditions": [
      "Renewed escalatory rhetoric or actions",
      "Breakdown of diplomatic channels",
      "Passage of time without confirmatory follow-up"
    ]
  }
}
```

### NONE Tier Abstention Response

```json
{
  "success": false,
  "status": "ABSTAINED",
  "marketId": "obscure-market-123",
  "region": "global",
  "abstentionCode": "NO_RELEVANT_SIGNALS",
  "reason": "No relevant precursor or confirmatory signals found",
  "evidenceTier": "NONE",
  "_note": "Assessment blocked at precursor gate due to insufficient evidence signals"
}
```

---

## Signal Extraction Pipeline

### Inputs
- Telegram packets (raw text + metadata)
- Curated news packets
- Valyu outputs (clusters, stance labels, narrative vectors) - optional

### Process

1. **Signal Classification** - Determine domain + relevance
2. **Precursor Extraction** - Deterministic patterns + optional LLM labeling
3. **Market Mapping** - Map signals to market classes
4. **Evidence Tier Decision** - NONE / PRECURSOR_ONLY / CONFIRMATORY

### Pattern Matching

#### Confirmatory Patterns (examples)
```
ceasefire: "ceasefire announced", "peace deal signed", "truce declared"
military_escalation: "troops mobilized", "invasion launched", "strikes confirmed"
leadership_change: "resigned", "coup confirmed", "new leader appointed"
```

#### Precursor Patterns (examples)
```
ceasefire.DIPLOMATIC_POSTURE: "mediator", "backchannel", "peace initiative"
ceasefire.RHETORIC_SHIFT: "open to talks", "de-escalation", "ready for compromise"
military_escalation.FORCE_POSTURE_HINT: "troop movements", "exercises near border"
```

---

## Source Credibility Scoring

| Tier | Score | Sources |
|------|-------|---------|
| **HIGH** | 0.9 | Reuters, AP, AFP, BBC, CNN, NYT, WaPo, ISW, Pentagon, NATO |
| **MEDIUM** | 0.7 | Kyiv Independent, Meduza, Al Jazeera, FT, Economist, Politico |
| **LOW** | 0.4 | Telegram, Twitter/X, Reddit |
| **UNKNOWN** | 0.3 | Unrecognized sources |

---

## Diagnostic Endpoint

### `POST /diagPrecursorTier`

Test precursor tier classification without running a full assessment.

#### Request
```json
{
  "region": "russia",
  "marketId": "putin-out-before-2027"
}
```

#### Response
```json
{
  "success": true,
  "marketId": "putin-out-before-2027",
  "region": "russia",
  "marketQuestion": "Will Putin be out of power before 2027?",
  "marketClass": "leadership_change",
  "tier": "PRECURSOR_ONLY",
  "canProceed": true,
  "reason": "2 credible precursor signal(s) found",
  "bounds": {
    "min": 0.05,
    "max": 0.45,
    "reason": "Leadership change bounded until concrete evidence"
  },
  "signalCount": 2,
  "topSignals": [
    {
      "type": "ELITE_SIGNAL",
      "direction": "UP",
      "strength": "WEAK",
      "credibility": 0.65,
      "excerpt": "Reports of security service tensions..."
    }
  ],
  "summary": {
    "netDirection": "UP",
    "netStrength": "WEAK",
    "confidence": "low"
  },
  "contextStats": {
    "articles": 12,
    "words": 4500,
    "sources": ["reuters", "meduza", "telegram"]
  }
}
```

---

## File Structure

```
functions/src/modules/precursor/
├── types.ts                    # Type definitions, patterns, default bounds
├── extract-precursor-signals.ts # Signal extraction from OSINT packets
├── precursor-gate.ts           # Evidence tier evaluation gate
├── precursor-bounds.ts         # Probability bounds enforcement
├── diag-precursor-tier.ts      # Diagnostic endpoint
└── index.ts                    # Module exports
```

---

## Audit Logging

Every assessment includes:

```json
{
  "marketId": "...",
  "region": "...",
  "evidenceTier": "PRECURSOR_ONLY",
  "precursor": {
    "signalCount": 3,
    "topSignalTypes": ["DIPLOMATIC_POSTURE", "RHETORIC_SHIFT"],
    "avgCredibility": 0.68,
    "bounds": {...}
  }
}
```

Stored at: `/system/audit/precursor/{region}/{marketId}/{timestamp}`

---

## Safety Rules (Non-Negotiable)

1. **Precursor-only assessments cannot exceed hard caps**
2. **Precursor-only assessments cannot be "high confidence"**
3. **If no recent packets → ABSTAIN**
4. **If only unknown sources → ABSTAIN**
5. **Always log which precursor signals fired and why**
6. **Never enable learning or calibration on precursor signals**

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-01-02 | Initial implementation |
| 1.1 | 2026-01-02 | Added shadow statistics, conflict handling, tighter bounds |

---

## Critical Clarifications

### Probability Units (INVARIANT)

**All probabilities stored internally are floats in `[0,1]`.**

- Storage: 0.32 (not 32)
- Bounds: min=0.35, max=0.65
- UI formats to percentage for display only
- Never mix 0-100 with 0-1 in the same context

### LLM Advisory-Only (INVARIANT)

**LLM-assisted labeling is advisory-only and cannot introduce or upgrade precursor signals.**

LLM classification MAY:
- Add metadata tags
- Suggest candidate signal types

LLM classification MUST NOT:
- Create signals
- Affect strength
- Affect credibility
- Affect tier eligibility

### Conflict Handling (UP + DOWN Signals)

When strong UP and DOWN precursor signals coexist (common in INFO_OPS battles):

1. Net strength is forced to `WEAK`
2. Probability biases toward midpoint of bounds
3. Min imbalance ratio: 0.6 (netScore / totalScore)

### Confirmatory Override (INVARIANT)

**If confirmatory evidence exists, precursor bounds and constraints are NOT applied, even if precursor signals are also present.**

Confirmatory tier is absolute.

---

## Shadow Statistics

### Overview

Shadow statistics are **observational only**. They log sufficient data for future offline analysis of precursor effectiveness without affecting any runtime behavior.

```
╔═══════════════════════════════════════════════════════════════════════════╗
║  Shadow statistics are observational only. Any code that reads from       ║
║  shadow namespaces during assessment execution is a CRITICAL BUG.         ║
╚═══════════════════════════════════════════════════════════════════════════╝
```

**Mental Model:** "If shadow stats were silently deleted tomorrow, the system would behave exactly the same."

### Storage Paths (Append-Only)

| Path | Purpose |
|------|---------|
| `/system/shadow/precursor/{region}/{marketId}/{runId}` | Per-assessment snapshots |
| `/system/shadow/tiers/{region}/{marketId}/{transitionId}` | Tier transition events |
| `/system/shadow/outcomes/{region}/{marketId}` | Outcome reconciliation |

### What Gets Logged

**1. Precursor Snapshot (per assessment)**
```json
{
  "marketId": "...",
  "region": "...",
  "timestamp": "...",
  "runId": "...",
  "evidenceTier": "PRECURSOR_ONLY",
  "marketClass": "ceasefire",
  "signalStats": {
    "signalCount": 3,
    "signalTypes": { "DIPLOMATIC_POSTURE": 2 },
    "avgCredibility": 0.68,
    "netScore": 1.1,
    "distinctSources": 3
  },
  "bounds": { "min": 0.30, "max": 0.60 },
  "assessment": { "probability": 0.32, "confidence": "low" }
}
```

**2. Tier Transition (state changes only)**
```json
{
  "marketId": "...",
  "fromTier": "PRECURSOR_ONLY",
  "toTier": "CONFIRMATORY",
  "deltaHours": 96,
  "trigger": "confirmatory_pattern_match"
}
```

**3. Outcome Reconciliation (terminal only)**
```json
{
  "marketId": "...",
  "finalOutcome": "YES",
  "lastTierBeforeResolution": "PRECURSOR_ONLY",
  "lastProbability": 0.41,
  "daysBeforeResolution": 12
}
```

### What is NOT Logged

- Raw text content
- LLM outputs
- Packet contents
- Anything that could identify sources

### Enable/Disable

```typescript
// In shadow-stats.ts
export const SHADOW_STATS_ENABLED = true;  // Set false to disable
```

### When Shadow Stats are Written

Order must be:
1. Assessment computation complete
2. Assessment written to Firebase
3. Audit written
4. **Shadow statistics written** ← Last step only

---

## Related Documentation

- [Epistemic Guardrails](./EPISTEMIC_GUARDRAILS.md)
- [Temporal Validity Guard](./TEMPORAL_VALIDITY_GUARD.md)
- [Pre-Assessment Abstention Gate](./PRE_ASSESSMENT_ABSTENTION.md)
- [Belief Layer Model Enforcement](./BELIEF_LAYER_ENFORCEMENT.md)

---

## Data Hygiene Utilities

### Source Normalization

The system uses `resolvePacketSource()` to resolve source identifiers from multiple packet fields:

**Resolution Priority:**
1. `sourceId` - explicit identifier
2. `publisher` - publication name
3. `channelId` - Telegram channel ID
4. `channel` - Telegram channel name
5. `source` - existing source field

**Canonical Registry:**
Sources are normalized against `SOURCE_REGISTRY` which maps known variants to canonical names:
- `"institute for the study of war"` → `"isw"`
- `"associated press"` → `"ap"`
- `"al jazeera"` → `"aljazeera"`
- etc.

**Usage:**
```typescript
import { resolvePacketSource } from './precursor/types';

const source = resolvePacketSource(packet);  // Returns canonical source ID
```

### Resolution Timestamp Requirements

For CPA eligibility, markets must have a valid `endDate` or `deadline` field:

**Required for CPA:**
- Market classes: `ceasefire`, `peace_process`, `negotiated_settlement`, `leadership_change`
- Horizon must be ≥6 months (4320 hours)

**Field Priority:**
1. `endDate` (ISO 8601 string)
2. `deadline` (ISO 8601 string)

**Example:**
```json
{
  "marketId": "russia-x-ukraine-ceasefire-before-2027",
  "endDate": "2027-01-01T00:00:00Z"
}
```

### Version

- v1.2: Added source normalization and timestamp hygiene
