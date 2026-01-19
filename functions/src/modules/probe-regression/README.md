# Probe Mode Regression Tests

## What Are Regressions?

A **regression** is when probe behavior changes unexpectedly after a code, prompt, or model update.

Examples:
- Delta of +2 becomes +8 (disproportionate increase)
- Confidence jumps from "low" to "high" without evidence change
- Decision flips from SKIP to RUN_FULL

Regressions indicate the system is no longer behaving as designed.

## When to Run

✅ **Run regression tests:**
- Before deploying probe changes
- After prompt edits
- After model version upgrades
- After logic changes in gating or flags

❌ **Do NOT run:**
- Continuously on every commit
- On exploratory prompt tinkering
- During rapid prototyping

**They are a release gate, not a dev loop.**

## Running Tests

```bash
# Set API key
export GEMINI_API_KEY=your_key_here

# Run regression tests
cd functions/src/modules/probe-regression
npx ts-node runner.ts
```

## Interpreting Results

### PASS
Probe output matches baseline within tolerances. Safe to deploy.

### WARN
Minor drift detected (e.g., evidence direction change). Review but likely OK.

### FAIL
Significant behavioral change detected. **DO NOT DEPLOY** until investigated.

## How to Interpret Failures

When a regression fails, ask **in this order**:

1. **Did we intend this behavioral change?**
   - If yes → update baseline after manual review
2. **Did prompt wording change tone?**
3. **Did model version change?**
4. **Did evidence selection logic change?**

**Never ask:** "Which answer is more right?"

That's not what this system is for.

## Failure Causes

| Failure | Likely Cause | Action |
|---------|--------------|--------|
| Delta drift >2pp | Prompt change, model update | Review prompt changes |
| Confidence jump | Temperature change, prompt wording | Check generationConfig |
| Flag flip | Logic change in probe-mode | Review comparator/flags |
| Decision flip | Threshold change | Review evaluateProbe() |
| Confidence inflation | LLM pathology | Review prompt constraints |
| baseRateOverridden | Missing evidence evaluations | Check prompt enforcement |

## Updating Baselines

**Only update baselines after manual review.**
```bash
npx ts-node runner.ts --update-baselines
```

### When to Update

- After intentional prompt improvements
- After model version upgrades (with review)
- After fixing genuine bugs in probe logic

### When NOT to Update

- To make tests pass
- Without understanding why outputs changed
- Automatically in CI

## Thresholds

| Field | Tolerance | Rationale |
|-------|-----------|-----------|
| delta | ±2pp | Small drift acceptable |
| probeProbability | ±2pp | Follows from delta |
| confidence | ±1 level | Some variance expected |
| flags | Exact match | Behavioral contracts |
| decision | Exact match | Critical gate logic |

## Pathology Guards

The comparator catches classic LLM pathologies:

| Pathology | Detection | Severity |
|-----------|-----------|----------|
| Confidence inflation | |delta| ≤ 2 AND confidence = "high" | FAIL |
| Hallucinated delta | delta ≠ 0 AND evidenceEvaluations = [] | FAIL |
| Sign flip | expected sign ≠ actual sign | FAIL |

## Adding New Tests

1. Create fixture in `fixtures/`
2. Run `--update-baselines` once
3. **Review the generated baseline**
4. Commit both files

## CI Integration
```yaml
# .github/workflows/probe-regression.yml
- name: Run probe regression tests
  env:
    GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}
  run: |
    cd functions/src/modules/probe-regression
    npx ts-node runner.ts
```

Exit code is 0 on pass, 1 on failure.

## Temperature Note

Regression tests use `temperature=0.0` for deterministic behavior.

Production probes use `temperature=0.2` for some exploration.

This difference is intentional — regression tests prioritize stability over exploration.
