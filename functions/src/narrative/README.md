# NARRATIVE LAYER — Multi-Provider Retrieval (Complete)

Complete implementation of deterministic, multi-provider artifact retrieval for the ALTAI Narrative Layer.

## Key Principles

1. **No generic web search fallback** — No Bing, no "browse the web"
2. **Valyu is context-only** — Never for quantitative or authoritative facts
3. **Tier A beats Tier B** — If Tier A succeeds, skip Tier B
4. **Missing data is surfaced honestly** — UNRETRIEVABLE artifacts go to missingData
5. **Context artifacts are optional** — Never block narrative generation
6. **LLM fallback is guarded** — Only for general_context, clearly marked

## Provider Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        PROVIDER HIERARCHY                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  TIER A — Authoritative (no fallback)                                      │
│  ├── DirectDataProvider      Oil, Gas, FX, Commodities, Shipping           │
│  ├── GovernmentFeedProvider  Sanctions, Trade, Economic indicators         │
│  ├── ISWProvider             Battlefield analysis                          │
│  └── HumanitarianProvider    Refugee, Humanitarian, Civilian harm          │
│                                                                             │
│  TIER B — Research (used if Tier A unavailable)                            │
│  ├── ExaProvider             Precedents, Treaties, Analogs                 │
│  └── NewsProvider            Statements, Events, Rhetoric                  │
│                                                                             │
│  TIER C — Context Only (optional, restricted, rate-limited)                │
│  └── ValyuProvider           Treaty context, Peace process, Diplomatic     │
│                                                                             │
│  TIER D — Last Resort (guarded)                                            │
│  └── LLMFallbackProvider     General context ONLY, clearly marked          │
│                                                                             │
│  ❌ NO GENERIC WEB SEARCH — No Bing, No fallback                           │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Provider Map (Authoritative)

```typescript
const PROVIDER_MAP = {
  // Quantitative (Tier A, no fallback)
  oil_prices: ['DirectDataProvider'],
  fx_rates: ['DirectDataProvider'],

  // Government / authoritative (Tier A)
  sanctions_policy_update: ['GovernmentFeedProvider'],

  // Battlefield (ISW is authoritative, News is fallback only)
  battlefield_trend_summary: ['ISWProvider', 'NewsProvider'],

  // Precedent & treaties (Exa first, Valyu context fallback)
  historical_precedent_summary: ['ExaProvider'],
  treaty_text_reference: ['ExaProvider', 'ValyuProvider'],

  // Peace process (NewsProvider factual first, Valyu context fallback)
  peace_process_status: ['NewsProvider', 'ValyuProvider'],
  
  // Diplomatic events (NewsProvider first, Valyu fallback)
  diplomatic_events_timeline: ['NewsProvider', 'ValyuProvider'],

  // News-based
  official_statements: ['NewsProvider'],
  mediator_activity: ['NewsProvider'],

  // Humanitarian (Tier A)
  refugee_flow_snapshot: ['HumanitarianProvider'],
  
  // General context (Tier C → D, never required)
  general_context: ['ValyuProvider', 'LLMFallbackProvider']
};
```

## Valyu Controls

### Scope Restrictions

```typescript
// Valyu ALLOWED for (context only - 4 artifact types):
const VALYU_ALLOWED = [
  'treaty_text_reference',
  'peace_process_status',
  'diplomatic_events_timeline',
  'general_context'
];

// Valyu FORBIDDEN for (quantitative/authoritative):
const VALYU_FORBIDDEN = [
  'oil_prices', 'fx_rates', 'sanctions_policy_update',
  'battlefield_trend_summary', 'refugee_flow_snapshot', ...
];
```

### Rate Limiting (RTDB-backed)

```typescript
// Hourly and daily limits - stateless across function instances
const VALYU_RATE_LIMIT_HOURLY = 100;
const VALYU_RATE_LIMIT_DAILY = 2000;

// RTDB paths:
// /system/rate_limits/valyu/hourly/{YYYY-MM-DDTHH}/count
// /system/rate_limits/valyu/daily/{YYYY-MM-DD}/count
```

### Environment Control

```bash
# Disable Valyu entirely
VALYU_ENABLED=false

# Or via Firebase config
firebase functions:config:set valyu.enabled=false
```

### isValyuEnabled() Resolver

Checks in order:
1. Firebase config flag (if set)
2. Environment variable
3. API key presence
4. Defaults to **false** if ambiguous

### Separate Usage Logging

All Valyu requests are logged separately for cost tracking:
```
/narratives/valyu_usage/{logId}
```

## LLM Fallback (Guarded)

The `LLMFallbackProvider` is **only** used for `general_context` when all other providers fail.

**Hard Rules:**
1. Never for quantitative data
2. Never for authoritative data
3. Only for `general_context`
4. Clearly marked as LLM-sourced in `source.provider = 'llm_fallback'`
5. Short TTL (1 day)
6. Includes warnings in extraction metadata
7. **Output must be labeled "contextual_background"**
8. **Cannot contain event-specific factual claims unless sourced by URL**

**Metadata Includes:**
```typescript
{
  source: {
    provider: 'llm_fallback',
    tier: 'D'
  },
  extraction: {
    method: 'llm_generate',
    notes: 'fallback used - all authoritative providers failed',
    warnings: [
      'This is LLM-generated contextual background...',
      'Do not treat this as factual reporting',
      'Cannot contain event-specific claims unless sourced by URL',
      'Short TTL (1 day) - should be replaced by authoritative retrieval'
    ]
  }
}
```

## Provider Telemetry

```typescript
const result = await executeAllTasksWithRouting(context);

console.log(result.summary.providerCounts);
// → { 
//   ISWProvider: 1, 
//   DirectDataProvider: 2, 
//   NewsProvider: 3, 
//   ValyuProvider: 0,      // Easy to see Valyu cost
//   LLMFallbackProvider: 0  // Should stay at 0 usually
// }
```

## Hard Rules (Final)

| Rule | Description |
|------|-------------|
| **No Bing** | No generic web search fallback anywhere |
| **Valyu is context-only** | Never for prices, FX, sanctions, battlefield, humanitarian |
| **Valyu is rate-limited** | RTDB-backed: 100/hour, 2000/day |
| **Valyu is disableable** | `VALYU_ENABLED=false` |
| **LLM is last resort** | Only for general_context, clearly marked |
| **Tier A stops routing** | If ISW succeeds, skip NewsProvider |
| **Context is optional** | Missing peace_process_status never blocks narrative |
| **Hard assertions** | Router throws on Valyu forbidden + LLM non-context |

## Runtime Assertions (Regression Prevention)

The router enforces hard assertions at runtime to prevent future configuration errors:

```typescript
// In routeToProvider():

// HARD ASSERTION 1: Valyu forbidden list
if (providerName === 'ValyuProvider' && VALYU_FORBIDDEN_ARTIFACTS.includes(artifactType)) {
  throw new Error(`CRITICAL: Valyu forbidden for artifact ${artifactType}`);
}

// HARD ASSERTION 2: LLM fallback only for general_context
if (providerName === 'LLMFallbackProvider' && artifactType !== 'general_context') {
  throw new Error(`CRITICAL: LLM fallback only permitted for general_context`);
}
```

These assertions prevent silent regressions if someone edits the provider map later.

## UI Transparency Badge

When `LLMFallbackProvider` is used, artifacts include a UI badge for transparency:

```typescript
uiBadge: {
  show: true,
  type: 'warning',
  icon: '⚠️',
  text: 'Context only (no authoritative sources available)',
  tooltip: 'This information was generated by an AI model because no authoritative sources were available.'
}
```

**Client integration:**
```tsx
{artifact.uiBadge?.show && (
  <Badge variant={artifact.uiBadge.type} title={artifact.uiBadge.tooltip}>
    {artifact.uiBadge.icon} {artifact.uiBadge.text}
  </Badge>
)}
```

This turns a limitation into transparency and protects user trust.

## Files

| File | Lines | Description |
|------|-------|-------------|
| `multi-provider-retrieval.ts` | ~910 | 8 provider classes + router + telemetry |
| `provider-routing-test.ts` | ~420 | Routing validation tests |
| `artifact-schemas.ts` | ~900 | 29 artifact types |
| `query-templates.ts` | ~980 | 28 query templates |
| `information-blueprints.ts` | ~890 | Event class → tasks |
| `contextual-narrator.ts` | ~580 | LLM narrative generation |
| `forbidden-language-validator.ts` | ~360 | No probability language |
| `red-flag-guards.ts` | ~410 | 4 red flag safeguards |

## Usage

```typescript
import { 
  createMarketContext, 
  executeAllTasksWithRouting 
} from './narrative';

const context = createMarketContext(
  'ukraine-ceasefire-2025',
  'Will there be a ceasefire?',
  'ukraine',
  'CEASEFIRE_OR_TRUCE_PROCESS'
);

const result = await executeAllTasksWithRouting(context);

// Providers used (deterministic)
console.log(result.summary.providersUsed);
// → ['ISWProvider', 'DirectDataProvider', 'NewsProvider']

// Provider counts (telemetry)
console.log(result.summary.providerCounts);
// → { ISWProvider: 1, DirectDataProvider: 2, NewsProvider: 3 }

// Valyu usage tracked separately in RTDB
```

## RTDB Write Hygiene

Firebase RTDB does not allow `undefined` values in write payloads. All RTDB writes are sanitized:

### `stripUndefinedDeep(obj)`

Recursively removes all keys with `undefined` values:

```typescript
import { stripUndefinedDeep } from './narrative';

// BAD - will fail RTDB write
await ref.set({ foo: 'bar', baz: undefined });

// GOOD - will succeed
await ref.set(stripUndefinedDeep({ foo: 'bar', baz: undefined }));
// Results in: { foo: 'bar' }
```

### Artifact Envelope Construction

Global artifacts MUST NOT contain `region` or `marketId`:

```typescript
// CRITICAL: Only add region/marketId for non-global scope
const artifact = {
  artifactType,
  scope,
  asOf,
  retrievedAt,
  ttlDays,
  source,
  extraction,
  value
};

if (scope !== 'global') {
  artifact.region = context.region;
  if (scope === 'market') artifact.marketId = context.marketId;
}
```

### Safe Defaults

```typescript
import { safeArray, safeObject, safeString, safeNumber } from './narrative';

// All fields must have safe defaults
const auditRecord = {
  narrativeViolations: safeArray(violations),  // → []
  providerCounts: safeObject(counts),          // → {}
  error: error ?? null                         // null is OK, undefined is NOT
};
```

## Deployment

```bash
# Extract
unzip narrative-layer-final.zip
mv final-narrative/* functions/src/narrative/

# Configure secrets
firebase functions:secrets:set EXA_API_KEY
firebase functions:secrets:set NEWS_API_KEY
firebase functions:secrets:set VALYU_API_KEY  # Optional

# Disable Valyu if needed
firebase functions:config:set valyu.enabled=false

# Build & deploy
cd functions && npm run build && firebase deploy --only functions
```

## Philosophy

> Different facts require different sources.
> Retrieval is engineering, not reasoning.
> Narrative explains belief, it never creates it.
> Missing data is surfaced, not hidden.
> RTDB writes are serialization hygiene, not logic.
