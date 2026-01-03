# AIE V1 Hardening Implementation

> **Version:** 1.2  
> **Date:** January 2, 2026  
> **Status:** Complete (Stabilized)

---

## Executive Summary

This document describes the hardening features implemented for the Altai Intelligence Engine (AIE) V1 launch. All features are designed around three core principles:

1. **Fail closed** — Ambiguity or errors result in rejection, not silent fallback
2. **Log explicitly** — All decisions, discards, and blocks are audited
3. **No learning** — Zero ML, zero weight updates, zero auto-calibration

### Stabilization (v1.2)

The v1.2 release includes a stabilization pass that:
- Eliminates circular dependencies in `hardening/index.ts`
- Extracts pipeline logic into dedicated files (`run-pre-checks.ts`, `run-post-checks.ts`)
- Adds defensive guards for undefined data throughout
- Ensures Firebase Functions can compile and deploy reliably
- Creates a shared `types.ts` for canonical type definitions

---

## Table of Contents

1. [Temporal Reality Gate](#1-temporal-reality-gate)
2. [Model Role Enforcement](#2-model-role-enforcement)
3. [Deterministic Signal Classification](#3-deterministic-signal-classification)
4. [Canonical Source Identity](#4-canonical-source-identity)
5. [Indicator Saturation Tracking](#5-indicator-saturation-tracking)
6. [Explicit Negative Indicators](#6-explicit-negative-indicators)
7. [Assessment Abstention](#7-assessment-abstention)
8. [Narrative ↔ Probability Consistency](#8-narrative--probability-consistency)
9. [Probability Snapshot Diffing](#9-probability-snapshot-diffing)
10. [Learning Scaffold](#10-learning-scaffold)
11. [Market Ontology & Classification](#11-market-ontology--classification)
12. [Cross-Market Consistency](#12-cross-market-consistency)
13. [Relative Coverage](#13-relative-coverage)
14. [Pipeline Integration](#14-pipeline-integration)
15. [File Manifest](#15-file-manifest)

---

## 1. Temporal Reality Gate

**File:** `functions/src/modules/temporal-validity-guard.ts`

### Purpose
Pre-LLM hard veto that prevents assessment of markets whose outcome window has passed.

### Behavior

```typescript
import { checkTemporalValidity } from './modules/temporal-validity-guard';

const result = checkTemporalValidity(market);

if (!result.canProceed) {
  // Market is VOIDED
  // result.forcedProbability = 0 or 100
  // result.forcedStatus = 'VOIDED'
  // DO NOT call LLM
}
```

### Detection Methods

| Method | Trigger | Result |
|--------|---------|--------|
| `endDate` field | `endDate < now` | `status: 'VOIDED'` |
| Question text parsing | Year reference in past (e.g., "in 2024") | `status: 'VOIDED'` |

### Return Shape

```typescript
interface TemporalGuardResult {
  status: 'VALID' | 'VOIDED';
  canProceed: boolean;
  forcedProbability?: 0 | 100;
  forcedStatus?: 'VOIDED';
  reason?: string;
  suggestedResolution?: {
    probability: 0 | 100;
    resolutionReason: string;
  };
}
```

### Invariants
- ✅ Runs BEFORE any LLM invocation
- ✅ Probability forced to 0 or 1 for expired markets
- ✅ Status set to `VOIDED`
- ✅ LLM is never called for expired markets

---

## 2. Model Role Enforcement

**File:** `functions/src/modules/belief-layer-model-enforcement.ts`

### Purpose
Enforce hard model role assertions. Only approved models may compute probabilities.

### Model Tiers

| Tier | Models | Allowed Operations |
|------|--------|-------------------|
| `BELIEF_LAYER` | `gemini-2.5-pro`, `gemini-2.0-pro`, `gemini-pro`, `gemini-1.5-pro` | Probability computation |
| `SYNTHESIS_LAYER` | `gemini-2.5-flash`, `gemini-2.0-flash`, `gemini-flash` | Narrative generation only |
| `BLOCKED` | `gpt-4`, `gpt-4o`, `gpt-3.5-turbo`, all OpenAI models | ❌ Cannot be used |

### Usage

```typescript
import { requireBeliefLayerModel, ModelEnforcementError } from './modules/belief-layer-model-enforcement';

try {
  requireBeliefLayerModel(modelId, 'assessment_phase_1');
  // Proceed with assessment
} catch (e) {
  if (e instanceof ModelEnforcementError) {
    // Log and abort — do NOT fall back
  }
}
```

### Invariants
- ✅ Throws `ModelEnforcementError` if wrong model used
- ✅ No silent fallback
- ✅ All usage logged via `logBeliefLayerUsage()`

---

## 3. Deterministic Signal Classification

**File:** `functions/src/modules/hardening/signal-classifier.ts`

### Purpose
Pre-LLM signal classifier using keyword rules, regex, and source metadata. **No ML, no embeddings.**

### Classification Output

```typescript
interface SignalClassification {
  relevance: 'HIGH' | 'MED' | 'LOW' | 'NONE';
  domain: 'military' | 'political' | 'economic' | 'humanitarian' | 'noise';
  discardReason?: string;
  discardCode?: DiscardReasonCode;
  confidence: number;
  matchedPatterns: string[];
}
```

### Discard Reason Codes

| Code | Description |
|------|-------------|
| `NO_GEOPOLITICAL_CONTENT` | No relevant keywords detected |
| `STALE_CONTENT` | Content older than 7 days |
| `CONTENT_TOO_SHORT` | Less than 20 characters |
| `SOURCE_BLOCKED` | Source is on blocklist |
| `SOCIAL_MEDIA_NOISE` | Matches noise patterns (ads, memes, etc.) |
| `SPAM_DETECTED` | Spam indicators present |

### Usage

```typescript
import { classifySignal, filterSignals } from './modules/hardening/signal-classifier';

const classification = classifySignal(packet);

if (classification.relevance === 'NONE') {
  // Signal is discarded — logged automatically
  return;
}

// Or filter a batch:
const processableSignals = filterSignals(allSignals);
```

### Invariants
- ✅ Uses only keyword regex and source metadata
- ✅ All discards logged with reason codes
- ✅ No ML, no embeddings, no learning

---

## 4. Canonical Source Identity

**File:** `functions/src/modules/hardening/source-identity.ts`

### Purpose
Ensure every signal resolves to a canonical `sourceId`. Missing source = fail closed.

### Canonical Format

```
{type}:{identifier}
```

**Examples:**
- `telegram:rybar`
- `news:reuters`
- `thinktank:isw`
- `gov:mod_ukraine`

### Source Registry

The module includes a built-in registry of known sources with metadata:

```typescript
interface CanonicalSource {
  sourceId: string;           // e.g., "telegram:rybar"
  type: SourceType;           // telegram, news, thinktank, gov, etc.
  identifier: string;
  displayName: string;
  reliability: number;        // 0-1
  bias?: 'pro_russia' | 'pro_ukraine' | 'pro_west' | 'neutral';
  verified: boolean;
}
```

### Usage

```typescript
import { resolveSource, requireCanonicalSource } from './modules/hardening/source-identity';

// Soft check
const result = resolveSource(rawSource);
if (!result.success) {
  // Handle missing source
}

// Hard check (throws)
const source = requireCanonicalSource(packet);
```

### Invariants
- ✅ Missing source = fail closed
- ✅ All resolutions logged
- ✅ Unknown sources get `verified: false`

---

## 5. Indicator Saturation Tracking

**File:** `functions/src/modules/hardening/indicator-saturation.ts`

### Purpose
Track how often indicators fire to identify saturation. **Descriptive only — no auto-weighting.**

### Saturation Levels

| Level | Meaning |
|-------|---------|
| `LOW` | Firing less than 50% of baseline expectation |
| `MED` | Firing at 50-150% of baseline |
| `HIGH` | Firing more than 150% of baseline |

### Usage

```typescript
import { recordObservation, getIndicatorSaturation } from './modules/hardening/indicator-saturation';

// Record when an indicator fires
recordObservation({
  indicatorId: 'military_troop_movement',
  observedAt: Date.now(),
  value: 'Large convoy spotted',
  source: 'telegram:rybar'
});

// Get saturation metadata
const saturation = getIndicatorSaturation('military_troop_movement');
// {
//   recentObservations: 12,
//   baselineExpectation: 5,
//   saturationLevel: 'HIGH',
//   isAnomalous: true
// }
```

### Invariants
- ✅ **DESCRIPTIVE ONLY** — does not modify probabilities
- ✅ Does not auto-weight indicators
- ✅ For human analyst interpretation

---

## 6. Explicit Negative Indicators

**File:** `functions/src/modules/hardening/assessment-outcome.ts`

### Purpose
Require assessments to surface what DIDN'T happen. Prevents probability inversion.

### Negative Indicator Templates

The module includes domain-specific negative indicators:

**Leadership Change:**
- No elite defections
- No security service reshuffle
- No emergency succession signals
- No capital flight indicators

**Military Operation:**
- No troop concentration
- No logistics surge
- No communications blackout
- No evacuation warnings

**Ceasefire:**
- No back-channel contacts
- No de-escalation gestures
- No mediator engagement

### Usage

```typescript
import { getNegativeIndicatorsForMarket, formatNegativeIndicators } from './modules/hardening/assessment-outcome';

const negativeIndicators = getNegativeIndicatorsForMarket(market.question);
// [
//   { indicator: 'No elite defections', significance: 'high', ... },
//   { indicator: 'No security reshuffle', significance: 'high', ... }
// ]

const formatted = formatNegativeIndicators(negativeIndicators);
// "🔴 No elite defections
//     └─ No reported defections from inner circle
//     └─ Expected if: Regime instability increasing"
```

---

## 7. Assessment Abstention

**File:** `functions/src/modules/hardening/assessment-outcome.ts`

### Purpose
Standardize assessment outcomes. Abstention is valid — no forced probabilities.

### Outcome Types

```typescript
type AssessmentStatus = 'ASSESSED' | 'ABSTAINED';

interface AssessmentOutcome {
  status: AssessmentStatus;
  probability?: number;        // Only if ASSESSED
  confidence?: 'low' | 'medium' | 'high';
  reason?: string;             // Only if ABSTAINED
  abstentionCode?: AbstentionReason;
  negativeSignals: NegativeIndicator[];
}
```

### Abstention Reasons

| Code | Trigger |
|------|---------|
| `INSUFFICIENT_EVIDENCE` | Less than 3 evidence items |
| `SOURCE_QUALITY_TOO_LOW` | Average reliability < 40% |
| `CONFLICTING_SIGNALS` | >50% of signals conflict |
| `MODEL_UNCERTAINTY_TOO_HIGH` | Model confidence < 30% |
| `TEMPORAL_AMBIGUITY` | Unclear time horizon |
| `DOMAIN_OUTSIDE_SCOPE` | Market type not supported |

### Usage

```typescript
import { shouldAbstain, createAbstainedOutcome, createAssessedOutcome } from './modules/hardening/assessment-outcome';

const abstainCheck = shouldAbstain(evidenceCount, avgReliability, conflictRatio, modelConfidence);

if (abstainCheck.shouldAbstain) {
  return createAbstainedOutcome(
    abstainCheck.explanation,
    abstainCheck.reason,
    negativeIndicators
  );
}

return createAssessedOutcome(probability, confidence, negativeIndicators, positiveSignals);
```

### Invariants
- ✅ No forced probabilities
- ✅ All outcomes validated via `validateAssessmentOutcome()`

---

## 8. Narrative ↔ Probability Consistency

**File:** `functions/src/modules/hardening/narrative-consistency.ts`

### Purpose
Post-assessment sanity check. If narrative says "unlikely" but probability > 50%, flag it. **Does NOT auto-fix.**

### Language Pattern Detection

| Language | Implied Probability |
|----------|---------------------|
| "unlikely", "improbable" | 10-35% |
| "very unlikely" | 2-15% |
| "possible", "may" | 25-55% |
| "likely", "expected" | 60-85% |
| "almost certain" | 85-98% |

### Severity Levels

| Severity | Condition |
|----------|-----------|
| `critical` | Probability inverted (e.g., "unlikely" + 70%) |
| `high` | Large distance (>30pp) with high confidence |
| `medium` | Moderate distance (>20pp) |
| `low` | Minor inconsistency |

### Usage

```typescript
import { checkNarrativeProbabilityConsistency, requireNarrativeProbabilityConsistency } from './modules/hardening/narrative-consistency';

// Soft check
const result = checkNarrativeProbabilityConsistency(narrative, probability);
if (result.shouldBlock) {
  // Flag for review — DO NOT auto-fix
}

// Hard check (throws on critical/high severity)
requireNarrativeProbabilityConsistency(narrative, probability);
```

### Invariants
- ✅ **DOES NOT auto-fix**
- ✅ Fails and logs on critical inconsistency
- ✅ Human review required for flagged assessments

---

## 9. Probability Snapshot Diffing

**File:** `functions/src/modules/hardening/snapshot-diffing.ts`

### Purpose
Track probability changes between snapshots for audit trail. **Does not affect scoring or learning.**

### Diff Output

```typescript
interface SnapshotDiff {
  previousProbability: number;
  currentProbability: number;
  delta: number;
  absoluteDelta: number;
  direction: 'up' | 'down' | 'unchanged';
  changeReason: string;
  changeMagnitude: 'trivial' | 'minor' | 'moderate' | 'major' | 'extreme';
}
```

### Change Magnitude Thresholds

| Magnitude | Delta |
|-----------|-------|
| `trivial` | < 2pp |
| `minor` | 2-5pp |
| `moderate` | 5-10pp |
| `major` | 10-20pp |
| `extreme` | > 20pp |

### Usage

```typescript
import { computeSnapshotDiff, storeDiffAuditRecord, formatDiffTimeline } from './modules/hardening/snapshot-diffing';

const diff = computeSnapshotDiff(previousSnapshot, currentSnapshot, 'New intel from ISW');
storeDiffAuditRecord(diff, ['routine_update']);

// Get history
const timeline = formatDiffTimeline(getMarketDiffHistory(marketId));
```

### Invariants
- ✅ **AUDIT ONLY** — does not affect scoring
- ✅ Does not enable learning
- ✅ All diffs stored with timestamps

---

## 10. Learning Scaffold

**File:** `functions/src/modules/hardening/learning-scaffold.ts`

### Purpose
Metadata fields ONLY for future learning capabilities. **All learning is DISABLED.**

### Hard-Coded Invariant

```typescript
const LEARNING_ENABLED: boolean = false as const;

export function isLearningEnabled(): boolean {
  return LEARNING_ENABLED;  // ALWAYS false
}
```

### Metadata Structure

```typescript
interface LearningMetadata {
  learningEnabled: false;           // ALWAYS false
  learningReadinessScore: number;   // 0-100, descriptive only
  readinessFactors: LearningReadinessFactor[];
  implementationTodos: string[];
}
```

### Blocked Operations

All learning operations are no-ops that log the attempt:

```typescript
updateIndicatorWeight(id, weight, reason)     // → { success: false, message: 'Learning is disabled' }
updateSourceReliability(id, reliability, reason)  // → { success: false, message: 'Learning is disabled' }
applyCalibrationAdjustment(id, adjustment, basis) // → { success: false, message: 'Learning is disabled' }
```

### Invariants

| Invariant | Enforced |
|-----------|----------|
| `learningEnabled = false` ALWAYS | ✅ |
| No weight updates | ✅ |
| No auto-calibration | ✅ |
| No reinforcement learning | ✅ |
| No neural networks | ✅ |
| No embedding similarity inference | ✅ |
| No graph DBs | ✅ |

---

## 11. Market Ontology & Classification

**File:** `functions/src/modules/hardening/market-ontology.ts`

### Purpose
Formalize market types into a `MarketClass` enum with deterministic classification based on keyword/regex rules.

### Market Classes

| Class | Description | Example Markets |
|-------|-------------|-----------------|
| `leadership_change` | Regime/leader changes | "Will Putin remain in power?" |
| `military_escalation` | Offensive operations, escalation | "Will Russia launch offensive?" |
| `ceasefire` | Peace deals, truces | "Will there be a ceasefire?" |
| `territorial_control` | Captures, withdrawals | "Will Ukraine retake Crimea?" |
| `sanctions` | Economic sanctions | "Will sanctions be lifted?" |
| `diplomacy` | Treaties, summits | "Will there be a summit?" |
| `economic_shock` | Currency crisis, defaults | "Will the ruble collapse?" |
| `internal_unrest` | Protests, riots | "Will there be mass protests?" |
| `other` | Fallback (rare) | Ambiguous markets |

### Usage

```typescript
import { classifyMarket, MarketClass } from './modules/hardening/market-ontology';

const result = classifyMarket('Will Putin remain in power through 2025?');
// {
//   marketClass: 'leadership_change',
//   confidence: 0.9,
//   matchedRules: ['LEAD_POWER_CHANGE'],
//   timestamp: 1704207600000
// }
```

### Invariants
- ✅ Deterministic keyword/regex rules ONLY
- ✅ No ML, no embeddings
- ✅ Classification stored with assessment for audit

---

## 12. Cross-Market Consistency

**File:** `functions/src/modules/hardening/cross-market-consistency.ts`

### Purpose
Detect contradictions between markets and flag them for review. **AUDIT ONLY — does NOT block publishing.**

### Consistency Rules

| Rule ID | Trigger | Severity |
|---------|---------|----------|
| `RULE_CEASEFIRE_VS_OFFENSIVE` | Ceasefire ≥65% AND escalation ≥65% | `high` |
| `RULE_STABILITY_VS_LEADERSHIP_CHANGE` | Stability ≥75% AND leadership change ≥55% | `medium` |
| `RULE_SANCTIONS_RELIEF_VS_ESCALATION` | Sanctions relief ≥70% AND escalation ≥70% | `medium` |
| `RULE_TERRITORY_OVERCONFIDENCE` | 3+ territorial markets all >75% | `low` |
| `RULE_MUTUAL_EXCLUSION` | Contradictory outcomes both >70% | `critical` |

### Usage

```typescript
import { checkCrossMarketConsistency } from './modules/hardening/cross-market-consistency';

const markets = [
  { id: 'm1', question: '...', marketClass: 'ceasefire', probability: 75, region: 'ukraine' },
  { id: 'm2', question: '...', marketClass: 'military_escalation', probability: 70, region: 'ukraine' }
];

const result = checkCrossMarketConsistency(markets);
// {
//   flags: [{ severity: 'high', ruleId: 'RULE_CEASEFIRE_VS_OFFENSIVE', ... }],
//   marketsChecked: 2,
//   rulesEvaluated: 6
// }
```

### Invariants
- ✅ **AUDIT ONLY** — does NOT block assessments
- ✅ Does NOT modify probabilities
- ✅ Does NOT "resolve" contradictions
- ✅ Just flag + log + show

---

## 13. Relative Coverage

**File:** `functions/src/modules/hardening/relative-coverage.ts`

### Purpose
**PRESENTATION-LAYER** normalization for "Coverage" display. Answers: "How well covered is this market compared to similar events?"

### Coverage Score Formula

```typescript
coverageScore = 
  0.4 * (signalCount / 20) +     // Capped at 20 signals
  0.3 * exp(-recencyHours/72) +  // Exponential decay over 72h
  0.2 * (sourceDiversity / 5) +  // Capped at 5 sources
  0.1 * avgSourceReliability     // Already 0-1
```

### Percentile → Band Mapping

| Percentile | Band |
|------------|------|
| ≥ 70 | `HIGH` |
| 35–69 | `MEDIUM` |
| < 35 | `LOW` |

### Usage

```typescript
import { computeFullCoverage } from './modules/hardening/relative-coverage';

const result = computeFullCoverage({
  signalCount: 15,
  recencyHours: 12,
  sourceDiversity: 4,
  avgSourceReliability: 0.75,
  marketClass: 'ceasefire',
  region: 'ukraine'
});
// {
//   band: 'HIGH',
//   percentile: 78,
//   score: 0.72,
//   marketClass: 'ceasefire',
//   region: 'ukraine',
//   provisional: false
// }
```

### Provisional Mode
If fewer than 10 historical data points exist for `(marketClass, region)`:
- `provisional: true`
- Conservative percentile calculation (max 60th percentile)
- Falls back to class-only bucket if region bucket insufficient

### Invariants
- ✅ Does NOT affect probability computation
- ✅ Does NOT affect abstention logic
- ✅ Does NOT introduce learning or ML
- ✅ Does NOT auto-inflate coverage
- ✅ All normalization is deterministic and auditable

---

## 14. Pipeline Integration

**File:** `functions/src/modules/hardening/index.ts`

### Pre-Assessment Checks

```typescript
import { runPreAssessmentHardeningChecks } from './modules/hardening';

const hardeningResult = runPreAssessmentHardeningChecks(
  market,
  modelId,
  signals,
  {
    count: evidenceCount,
    avgReliability: 0.65,
    conflictingRatio: 0.2,
    modelConfidence: 0.75
  }
);

if (!hardeningResult.passed) {
  console.error('Hardening checks failed:', hardeningResult.errors);
  // Abort assessment
  return;
}

// Access marketClass from result
const { marketClass } = hardeningResult;
```

### Post-Assessment Checks

```typescript
import { runPostAssessmentHardeningChecks } from './modules/hardening';

const postCheck = runPostAssessmentHardeningChecks(narrative, probability);

if (!postCheck.passed) {
  // Flag for review — do not publish
}
```

### Check Results Shape

```typescript
interface HardeningCheckResult {
  passed: boolean;
  checks: {
    temporal: { passed: boolean; status?: string };
    model: { passed: boolean; model?: string };
    source: { passed: boolean; count?: number };
    signal: { passed: boolean; filtered?: number };
    abstention: { passed: boolean; shouldAbstain?: boolean };
    learning: { passed: boolean };
    marketClass: { passed: boolean; marketClass?: MarketClass; confidence?: number };
  };
  marketClass?: MarketClass;  // Top-level for convenience
  errors: string[];
  warnings: string[];
  timestamp: number;
}
```

---

## 15. File Manifest

| File | Lines | Purpose |
|------|-------|---------|
| `temporal-validity-guard.ts` | ~270 | Temporal reality gate |
| `belief-layer-model-enforcement.ts` | ~230 | Model role assertions |
| `hardening/types.ts` | ~100 | Shared type definitions (no circular deps) |
| `hardening/signal-classifier.ts` | ~320 | Deterministic signal classification |
| `hardening/source-identity.ts` | ~350 | Canonical source enforcement |
| `hardening/indicator-saturation.ts` | ~220 | Saturation tracking (descriptive) |
| `hardening/assessment-outcome.ts` | ~460 | Abstention + negative indicators |
| `hardening/narrative-consistency.ts` | ~280 | Narrative ↔ probability check |
| `hardening/snapshot-diffing.ts` | ~260 | Audit-only diffing |
| `hardening/learning-scaffold.ts` | ~220 | Metadata only, learning disabled |
| `hardening/market-ontology.ts` | ~320 | MarketClass enum + classifier |
| `hardening/cross-market-consistency.ts` | ~540 | Contradiction detection (audit only) |
| `hardening/relative-coverage.ts` | ~540 | Relative coverage computation |
| `hardening/run-pre-checks.ts` | ~285 | Pre-assessment pipeline orchestration |
| `hardening/run-post-checks.ts` | ~100 | Post-assessment consistency checks |
| `hardening/index.ts` | ~230 | Pure barrel file (re-exports only) |
| `hardening/hardening.test.ts` | ~440 | Unit tests |

**Total:** ~5,165 lines of hardening code

### Stabilization Architecture (v1.2)

```
hardening/
├── types.ts              # Shared types (ZERO imports)
├── index.ts              # Pure barrel file (re-exports ONLY)
├── run-pre-checks.ts     # Pre-assessment orchestration
├── run-post-checks.ts    # Post-assessment orchestration
├── market-ontology.ts    # Classification rules
├── cross-market-consistency.ts  # Audit-only contradiction detection
├── relative-coverage.ts  # Presentation-layer coverage
├── signal-classifier.ts  # Signal filtering
├── source-identity.ts    # Source canonicalization
├── assessment-outcome.ts # Abstention + negative indicators
├── narrative-consistency.ts
├── snapshot-diffing.ts
├── indicator-saturation.ts
├── learning-scaffold.ts  # ALWAYS DISABLED
└── hardening.test.ts
```

### Key Stabilization Changes

1. **`types.ts`** - Canonical type definitions with ZERO imports to prevent circular dependencies
2. **`run-pre-checks.ts`** - Moved pipeline logic out of index.ts; imports modules directly
3. **`run-post-checks.ts`** - Moved post-check logic out of index.ts
4. **`index.ts`** - Now a pure barrel file with re-exports only; no function definitions
5. **Defensive guards** - All cross-module calls guard against undefined inputs

---

## Summary: What We Do NOT Do

| Prohibited | Status |
|------------|--------|
| Neural networks | ❌ Not implemented |
| Embedding similarity inference | ❌ Not implemented |
| Auto-calibration | ❌ Not implemented |
| Graph databases | ❌ Not implemented |
| Reinforcement learning | ❌ Not implemented |
| Weight updates | ❌ Not implemented |
| Silent fallbacks | ❌ Not implemented |
| Auto-fix of inconsistencies | ❌ Not implemented |

---

## Summary: What We DO

| Feature | Status |
|---------|--------|
| Fail closed on errors | ✅ |
| Log all decisions | ✅ |
| Audit all changes | ✅ |
| Block expired markets before LLM | ✅ |
| Enforce model roles | ✅ |
| Classify signals deterministically | ✅ |
| Require canonical sources | ✅ |
| Track saturation (descriptive) | ✅ |
| Surface negative indicators | ✅ |
| Allow abstention | ✅ |
| Check narrative consistency | ✅ |
| Diff snapshots for audit | ✅ |
| Scaffold future learning (disabled) | ✅ |
| Classify markets into ontology | ✅ |
| Detect cross-market contradictions (audit only) | ✅ |
| Compute relative coverage | ✅ |

---

*End of Document*
