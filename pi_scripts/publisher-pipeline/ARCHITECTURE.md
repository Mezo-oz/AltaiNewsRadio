# Publisher Signal → Scrape → Intelligence Pipeline

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        PUBLISHER REGISTRY (SOURCE OF TRUTH)                 │
│                                                                             │
│   Reuters, BBC, AP, Al Jazeera, SCMP, PBS, NPR, CSIS, RUSI, ISW...         │
│   Each publisher: xHandles[], indexUrls[], rssUrls[], scrapePolicy         │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                    ┌─────────────────┼─────────────────┐
                    ▼                 ▼                 ▼
          ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
          │   X ACCOUNTS    │ │   SITE INDEXES  │ │   RSS METADATA  │
          │  (official only)│ │  (list pages)   │ │  (title+URL)    │
          └────────┬────────┘ └────────┬────────┘ └────────┬────────┘
                   │                   │                   │
                   └───────────────────┼───────────────────┘
                                       ▼
                    ┌──────────────────────────────────────┐
                    │         PUBLISHER SIGNALS            │
                    │                                      │
                    │   id, publisherId, sourceType,       │
                    │   url, headline, snippet,            │
                    │   region, detectedAt, signalStrength │
                    └─────────────────┬────────────────────┘
                                      │
                                      ▼
                    ┌──────────────────────────────────────┐
                    │       SCRAPE DECISION ENGINE         │
                    │                                      │
                    │   Should we attempt scrape?          │
                    │   - Publisher allows?                │
                    │   - URL looks scrapeable?            │
                    │   - Not recently failed?             │
                    │                                      │
                    │   ONE ATTEMPT ONLY. NO RETRIES.      │
                    └───────────┬──────────────┬───────────┘
                                │              │
                    ┌───────────┘              └───────────┐
                    ▼                                      ▼
          ┌─────────────────────┐              ┌─────────────────────┐
          │   SIGNAL-ONLY PATH  │              │   SCRAPE ATTEMPT    │
          │                     │              │   (Pi / Python)     │
          │   articleAvailable: │              │                     │
          │   false             │              │   timeout: 30s      │
          └──────────┬──────────┘              │   maxAttempts: 1    │
                     │                         └──────────┬──────────┘
                     │                                    │
                     │              ┌─────────────────────┼────────────────────┐
                     │              ▼                                          ▼
                     │    ┌─────────────────────┐                 ┌─────────────────────┐
                     │    │   SCRAPE SUCCESS    │                 │   SCRAPE FAILURE    │
                     │    │                     │                 │                     │
                     │    │   Upgrade to        │                 │   blocked           │
                     │    │   full Article      │                 │   not_found         │
                     │    └──────────┬──────────┘                 │   too_short         │
                     │               │                            │   js_required       │
                     │               │                            └──────────┬──────────┘
                     │               │                                       │
                     │               ▼                                       │
                     │    ┌─────────────────────┐                            │
                     │    │   UPGRADE LOGIC     │                            │
                     │    │                     │                            │
                     │    │   Signal → Article  │                            │
                     │    │   Preserve lineage  │                            │
                     │    └──────────┬──────────┘                            │
                     │               │                                       │
                     └───────────────┼───────────────────────────────────────┘
                                     ▼
                    ┌──────────────────────────────────────┐
                    │         NORMALIZATION LAYER          │
                    │                                      │
                    │   Signal-only → NormalizedRecord     │
                    │   Article     → NormalizedRecord     │
                    │                                      │
                    │   SAME SCHEMA. SAME PATH.            │
                    └─────────────────┬────────────────────┘
                                      ▼
                    ┌──────────────────────────────────────┐
                    │          USEFULNESS LAYER            │
                    │                                      │
                    │   relevance → signalType →           │
                    │   effectiveWeight                    │
                    │                                      │
                    │   (ALREADY IMPLEMENTED)              │
                    └─────────────────┬────────────────────┘
                                      ▼
                    ┌──────────────────────────────────────┐
                    │              FIREBASE                │
                    │                                      │
                    │   /signals/{id}                      │
                    │   /articles/{id}                     │
                    │   /scrape_attempts/{id}              │
                    │   /metrics/publishers/{id}           │
                    └──────────────────────────────────────┘
                                      │
                                      ▼
                    ┌──────────────────────────────────────┐
                    │   ASSESSMENT → FORECASTING →         │
                    │   CALIBRATION                        │
                    │                                      │
                    │   Works with signals OR articles     │
                    │   (GRACEFUL DEGRADATION)             │
                    └──────────────────────────────────────┘
```

## Critical Design Principles

### 1. Signals Are First-Class

The system MUST work if every scrape fails. Signals alone carry:
- Event detection ("something happened")
- Timing ("when it happened")
- Corroboration ("multiple sources report")
- Publisher attribution ("who reported it")

### 2. Scraping Is Optional Enrichment

Scraping provides:
- Full context (nice to have)
- Deeper analysis (nice to have)
- Quote extraction (nice to have)

But it is NEVER required for the pipeline to function.

### 3. One Attempt, No Retries

- Each URL gets ONE scrape attempt
- Failures are logged, not retried
- Failed signals remain usable
- No retry storms, no blocking

### 4. Publisher Registry Is Source of Truth

- Publishers define WHAT we watch
- Not HOW we scrape
- Scrapers are dumb executors
- Registry controls policy

## Firebase Paths

```
/publishers/{publisherId}           # Publisher registry entries
/signals/{signalId}                 # Raw publisher signals
/articles/{articleId}               # Upgraded articles (scrape succeeded)
/normalized/{recordId}              # All records post-normalization
/scrape_attempts/{signalId}         # Scrape attempt logs
/scrape_failures/{publisherId}/{ts} # Failure history per publisher
/metrics/publishers/{publisherId}   # Publisher-level metrics
/metrics/daily/{date}               # Daily aggregate metrics
```

## Failure Modes (All Handled)

| Failure | Response | Data State |
|---------|----------|------------|
| X API down | Skip X signals | Other signals continue |
| Site index 404 | Log, skip publisher | Other publishers continue |
| RSS unreachable | Log, skip | Signals from other sources |
| Scrape blocked | Log, keep signal | articleAvailable: false |
| Scrape timeout | Log, keep signal | articleAvailable: false |
| Scrape JS-required | Log, keep signal | articleAvailable: false |
| Firebase write fails | Retry once, then log | Local backup |
| Pi offline | Skip scraping | Signals still flow |

## Non-Goals (Explicitly NOT Implemented)

- ❌ Learning loops
- ❌ Calibration correction  
- ❌ ML classification
- ❌ Headless browsers
- ❌ Paywall bypassing
- ❌ Proxy rotation
- ❌ X HTML scraping
- ❌ Aggressive retries
