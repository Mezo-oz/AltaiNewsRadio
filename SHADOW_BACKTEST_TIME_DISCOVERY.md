# Shadow Backtest Time Discovery Report

## Executive Summary

The time computation (`Date.now()`) is used in **5 key files** for assessment behavior. 
There is **no shared context layer** - each file computes `now` independently.

The **replayEngine.ts is a stub** (disabled in V1) and is NOT involved in the assessment path.

---

## Detailed Findings

### FILE: `functions/src/modules/assessment-data.ts`

| Function | Line(s) | Purpose | Used By |
|----------|---------|---------|---------|
| `loadPacketsFromOsint()` | 237-238 | Computes `cutoffTime = now - maxAgeHours` for packet queries | Both |
| `loadArticlesFromIndex()` | 354-355 | Same cutoff computation for secondary data source | Both |
| `loadArticlesForRegion()` | 446 | Time reference for article age calculation | Both |

**Code Pattern:**
```typescript
const now = Date.now();
const cutoffTime = now - (maxAgeHours * 60 * 60 * 1000);
// Used in Firebase query: .startAt(cutoffTime)
```

**Impact:** Controls which packets are loaded for assessment. This is the **primary data loading layer**.

---

### FILE: `functions/src/modules/deep-assessment-v4.ts`

| Function | Line(s) | Purpose | Used By |
|----------|---------|---------|---------|
| `runPreAssessmentGate()` | 512-514 | Computes `packets24h` and `packets7d` counts | deepAssessV4 |
| `runPreAssessmentGate()` | 1462 | Computes `hoursUntilResolution` for CPA horizon check | deepAssessV4 |
| `batchDeepAssessV4()` | 1833 | Same horizon computation for batch mode | deepAssessV4 |

**Code Pattern:**
```typescript
const now = Date.now();
const oneDayAgo = now - 24 * 60 * 60 * 1000;
const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;
// Counts packets in each window

const hoursUntilResolution = marketResolutionTime 
  ? (marketResolutionTime - Date.now()) / (1000 * 60 * 60)
  : null;
```

**Impact:** Controls pre-assessment gate decisions (packets24h/7d thresholds) and CPA eligibility.

---

### FILE: `functions/src/modules/precursor/extract-precursor-signals.ts`

| Function | Line(s) | Purpose | Used By |
|----------|---------|---------|---------|
| `getRecencyWeight()` | 126 | Computes signal age for recency weighting | Both |
| `extractPrecursorSignals()` | 424-426 | Computes `precursorCutoff` and `confirmatoryCutoff` | Both |

**Code Pattern:**
```typescript
const now = Date.now();
const precursorCutoff = now - RECENCY_WINDOWS.PRECURSOR_HOURS * 60 * 60 * 1000;
const confirmatoryCutoff = now - RECENCY_WINDOWS.CONFIRMATORY_HOURS * 60 * 60 * 1000;
// Filters which packets are checked for patterns
```

**Impact:** Controls which packets are eligible for precursor vs confirmatory signal extraction.

---

### FILE: `functions/src/modules/precursor/precursor-gate.ts`

| Function | Line(s) | Purpose | Used By |
|----------|---------|---------|---------|
| `checkContextualAggregation()` | 399-400 | Computes `hoursUntilResolution` for CPA horizon check | Both |
| `checkContextualAggregation()` | 412-413 | Computes `recencyCutoff` for CPA signal filtering | Both |

**Code Pattern:**
```typescript
const now = Date.now();
const hoursUntilResolution = (marketResolutionTime - now) / (1000 * 60 * 60);
const isLongHorizon = hoursUntilResolution >= MIN_HORIZON_HOURS;

const recencyCutoff = now - CPA.RECENCY_WINDOW_HOURS * 60 * 60 * 1000;
```

**Impact:** Controls CPA eligibility and signal contribution filtering.

---

### FILE: `functions/src/modules/precursor/diag-precursor-tier.ts`

| Function | Line(s) | Purpose | Used By |
|----------|---------|---------|---------|
| `loadLightweightPackets()` | 124-125 | Computes packet loading cutoff | diagPrecursorTier |
| `diagPrecursorTier()` handler | 270-271 | Computes `hoursUntilResolution` | diagPrecursorTier |

**Code Pattern:**
```typescript
const now = Date.now();
const cutoff = now - RECENCY_WINDOW_HOURS * 60 * 60 * 1000;
// Used in Firebase query: .startAt(cutoff)

const hoursUntilResolution = marketResolutionTime 
  ? (marketResolutionTime - now) / (1000 * 60 * 60)
  : null;
```

**Impact:** Controls diagnostic packet loading and CPA eligibility display.

---

## Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           REQUEST ENTRY POINT                           │
│                    deepAssessV4() / diagPrecursorTier()                │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        ASSESSMENT-DATA.TS                               │
│  loadPacketsFromOsint() / loadArticlesFromIndex()                       │
│  ┌─────────────────────────────────────────────┐                        │
│  │ const now = Date.now();           [LINE 237]│  ◄── PRIMARY CUTOFF    │
│  │ cutoffTime = now - maxAgeHours              │                        │
│  └─────────────────────────────────────────────┘                        │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      DEEP-ASSESSMENT-V4.TS                              │
│  runPreAssessmentGate()                                                 │
│  ┌─────────────────────────────────────────────┐                        │
│  │ const now = Date.now();           [LINE 512]│  ◄── packets24h/7d    │
│  │ oneDayAgo = now - 24h                       │                        │
│  │ sevenDaysAgo = now - 7d                     │                        │
│  └─────────────────────────────────────────────┘                        │
│  ┌─────────────────────────────────────────────┐                        │
│  │ hoursUntilResolution =           [LINE 1462]│  ◄── CPA HORIZON      │
│  │   (resolutionTime - Date.now())             │                        │
│  └─────────────────────────────────────────────┘                        │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                  EXTRACT-PRECURSOR-SIGNALS.TS                           │
│  extractPrecursorSignals()                                              │
│  ┌─────────────────────────────────────────────┐                        │
│  │ const now = Date.now();           [LINE 424]│  ◄── SIGNAL CUTOFFS   │
│  │ precursorCutoff = now - 168h (7d)           │                        │
│  │ confirmatoryCutoff = now - 24h              │                        │
│  └─────────────────────────────────────────────┘                        │
│  ┌─────────────────────────────────────────────┐                        │
│  │ getRecencyWeight()                [LINE 126]│  ◄── SIGNAL SCORING   │
│  │ ageHours = (Date.now() - timestamp)         │                        │
│  └─────────────────────────────────────────────┘                        │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                       PRECURSOR-GATE.TS                                 │
│  checkContextualAggregation()                                           │
│  ┌─────────────────────────────────────────────┐                        │
│  │ const now = Date.now();           [LINE 399]│  ◄── CPA HORIZON      │
│  │ hoursUntilResolution = (resTime - now)      │                        │
│  └─────────────────────────────────────────────┘                        │
│  ┌─────────────────────────────────────────────┐                        │
│  │ const now = Date.now();           [LINE 412]│  ◄── CPA RECENCY      │
│  │ recencyCutoff = now - CPA.RECENCY_HOURS     │                        │
│  └─────────────────────────────────────────────┘                        │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Conclusions

### PRIMARY INSERTION POINT

```
FILE: functions/src/modules/assessment-data.ts
FUNCTION: loadPacketsFromOsint() and loadArticlesFromIndex()
LINE: 237, 354
PURPOSE: This is where packet loading cutoffs are computed.
         A shared getEffectiveNow(req) should be passed here.
```

This is the **upstream data layer** that feeds into all assessment logic.
If `now` is overridden here, all downstream computations will automatically use the correct time.

### SECONDARY INSERTION POINTS

These compute `now` independently and would need to accept a time parameter:

1. **`deep-assessment-v4.ts` → `runPreAssessmentGate()`** (Line 512)
   - Computes `packets24h` / `packets7d`
   - Computes `hoursUntilResolution`

2. **`extract-precursor-signals.ts` → `extractPrecursorSignals()`** (Line 424)
   - Computes signal recency cutoffs
   
3. **`extract-precursor-signals.ts` → `getRecencyWeight()`** (Line 126)
   - Computes signal age for scoring

4. **`precursor-gate.ts` → `checkContextualAggregation()`** (Lines 399, 412)
   - Computes CPA horizon and recency

5. **`diag-precursor-tier.ts` → `loadLightweightPackets()`** (Line 124)
   - Diagnostic packet loading cutoff

### CONFIRMATION: replayEngine NOT Involved

The file `backtesting/replayEngine.ts` is a **stub**:
```typescript
export function runBacktest(_config: BacktestConfig): BacktestResult {
  return { executed: false, reason: "Backtesting disabled in V1" };
}
```

It does NOT interact with the assessment path.

---

## Recommended Architecture for Shadow Backtest

```typescript
// New helper in utils.ts or a dedicated context module
export function getEffectiveNow(req?: Request): number {
  // Check for shadow backtest header
  const backtestTime = req?.headers?.['x-backtest-time'];
  if (backtestTime) {
    const parsed = parseInt(backtestTime as string, 10);
    if (!isNaN(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return Date.now();
}
```

Then thread this through:
1. `assessment-data.ts` functions (accept `effectiveNow` parameter)
2. `deep-assessment-v4.ts` `runPreAssessmentGate()` 
3. `extract-precursor-signals.ts` `extractPrecursorSignals()`
4. `precursor-gate.ts` `checkContextualAggregation()`

**This is READ-ONLY DISCOVERY. No code changes have been made.**
