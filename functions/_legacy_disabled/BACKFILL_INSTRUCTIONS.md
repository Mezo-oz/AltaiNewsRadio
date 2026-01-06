# OSINT Source Normalization Backfill

## Execution Instructions

### Option 1: Via HTTP Endpoint (Recommended for Production)

After deploying the functions:

```bash
# Step 1: Deploy
firebase deploy --only functions

# Step 2: Dry run first (see what would change)
curl -X POST https://YOUR_PROJECT.cloudfunctions.net/hygieneOsintSources \
  -H "Content-Type: application/json" \
  -d '{"dryRun": true, "days": 14}'

# Step 3: Execute backfill
curl -X POST https://YOUR_PROJECT.cloudfunctions.net/hygieneOsintSources \
  -H "Content-Type: application/json" \
  -d '{"dryRun": false, "days": 14}'

# Step 4: Verify
curl -X POST https://YOUR_PROJECT.cloudfunctions.net/diagPrecursorTier \
  -H "Content-Type: application/json" \
  -d '{"region": "ukraine", "marketId": "russia-x-ukraine-ceasefire-before-2027"}'
```

### Option 2: Via Local Script

```bash
cd functions

# Install dependencies
npm install

# Dry run (see what would change)
npx ts-node src/scripts/backfill-osint-sources.ts --dry-run

# Execute backfill (14 days)
npx ts-node src/scripts/backfill-osint-sources.ts

# Specific region only
npx ts-node src/scripts/backfill-osint-sources.ts --region ukraine

# Custom window (7 days)
npx ts-node src/scripts/backfill-osint-sources.ts --days 7
```

## What Gets Updated

**ONLY packets matching ALL of these conditions:**
- timestamp >= now - 14 days
- source === "unknown"

**Resolution priority:**
1. packet.sourceId
2. packet.publisher
3. packet.channelId
4. packet.channel
5. URL inference (last resort)

## Expected Output

```
╔════════════════════════════════════════════════════════════════╗
║                    BACKFILL COMPLETE                           ║
╠════════════════════════════════════════════════════════════════╣
║  Backfill Window:     14 days
║  Packets Scanned:     1247
║  Packets Updated:     312
║  Packets Skipped:     891 (already had source)
║  Still Unknown:       44
╚════════════════════════════════════════════════════════════════╝

=== Source Distribution (Top 15) ===
  isw                    187 ██████████████████████████████
  reuters                 89 ██████████████
  bbc                     56 █████████
  kyiv_independent        42 ███████
  telegram_deepstatemap   38 ██████
  ...
```

## Validation

After backfill, run diagnostics:

```bash
POST /diagPrecursorTier
region=ukraine
marketId=russia-x-ukraine-ceasefire-before-2027
```

**Expected change:**

Before:
```json
{
  "distinctSources": 1,
  "sources": ["unknown"]
}
```

After:
```json
{
  "distinctSources": 4,
  "sources": ["isw", "reuters", "bbc", "telegram_deepstatemap"]
}
```

## What This Does NOT Change

- ❌ No threshold changes
- ❌ No CPA rule changes
- ❌ No probability bounds changes
- ❌ No credibility score changes
- ❌ No packets older than 14 days
- ❌ No packet text or timestamps

## Troubleshooting

**Script fails with "Cannot find module":**
```bash
cd functions && npm install
```

**Firebase auth error:**
```bash
export GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account-key.json
```

**Too many packets / timeout:**
- Use `--days 7` instead of 14
- Run per-region: `--region ukraine`
