# UNIFIED INGESTION SYSTEM - MIGRATION GUIDE

## File Locations

### Where to Unzip

Extract `unified-ingestion-system-final.zip` so files end up here:

```
your-project/
└── functions/
    └── src/
        └── modules/
            ├── unified-ingestion.ts    ← NEW
            ├── assessment-data.ts      ← NEW
            └── deep-assessment-v3.ts   ← NEW
```

**Exact commands:**
```bash
cd your-project/functions/src/modules
unzip ~/Downloads/unified-ingestion-system-final.zip
# This creates:
# - unified-ingestion.ts
# - assessment-data.ts
# - deep-assessment-v3.ts
# - index-clean.ts (reference only)
# - MIGRATION-GUIDE.md (this file)
```

Then update your `functions/src/index.ts` with the exports from `index-clean.ts`.

---

## Overview

This guide migrates from the fragmented ingestion system (6 files, 3 storage locations, mixed quality) to a unified system (1 file, 1 storage location, complete auditability).

## Design Review Checklist (per ChatGPT)

Before deploying, verify these 5 things:

- [x] **All writing goes through /articles only** - unified-ingestion.ts stores to /articles/{id}
- [x] **assessment-data.ts curates to bounded evidence pack** - 8-15 items max, not 45k words
- [x] **Analytic sources use enumeration + coverageRatio** - ingestFromList enumerates index pages
- [x] **Assessments store articleIds provenance** - _audit.articlesUsed in every assessment
- [x] **ingestion_runs records skip reasons + errors cleanly** - full article status tracking

## What Changes

### Before (Current State)
```
scrapers.ts           → 500 char snippets → osint_packets/
rss-feeds.ts          → 200 char snippets → osint_packets/
telegram-api.ts       → 500 char snippets → telegram/ + osint_packets/
full-text-ingestion.ts → full text       → raw_articles/
isw-audit.ts          → full text        → raw_articles/isw/
longform-scrapers.ts  → full text        → intel/longform/

Assessment reads from: osint_packets (200-500 char snippets)
LLM sees: ~2000 characters total
```

### After (Target State)
```
unified-ingestion.ts  → FULL TEXT + RAW HTML → /articles/{id}

Assessment reads from: /articles/{id} (complete text)
LLM sees: 8-15 curated articles, ~15,000 words, full source attribution
```

## Key Guardrails Implemented

### 1. No Snippets Allowed
```typescript
// In assessment-data.ts
if (!data.fullText || data.wordCount < minWordCount) {
  logger.warn(`[AssessmentData] REJECTED incomplete article`);
  continue;
}
```

### 2. Bounded Evidence Pack (not 45k words)
```typescript
// assessment-data.ts formatArticlesForPrompt()
maxItems = 12           // Max 12 articles
maxWordsPerArticle = 2000  // Truncate very long articles
maxTotalWords = 15000   // Hard cap
```

### 3. Coverage Ratio Tracking
```typescript
// Every ingestion run tracks
run.stats.coverageRatio = articlesIngested / articlesFound;
```

### 4. Source Diversity
```typescript
// Max 3 articles per source to prevent single-source dominance
if (sourceCount[article.source] >= 3) return false;
```

---

## Scheduled Functions (4 category-level, not 1 monolithic)

| Function | Schedule | Sources | Memory |
|----------|----------|---------|--------|
| `scheduledWireIngestion` | 6:00 AM UTC | Reuters, AP | 1GiB |
| `scheduledNewsIngestion` | 6:30 AM UTC | BBC, Guardian, Al Jazeera | 1GiB |
| `scheduledAnalysisIngestion` | 7:00 AM UTC | ISW, Critical Threats | 2GiB |
| `scheduledTelegramIngestion` | 7:30 AM UTC | Telegram channels | 1GiB |

**Why split?** Per ChatGPT review: if one source breaks, others continue. Easier debugging, targeted retries.

---

## Pi Auditing (Heartbeat Paths)

Each scheduled handler writes a heartbeat to `/system/ingestion/lastRunByCategory/{category}`:

```javascript
/system/ingestion/lastRunByCategory/wire: {
  timestamp: 1702500000000,
  articlesIngested: 15,
  status: "success" | "empty",
  expectedIntervalHours: 24,
  staleAfterMs: 100800000,  // 28 hours
  lastError: null
}

/system/ingestion/lastRunByCategory/news: {
  timestamp: 1702501800000,
  articlesIngested: 12,
  status: "success" | "empty",
  expectedIntervalHours: 24,
  staleAfterMs: 100800000,
  lastError: null
}

/system/ingestion/lastRunByCategory/analysis: {
  timestamp: 1702503600000,
  articlesIngested: 3,
  averageCoverage: "85%",
  status: "success" | "low_coverage" | "empty",
  expectedIntervalHours: 24,
  staleAfterMs: 100800000,
  lastError: null
}

/system/ingestion/lastRunByCategory/telegram: {
  timestamp: 1702505400000,
  articlesIngested: 45,
  channelsChecked: 8,
  status: "success" | "empty" | "failed",
  expectedIntervalHours: 24,
  staleAfterMs: 100800000,
  lastError: "error message if failed"
}
```

### Global Health Summary

One-glance system status at `/system/ingestion/healthSummary/latest`:

```javascript
{
  healthy: true | false,
  timestamp: 1702510000000,
  failingCategories: [],  // e.g., ["analysis", "tier1_missing"]
  categoryStatus: {
    wire: { status: "success", lastRun: ..., ageHours: 2.5, stale: false },
    news: { status: "success", ... },
    analysis: { status: "success", ... },
    telegram: { status: "success", ... }
  },
  tier1Present: true,
  lastAssessmentTime: 1702509000000
}
```

**Pi should check 4 invariants:**
1. `timestamp` is fresh (within `staleAfterMs`)
2. `status` is not "failed" or "low_coverage" 
3. `tier1Present === true`
4. Recent assessments have `articlesUsed >= 6`

---

## Migration Steps

### Step 1: Backup Current Data

```bash
# Export current data via Firebase Console or CLI
firebase database:get /osint_packets > backup_osint_packets.json
firebase database:get /raw_articles > backup_raw_articles.json
firebase database:get /intel/longform > backup_longform.json
```

### Step 2: Deploy New Files

Copy these files to `functions/src/modules/`:
- `unified-ingestion.ts`
- `assessment-data.ts`
- `deep-assessment-v3.ts`

### Step 3: Update index.ts

Add new exports:
```typescript
// NEW: Unified Ingestion
export {
  ingest,
  testExtract,
  ingestionStatus,
  systemHealth,
  scheduledWireIngestion,
  scheduledNewsIngestion,
  scheduledAnalysisIngestion,
  scheduledTelegramIngestion,
  scheduledHealthCheck
} from './modules/unified-ingestion';

// NEW: Assessment V3
export {
  getDeepAssessmentV3,
  batchDeepAssessV3,
  auditAssessment
} from './modules/deep-assessment-v3';
```

### Step 4: Build and Deploy

```bash
cd functions
npm run build
firebase deploy --only functions:ingest,functions:testExtract,functions:ingestionStatus,functions:systemHealth,functions:scheduledWireIngestion,functions:scheduledNewsIngestion,functions:scheduledAnalysisIngestion,functions:scheduledTelegramIngestion,functions:scheduledHealthCheck,functions:getDeepAssessmentV3,functions:batchDeepAssessV3,functions:auditAssessment
```

### Step 5: Test New System

```powershell
# Test extraction
(curl "https://us-central1-anrtestmap.cloudfunctions.net/testExtract?url=https://www.reuters.com/world/some-article").Content

# Test ingestion
(curl "https://us-central1-anrtestmap.cloudfunctions.net/ingest?source=reuters.com&limit=3").Content

# Test status
(curl "https://us-central1-anrtestmap.cloudfunctions.net/ingestionStatus").Content

# Test assessment with full context
(curl -X POST "https://us-central1-anrtestmap.cloudfunctions.net/getDeepAssessmentV3" -H "Content-Type: application/json" -d '{"region":"ukraine","marketId":"your-market-id"}').Content
```

### Step 6: Verify Data Quality

```powershell
# Check that articles have full text
(curl "https://us-central1-anrtestmap.cloudfunctions.net/ingestionStatus").Content | ConvertFrom-Json

# Audit an assessment
(curl "https://us-central1-anrtestmap.cloudfunctions.net/auditAssessment?region=ukraine&marketId=your-market-id").Content
```

### Step 7: Disable Old Scheduled Functions

In Firebase Console → Functions, disable these scheduled functions:
- `dailyFullTextIngestion`
- `dailyISWIngestion`
- `dailyThinkTankScrape`
- Any old scraper schedules

OR delete them entirely:
```bash
firebase functions:delete dailyFullTextIngestion
firebase functions:delete dailyISWIngestion
firebase functions:delete dailyThinkTankScrape
```

### Step 8: Remove Old Exports from index.ts

Comment out or remove these exports:
```typescript
// DEPRECATED - Remove these
// export { dailyFullTextIngestion, ingestArticle, testExtraction, listSources, sourceHealth } from './modules/full-text-ingestion';
// export { dailyISWIngestion, systemHealthCheck, triggerIngestion } from './modules/scheduled-ingestion';
// export { fullBackfillISW, backfillMissingISW } from './modules/isw-audit';
```

### Step 9: Update Frontend (if needed)

If your frontend calls assessment APIs, update:
```javascript
// Old
const response = await fetch('/getDeepAssessmentV2', { ... });

// New  
const response = await fetch('/getDeepAssessmentV3', { ... });
```

The response format is backwards compatible, but V3 includes:
- `_audit` field with complete source attribution
- More detailed `reasoning` based on full text
- `_version: 'v3-full-text'`

---

## Database Schema Changes

### New Primary Location: /articles/{id}

```javascript
/articles/{articleId}: {
  id: "reuters-com-1702500000000-abc123",
  url: "https://www.reuters.com/...",
  canonicalUrl: "https://reuters.com/...",
  
  source: "Reuters",
  sourceDomain: "reuters.com",
  sourceType: "wire",  // wire | analysis | news | telegram | government
  reliability: 0.92,
  reliabilityTier: "tier1",  // tier1 | tier2 | tier3
  
  title: "Article Title",
  fullText: "COMPLETE ARTICLE TEXT - EVERY WORD...",  // 500-5000+ words
  rawHtml: "<html>...</html>",  // For re-extraction if needed
  wordCount: 1234,
  
  regions: ["ukraine", "russia"],
  publishedAt: 1702400000000,
  fetchedAt: 1702500000000,
  
  audit: {
    extractionMethod: "selectors",
    selectorsUsed: [".article-body p"],
    contentHash: "abc123def456",
    fetchDurationMs: 1234
  }
}
```

### Index by Region: /articles_by_region/{region}/{articleId}

```javascript
/articles_by_region/ukraine/{articleId}: {
  title: "...",
  source: "Reuters",
  reliability: 0.92,
  wordCount: 1234,
  publishedAt: ...,
  fetchedAt: ...
}
```

### Ingestion Logs: /ingestion_runs/{runId}

```javascript
/ingestion_runs/{runId}: {
  id: "reuters-com-1702500000000",
  startedAt: 1702500000000,
  completedAt: 1702500030000,
  source: "Reuters",
  trigger: "scheduled",
  
  stats: {
    articlesFound: 15,
    articlesIngested: 10,
    articlesDuplicate: 4,
    articlesFailedExtraction: 1,
    totalWordsIngested: 12345
  },
  
  articles: [
    { url: "...", status: "ingested", wordCount: 1234 },
    { url: "...", status: "duplicate" },
    { url: "...", status: "failed", error: "Extraction failed" }
  ],
  
  errors: []
}
```

---

## Old Data (What to Keep)

### Keep for Historical Reference
- `/raw_articles/isw/` - 304 ISW reports with full text
- `/intel/longform/` - Think tank reports

### Can Delete After Verification
- `/osint_packets/` - Old snippets (useless for assessment)
- Old content hashes that reference snippet data

### Migrate If Needed
If you want historical ISW data in new format:
```javascript
// One-time migration script
const oldIsw = await db.ref('raw_articles/isw').once('value');
for (const [id, data] of Object.entries(oldIsw.val())) {
  await db.ref(`articles/isw-migrated-${id}`).set({
    ...data,
    sourceDomain: 'understandingwar.org',
    sourceType: 'analysis',
    reliabilityTier: 'tier1',
    audit: { extractionMethod: 'migrated-from-v1', ... }
  });
}
```

---

## Verification Checklist

- [ ] New functions deployed and responding
- [ ] `ingest?source=reuters.com` returns articles with 500+ words
- [ ] `testExtract?url=...` shows full article text
- [ ] `ingestionStatus` shows article counts
- [ ] `getDeepAssessmentV3` includes `_audit` field
- [ ] Assessment reasoning cites specific sources
- [ ] Old scheduled functions disabled
- [ ] Old exports removed from index.ts

---

## Rollback Plan

If issues occur:

1. Re-enable old scheduled functions in Firebase Console
2. Restore old exports in index.ts
3. Deploy: `firebase deploy --only functions`

The old data (`osint_packets`, `raw_articles`) is not modified, so rollback is safe.

---

## Timeline

| Day | Action |
|-----|--------|
| 1 | Deploy new functions alongside old |
| 1 | Test new ingestion and assessment |
| 2 | Run parallel for 24h, compare results |
| 3 | Disable old scheduled functions |
| 4 | Remove old exports |
| 7 | Delete old functions if stable |

---

## Support

If you encounter issues:
1. Check Firebase Functions logs
2. Verify API keys (GEMINI_API_KEY)
3. Check network egress allowlist
4. Review ingestion_runs for detailed errors

---

## Raspberry Pi Auditor Setup

The Pi acts as an independent referee - read-only monitoring of ingestion health.

### Prerequisites

- Raspberry Pi (any model with network)
- Node.js 18+ installed
- Firebase Admin SDK credentials

### Installation

```bash
# On your Pi
mkdir ~/ingestion-auditor
cd ~/ingestion-auditor
npm init -y
npm install firebase-admin node-cron

# Create credentials file
# Download from Firebase Console > Project Settings > Service Accounts
# Save as ~/ingestion-auditor/serviceAccountKey.json
```

### Auditor Script

Create `~/ingestion-auditor/auditor.js`:

```javascript
const admin = require('firebase-admin');
const cron = require('node-cron');

// Initialize Firebase
const serviceAccount = require('./serviceAccountKey.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://YOUR-PROJECT.firebaseio.com'
});

const db = admin.database();

// Configuration
const CATEGORIES = ['wire', 'news', 'analysis', 'telegram'];
const STALE_BUFFER_MS = 4 * 60 * 60 * 1000;  // 4 hours extra buffer
const MIN_VALID_ARTICLES = 6;
const ALERT_WEBHOOK = process.env.ALERT_WEBHOOK || null;  // Optional Slack/Discord

async function sendAlert(message) {
  console.error(`🚨 ALERT: ${message}`);
  
  if (ALERT_WEBHOOK) {
    try {
      await fetch(ALERT_WEBHOOK, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: message })
      });
    } catch (e) {
      console.error('Failed to send webhook alert:', e.message);
    }
  }
}

async function checkIngestionHealth() {
  console.log(`\n[${new Date().toISOString()}] Running health check...`);
  
  const now = Date.now();
  const issues = [];
  
  // Check 1: Category freshness and status
  for (const category of CATEGORIES) {
    try {
      const snap = await db.ref(`system/ingestion/lastRunByCategory/${category}`).once('value');
      const data = snap.val();
      
      if (!data) {
        issues.push(`${category}: Never run`);
        continue;
      }
      
      const staleAfter = data.staleAfterMs || (28 * 60 * 60 * 1000);
      const isStale = (now - data.timestamp) > staleAfter;
      const ageHours = Math.round((now - data.timestamp) / (1000 * 60 * 60) * 10) / 10;
      
      if (isStale) {
        issues.push(`${category}: STALE (${ageHours}h old, limit ${staleAfter / (1000 * 60 * 60)}h)`);
      }
      
      if (data.status === 'failed') {
        issues.push(`${category}: FAILED - ${data.lastError || 'unknown error'}`);
      }
      
      if (data.status === 'low_coverage') {
        issues.push(`${category}: LOW COVERAGE (${data.averageCoverage || 'unknown'})`);
      }
      
      if (data.status === 'empty') {
        issues.push(`${category}: EMPTY (0 articles ingested)`);
      }
      
      console.log(`  ${category}: ${data.status} (${ageHours}h ago, ${data.articlesIngested} articles)`);
      
    } catch (e) {
      issues.push(`${category}: Check failed - ${e.message}`);
    }
  }
  
  // Check 2: Global health summary
  try {
    const healthSnap = await db.ref('system/ingestion/healthSummary/latest').once('value');
    const health = healthSnap.val();
    
    if (health && !health.healthy) {
      issues.push(`System unhealthy: ${health.failingCategories?.join(', ')}`);
    }
    
    if (health && !health.tier1Present) {
      issues.push('No tier1 sources in last 24h');
    }
    
    console.log(`  Global health: ${health?.healthy ? 'OK' : 'UNHEALTHY'}`);
    
  } catch (e) {
    issues.push(`Health check failed: ${e.message}`);
  }
  
  // Check 3: Sample recent assessments
  try {
    const assessSnap = await db.ref('assessmentHistory')
      .orderByChild('timestamp')
      .limitToLast(5)
      .once('value');
    
    const assessments = assessSnap.val();
    if (assessments) {
      for (const [region, markets] of Object.entries(assessments)) {
        for (const [marketId, data] of Object.entries(markets as any)) {
          const latest = Object.values(data as any).pop() as any;
          
          if (latest.articlesUsed < MIN_VALID_ARTICLES) {
            issues.push(`Assessment ${region}/${marketId}: Only ${latest.articlesUsed} articles (min ${MIN_VALID_ARTICLES})`);
          }
        }
      }
    }
    
  } catch (e) {
    console.log(`  Assessment sampling skipped: ${e.message}`);
  }
  
  // Report results
  if (issues.length > 0) {
    const message = `INGESTION ISSUES DETECTED:\n${issues.map(i => `• ${i}`).join('\n')}`;
    await sendAlert(message);
  } else {
    console.log('  ✅ All checks passed');
  }
  
  // Write Pi audit log
  await db.ref('system/pi_audit/latest').set({
    timestamp: now,
    issuesFound: issues.length,
    issues: issues.length > 0 ? issues : null
  });
  
  return issues;
}

// Run every hour
cron.schedule('0 * * * *', () => {
  checkIngestionHealth().catch(console.error);
});

// Also run on startup
console.log('🔍 Pi Auditor starting...');
checkIngestionHealth().catch(console.error);

// Keep process alive
process.on('SIGINT', () => {
  console.log('Shutting down...');
  process.exit(0);
});
```

### Running the Auditor

```bash
# Test run
node auditor.js

# Run as service (recommended)
npm install -g pm2
pm2 start auditor.js --name "ingestion-auditor"
pm2 startup  # Auto-start on boot
pm2 save
```

### Optional: Slack/Discord Alerts

```bash
# Set webhook URL
export ALERT_WEBHOOK="https://hooks.slack.com/services/YOUR/WEBHOOK/URL"
pm2 restart ingestion-auditor --update-env
```

### What the Pi Checks

| Check | Condition | Alert |
|-------|-----------|-------|
| **Staleness** | `timestamp > staleAfterMs` | "{category}: STALE" |
| **Failures** | `status === 'failed'` | "{category}: FAILED" |
| **Low Coverage** | `status === 'low_coverage'` | "{category}: LOW COVERAGE" |
| **Tier1 Missing** | `!tier1Present` | "No tier1 sources in last 24h" |
| **Evidence Pack** | `articlesUsed < 6` | "Assessment with <6 articles" |

### Pi Audit Logs

The Pi writes its own audit trail to Firebase:

```
/system/pi_audit/latest: {
  timestamp: 1702500000000,
  issuesFound: 0,
  issues: null
}
```

This lets you verify the Pi itself is running.
