# Altai Firebase Modules - PoA & Sentinel

These files add the verification system to your Firebase Cloud Functions.

## Files

| File | Purpose |
|------|---------|
| `receipts.ts` | Receipt emitter, types, and verification utilities |
| `poa-endpoints.ts` | Public ledger API endpoints |
| `cloud-sentinel.ts` | Backup watchdog (runs in Firebase) |
| `smartAssessmentTrigger.ts` | Intelligent assessment scheduling |
| `INDEX_EXPORTS.ts` | What to add to your index.ts |

## Installation

### 1. Copy files to your project

```
functions/src/modules/
├── receipts.ts
├── poa-endpoints.ts
├── cloud-sentinel.ts
└── smartAssessmentTrigger.ts
```

### 2. Add exports to index.ts

Copy the contents of `INDEX_EXPORTS.ts` into your `functions/src/index.ts`

### 3. Set Discord webhook secret

```powershell
firebase functions:secrets:set DISCORD_WEBHOOK_URL
# Paste your webhook URL when prompted
```

### 4. Deploy

```powershell
firebase deploy --only functions
```

## Testing

### Test heartbeat

```bash
curl https://us-central1-anrtestmap.cloudfunctions.net/triggerHeartbeat
```

### View public ledger

```bash
curl https://us-central1-anrtestmap.cloudfunctions.net/getSystemLedger
```

### Test sentinel (dry run)

```bash
curl "https://us-central1-anrtestmap.cloudfunctions.net/triggerSentinelCheck?dryRun=true"
```

### Check sentinel status

```bash
curl https://us-central1-anrtestmap.cloudfunctions.net/getSentinelStatus
```

## Instrumenting Your Functions

To emit receipts from your existing functions, use the `withReceipt` wrapper:

```typescript
import { withReceipt } from './receipts';

// Wrap your function logic
export const myFunction = onRequest(async (req, res) => {
  const { result, receipt } = await withReceipt({
    receiptType: 'SCRAPER_RUN',
    component: 'scrapers',
    functionName: 'myFunction',
    inputs: { /* your inputs */ }
  }, async () => {
    // Your existing logic here
    const data = await doSomething();
    
    return {
      outputs: data,
      metrics: {
        itemsProcessed: data.length
      }
    };
  });

  res.json({ success: true, data: result });
});
```

## Endpoints Summary

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/getSystemLedger` | GET | Public system health dashboard |
| `/verifyReceiptChainEndpoint` | GET | Verify receipt chain integrity |
| `/getReceiptByHash` | GET | Look up specific receipt |
| `/getRecentReceipts` | GET | Recent activity feed |
| `/triggerHeartbeat` | POST | Emit manual heartbeat |
| `/getSentinelStatus` | GET | Sentinel status and history |
| `/triggerSentinelCheck` | POST | Manual sentinel check |
| `/smartTriggerNow` | POST | Smart assessment trigger |

## Scheduled Functions

| Function | Schedule | Purpose |
|----------|----------|---------|
| `systemHeartbeat` | Every 15 min | Emit health pulse |
| `checkCadenceAlerts` | Every 30 min | Check for violations |
| `cloudSentinelCheck` | Every 15 min | Backup watchdog |
| `smartTriggerHourly` | Every hour | Check high-volume markets |
| `smartTriggerDaily` | 6 AM UTC | Full assessment scan |
