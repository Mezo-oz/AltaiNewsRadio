# Assessment Flow & RTDB Paths Reference

**Purpose**: RAG integration guide to prevent blind refactor. This documents the exact entrypoints and RTDB paths used in assessments.

---

## 1. Assessment Entrypoints

### Public Endpoints

#### **deepAssessV4** (Primary Full Assessment)
- **File**: `functions/src/modules/deep-assessment-v4/endpoints.ts:36`
- **HTTP**: `POST /deepAssessV4`
- **Auth**: API key + active subscription required
- **Memory**: 1GiB, 180s timeout
- **Function**: Runs full V4 assessment with all phases

#### **batchDeepAssessV4** (Batch Assessment)
- **File**: `functions/src/modules/deep-assessment-v4/endpoints.ts:88`
- **HTTP**: `POST /batchDeepAssessV4`
- **Auth**: API key + active subscription required
- **Memory**: 2GiB, 540s timeout
- **Function**: Batch processes up to 10 markets

#### **probeAssessment** (Lightweight Pre-Assessment)
- **File**: `functions/src/modules/probe-mode/endpoint.ts:19`
- **HTTP**: `POST /probeAssessment`
- **Auth**: API key required
- **Memory**: 512MiB, 60s timeout
- **Cost**: ~$0.002 per probe vs ~$0.03 per full assessment

#### **getMarketAssessment** (Public Read-Only)
- **File**: `functions/src/api/public/getMarketAssessment.ts:9`
- **HTTP**: `GET /getMarketAssessment?marketId=...&region=...`
- **Auth**: None (public)
- **Function**: Returns cached assessment from RTDB

### Ops/Internal Endpoints

#### **opsRunAssessments** (Ops Control Plane)
- **File**: `functions/src/api/ops/opsRunAssessments.ts` (exported from index.ts:96)
- **Function**: Ops-only assessment runner

---

## 2. Assessment Execution Flow

### Entry Point → Context Building

```
deepAssessV4 (endpoints.ts:76)
  ↓
runSingleAssessment() (endpoints.ts:149)
  ↓
buildAssessmentContext(region, marketQuestion) (assessment-data.ts:953)
  ↓
loadArticlesForMarket() (assessment-data.ts:967)
  ↓
DUAL PATH DATA LOADING (see section 3)
```

### Assessment Context Structure

**Input**:
- `region`: string (e.g., "ukraine", "russia", "china")
- `marketQuestion`: string
- `options`: { confidenceLevel?, opsMode? }

**Output**: `AssessmentContext` containing:
- `tier1Articles`: Wire services, ISW (reliability ≥ 0.8)
- `tier2Articles`: Major news (reliability 0.6-0.8)
- `tier3Articles`: Telegram, regional (reliability < 0.6)
- Edge gating fields (distinctSourceCount, dominantSourceFraction, etc.)

---

## 3. RTDB Paths - Evidence Loading

### Primary Canonical Source: `osint_packets`

**Location**: `functions/src/modules/assessment-data.ts:253-362`

#### **loadPacketsFromOsint()** - Dual-Path Read

```typescript
// DUAL-PATH READ (TEMPORARY - MIGRATION PERIOD)
// Path 1 (NEW CANONICAL): osint_packets/{region}/*
// Path 2 (LEGACY): osint_packets/{region}/packets/*

const [flatSnap, nestedSnap] = await Promise.all([
  db.ref(`osint_packets/${region}`)
    .orderByChild('timestamp')
    .startAt(cutoffTime)
    .limitToLast(maxPackets * 2)
    .once('value'),

  db.ref(`osint_packets/${region}/packets`)
    .orderByChild('timestamp')
    .startAt(cutoffTime)
    .limitToLast(maxPackets * 2)
    .once('value')
]);
```

**RTDB Paths**:
- ✅ **Canonical**: `osint_packets/{region}/{packetId}`
- ⚠️ **Legacy** (migration): `osint_packets/{region}/packets/{packetId}`

**Packet Fields Used**:
- `text` or `content` or `summary` or `title` → fullText
- `timestamp` → publishedAt
- `reliability` → reliability score
- `sourceType` → sourceType mapping
- `source` or `source_channel` or `source_id` → source name
- `url` → url
- `crossRegions` → regions array

**Default Parameters**:
- `maxPackets`: 50
- `maxAgeHours`: 72 (3 days)
- `minReliability`: 0.3
- `minWordCount`: 10 (lowered for v1 - don't reject short breaking news)

---

### ISW Packets: Team-Based Paths

**Location**: `functions/src/modules/assessment-data.ts:369-450`

#### **loadISWPackets()** - ISW Reports

```typescript
// ISW packets stored at: osint_packets/{team}/{packetId}
const snap = await db.ref(`osint_packets/${team}`)
  .orderByChild('ingestedAt')
  .startAt(cutoffTime)
  .limitToLast(maxPackets)
  .once('value');
```

**RTDB Paths**:
- ✅ `osint_packets/russia-ukraine/{packetId}`
- ✅ `osint_packets/middle-east/{packetId}`
- ✅ `osint_packets/china-taiwan/{packetId}`
- ✅ `osint_packets/adversary-entente/{packetId}`
- ✅ `osint_packets/future-of-war/{packetId}`

**ISW Team Mapping** (assessment-data.ts:163-179):
```typescript
const ISW_TEAMS_BY_REGION = {
  'ukraine': ['russia-ukraine'],
  'russia': ['russia-ukraine'],
  'israel': ['middle-east'],
  'gaza': ['middle-east'],
  'iran': ['middle-east'],
  'yemen': ['middle-east'],
  'china': ['china-taiwan', 'adversary-entente'],
  'taiwan': ['china-taiwan'],
  'global': ['russia-ukraine', 'middle-east', 'china-taiwan', 'adversary-entente', 'future-of-war']
};
```

**ISW Packet Fields**:
- `fullReport` → fullText (ISW uses fullReport instead of text)
- `ingestedAt` → timestamp
- `url` → url
- `title` → title

**Default Parameters**:
- `maxPackets`: 30
- `maxAgeHours`: 168 (7 days - ISW publishes less frequently)

---

### Fallback Source: `articles_by_region`

**Location**: `functions/src/modules/assessment-data.ts:457-538`

#### **loadArticlesFromIndex()** - Secondary Source

```typescript
// Index path
const indexSnap = await db.ref(`articles_by_region/${region}`)
  .orderByChild('fetchedAt')
  .startAt(cutoffTime)
  .limitToLast(maxArticles * 2)
  .once('value');

// Then fetch full articles
const articleSnap = await db.ref(`articles/${articleId}`).once('value');
```

**RTDB Paths**:
- 📇 **Index**: `articles_by_region/{region}/{articleId}`
- 📄 **Full Article**: `articles/{articleId}`

**Used When**: `osint_packets` is empty (fallback path)

---

### Cross-Regional Intelligence

**Location**: `assessment-data.ts:131-206`

#### **Related Regions** (assessment-data.ts:131-143):

```typescript
const RELATED_REGIONS = {
  'ukraine': ['russia', 'eastern_europe', 'nato', 'europe'],
  'russia': ['ukraine', 'eastern_europe', 'nato', 'europe'],
  'israel': ['gaza', 'iran', 'middle_east', 'lebanon'],
  'gaza': ['israel', 'middle_east', 'egypt'],
  'iran': ['israel', 'middle_east', 'iraq', 'syria'],
  'china': ['taiwan', 'asia', 'south_china_sea', 'indo_pacific'],
  'taiwan': ['china', 'asia', 'indo_pacific'],
  // etc...
};
```

**When Enabled**:
- Default: `includeCrossRegional = true`
- Ops Mode: Skips cross-regional expansion
- Queries related regions when primary region has thin data

**Example**: Assessing Ukraine market queries:
1. `osint_packets/ukraine/*`
2. `osint_packets/russia/*` (cross-regional)
3. `osint_packets/eastern_europe/*` (cross-regional)
4. `osint_packets/russia-ukraine/*` (ISW team)

---

## 4. Assessment Output Storage

### Where Assessments Are Written

```typescript
// Full assessment storage
await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).set({
  ...assessment,
  storedAt: Date.now()
});
```

**RTDB Path**:
- ✅ `polymarketMarkets/{region}/{marketId}/deepAssessment`

**Fields Stored**:
- `probability`: number (0-100)
- `confidence`: 'low' | 'medium' | 'high'
- `storedAt`: timestamp
- `generatedAt`: timestamp
- `fallbackUsed`: boolean (if fallback forecast used)
- `_fallbackMeta`: { signalCount, hoursToDeadline } (if fallback)

---

## 5. Key Configuration Constants

### Source Diversity (assessment-data.ts:951-1076)

```typescript
const MIN_DISTINCT_SOURCES = 2;        // Minimum sources for confidence
const MIN_VALID_ARTICLES = 6;          // Degrade confidence if fewer
const MIN_WORD_COUNT = 100;            // Reject articles below this
const MIN_TIER1_ARTICLES = 2;          // Try to include tier1
const MIN_ANALYSIS_ARTICLES = 1;       // Try to include analysis
const MIN_NARRATIVE_ARTICLES = 4;      // Minimum narrative sources

const MAX_PER_SOURCE_BY_TIER = {
  tier1: 10,   // ISW, AP, BBC - load them up
  tier2: 4,    // Major news
  tier3: 2,    // Telegram, regional
};
```

### Ops Mode vs Normal Mode

**Ops Mode** (minimal scan):
- `maxAgeHours`: 24 (vs 72)
- `maxArticles`: 20 (vs 60)
- `includeCrossRegional`: false (vs true)
- Skips expansion loops
- Used by: ops endpoints, internal automation

**Normal Mode** (full scan):
- Cross-regional enabled
- 72-hour lookback
- Source diversity enforcement
- Expansion to 7 days if diversity poor

---

## 6. RAG Integration Points

### Where to Inject RAG

**Option 1: Replace RTDB packet loading**
- Location: `loadPacketsFromOsint()` (assessment-data.ts:253)
- Replace RTDB queries with RAG vector search
- Keep packet structure: `{ id, text, timestamp, source, reliability, ... }`

**Option 2: Augment with RAG results**
- Location: `loadArticlesForMarket()` (assessment-data.ts:546)
- Merge RAG results with RTDB packets
- Deduplicate by packet ID

**Option 3: New RAG-first loader**
- Create: `loadPacketsFromRAG(region, marketQuestion, maxPackets)`
- Return: `ArticleForAssessment[]` matching existing structure
- Call from: `loadArticlesForMarket()` before or after RTDB calls

### Critical RAG Requirements

**Must Return**:
```typescript
interface ArticleForAssessment {
  id: string;
  url: string;
  source: string;
  sourceType: 'wire' | 'analysis' | 'news' | 'telegram' | 'government';
  reliability: number;          // 0.0-1.0
  reliabilityTier: 'tier1' | 'tier2' | 'tier3';
  title: string;
  fullText: string;             // COMPLETE - NEVER TRUNCATED
  wordCount: number;
  regions: string[];
  publishedAt: number | null;   // Unix timestamp
  fetchedAt: number;            // Unix timestamp
  ageHours: number;
}
```

**Tier Assignment**:
- `tier1`: reliability ≥ 0.8 OR source in ['isw', 'reuters', 'ap', 'afp', 'bbc', 'critical threats', 'csis', 'rusi']
- `tier2`: reliability 0.6-0.8
- `tier3`: reliability < 0.6

**Source Diversity**: RAG must return packets from ≥2 distinct sources for confidence

---

## 7. Testing Your Integration

### Minimal Test Cases

```bash
# Test 1: Ukraine market (high volume region)
curl -X POST https://us-central1-{project}.cloudfunctions.net/deepAssessV4 \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"region":"ukraine","marketId":"test-001"}'

# Test 2: Iran market (cross-regional needed)
curl -X POST https://us-central1-{project}.cloudfunctions.net/deepAssessV4 \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"region":"iran","marketId":"test-002"}'

# Test 3: Probe mode (lightweight)
curl -X POST https://us-central1-{project}.cloudfunctions.net/probeAssessment \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"region":"china","marketId":"test-003"}'
```

### What to Check

1. **Packet Loading**: Verify RAG returns packets in correct structure
2. **Source Diversity**: Check `distinctSourceCount` ≥ 2
3. **Tier Distribution**: Verify tier1/tier2/tier3 split
4. **Full Text**: Ensure `fullText` is complete (not truncated)
5. **Timestamps**: Verify `publishedAt` and `ageHours` are accurate
6. **Cross-Regional**: Test that related regions are queried when needed

---

## 8. Summary: Critical Paths for RAG

### RTDB Read Paths (Where Packets Load From)

1. ✅ `osint_packets/{region}/{packetId}` - NEW CANONICAL
2. ⚠️ `osint_packets/{region}/packets/{packetId}` - LEGACY (remove after migration)
3. ✅ `osint_packets/{isw_team}/{packetId}` - ISW reports
4. 📇 `articles_by_region/{region}/{articleId}` + `articles/{articleId}` - FALLBACK

### RTDB Write Paths (Where Assessments Store)

1. ✅ `polymarketMarkets/{region}/{marketId}/deepAssessment` - Assessment output

### Key Functions to Hook

1. **loadPacketsFromOsint()** - Primary packet loader
2. **loadISWPackets()** - ISW reports loader
3. **loadArticlesForMarket()** - Unified loader (calls both above)
4. **buildAssessmentContext()** - Context builder (entry point)

### Integration Strategy

**Recommended**: Create `loadPacketsFromRAG()` parallel to `loadPacketsFromOsint()`, then merge results in `loadArticlesForMarket()`:

```typescript
export async function loadArticlesForMarket(...) {
  // Load from RTDB (existing)
  const rtdbPackets = await loadPacketsFromOsint(region, ...);

  // Load from RAG (new)
  const ragPackets = await loadPacketsFromRAG(region, marketQuestion, ...);

  // Merge and deduplicate
  const allPackets = mergeAndDeduplicate(rtdbPackets, ragPackets);

  return allPackets;
}
```

This preserves existing RTDB flow while augmenting with RAG results.

---

**Last Updated**: 2026-01-14
**Version**: v4.4 (Deep Assessment V4)
