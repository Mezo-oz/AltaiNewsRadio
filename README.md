# Altai Intelligence Engine

This system read open-source reporting about active armed conflicts and produced its own probability estimate for prediction-market questions about those conflicts — "will there be a ceasefire in Ukraine by June 30" — along with a written brief explaining the estimate and a comparison to what the market was pricing.

It is no longer running. The hosting cost was more than the project was worth to me.

It exists because prediction markets give you a number without an argument. A market can tell you it prices a ceasefire at 12 percent; it cannot tell you which reporting moved that number, whether the sources agreed, or what would have to happen for the number to change. The interesting question was whether a pipeline reading the same Russian- and Ukrainian-language Telegram channels that analysts read could produce a defensible number of its own, commit to it in writing before the event resolved, and then be scored on it afterward.

The last part is where this project is most honest and least impressive: the scoring machinery was built and never ran. More on that below, under Scoring.

What did work: scheduled ingestion from 21 Telegram channels through a Raspberry Pi relay, deduplication and storage of about 25,000 OSINT packets (`reorganization-log.txt` records a full scan of 25,211), evidence-sufficiency gates that refused to answer when the reporting was too thin, and a two-phase language-model assessment that produced the probability and the narrative in separate calls.

---

## Architecture

```mermaid
flowchart TD
    subgraph sources["Sources"]
        TG["21 Telegram channels"]
        ISW["ISW daily reports"]
        RSS["RSS / wire feeds"]
    end

    PI["Raspberry Pi<br/>Telethon MTProto session"]
    GHA["GitHub Actions<br/>isw_daily.yaml"]
    CF1["Cloud Functions<br/>scheduledWire / News / AnalysisIngestion"]

    TG --> PI
    ISW --> GHA
    RSS --> CF1

    REQ[("RTDB<br/>mtproto_requests")]
    SNAP[("RTDB<br/>mtproto_snapshots")]

    SCHED["scheduledTelegramIngestion<br/>every 15 min"] --> REQ
    REQ --> PI
    PI --> SNAP
    SNAP --> INGEST["ingestMtprotoSnapshots"]

    INGEST --> STORE["storeArticle<br/>3-level dedup + cleanliness"]
    GHA --> STORE
    CF1 --> STORE

    STORE --> CANON[("RTDB osint_packets<br/>country / packetId")]

    CANON --> CTX["buildAssessmentContext"]
    CTX --> G1{"abstention gate"}
    G1 -->|insufficient| SKIP["skip record written"]
    G1 -->|pass| G2{"precursor gate<br/>evidence mass"}
    G2 -->|tier NONE| SKIP
    G2 -->|pass| PROBE{"probe mode<br/>cheap pre-screen"}
    PROBE -->|not worth it| SKIP
    PROBE -->|run| P1["Phase 1: Gemini<br/>probability + prior clamp"]
    P1 --> DA{"divergence 30pp or more<br/>from market?"}
    DA -->|yes| ADV["Devil's Advocate<br/>may lower confidence"]
    DA -->|no| P2
    ADV --> P2["Phase 2: Gemini<br/>narrative brief"]

    P2 --> OUT[("RTDB polymarketMarkets<br/>region / id / deepAssessment")]
    P2 --> RUNS[("RTDB runs / runId")]
    RUNS --> METRICS[("metrics/daily")]

    OUT --> API["getMarketAssessment (public)<br/>probeAssessment, deepAssessV4 (API key)"]
    API --> WEB["React SPA on Firebase Hosting"]
```

Firebase project `anrtestmap`. Realtime Database is the primary store; Firestore holds API keys in a separate database named `anrai` (`functions/src/api/firestore/getApiKeysDb.ts`). Cloud Functions on Node 20, configured in `firebase.json`. Gemini does both assessment phases; OpenAI provides embeddings for the retrieval layer; Polymarket's gamma API supplies the markets; Stripe, SendGrid and Discord handle billing, mail and alerting.

---

## Telegram ingestion over MTProto

This is the part of the system with the most engineering in it, and the constraints are not obvious until you hit them.

The naive design is a Cloud Function that calls the Telegram API on a schedule. That fails three ways. MTProto authenticates a *user session* rather than an API key, and the session file has to survive process restarts — Cloud Functions have no durable local disk and scale horizontally, so one session ends up used from many IP addresses at once, which is what a stolen account looks like. Telegram rate-limits per account, not per request, and enforces it by returning a `FloodWaitError` that names a sleep duration it chose; a function with a 540-second ceiling cannot honor a multi-minute wait. And a channel you are reading can rename itself between one poll and the next.

So the architecture inverts. Cloud Functions never talk to Telegram. `scheduledTelegramIngestion` runs every 15 minutes and writes fetch *requests* to `mtproto_requests/telegram/{target}/{ts}` in the database (`functions/src/modules/unified-ingestion/schedulers/scheduledTelegramIngestion.ts:33`). A single always-on Raspberry Pi holds the one session, drains the queue, and writes *snapshots* back to `mtproto_snapshots/`. The database is the API boundary. `ingestMtprotoSnapshots` picks them up on the cloud side (`functions/src/modules/unified-ingestion/mtproto/ingestMtprotoSnapshots.ts:64`).

Around that boundary:

A 30-minute per-channel rate limit, checked before a request is enqueued at all (`functions/src/modules/unified-ingestion/mtproto/requestMtprotoIngestion.ts:28`). Requests that the Pi never picked up expire after 30 minutes, so a dead Pi leaves no zombie `pending` records (`functions/src/modules/unified-ingestion/mtproto/requestMtprotoIngestion.ts:55`). On the Pi side, 30 to 120 seconds of jitter between actions and a ceiling of 10 forwards per minute (`pi_scripts/forwarder.py:121-123`). `FloodWaitError` is caught, slept for the exact duration Telegram asked for, and then given *additional* jitter before a single retry — not a loop (`pi_scripts/forwarder.py:1532-1546`).

Channel churn is handled by separating a channel's identity from its address. The registry in `functions/src/modules/telegram-sources.ts` stores a `telegramUsername` and an optional numeric `telegramId`, and `getTelegramTarget()` prefers the numeric ID because usernames get changed, dropped and squatted. The registry key is deliberately not the fetch target: the key is `meduza`, the target is `meduzalive`. `PI_WORKER_SPEC.md` exists because an earlier version of the Pi worker fetched using the registry key and produced a run of `No user has "astrapress" as username` errors.

`pi_scripts/forwarder.py:56-67` is a list of things not to add to the forwarder — no backfill on startup, no history scanning, no parallel workers, no raising the rate ceiling, no "smart retry" beyond one attempt. It reads the way it does because the constraints were learned rather than designed.

One further thing that only shows up with non-English sources. The obvious way to detect a failed extraction is the ratio of letters to total characters — if it's low, you probably scraped navigation chrome instead of an article. Tuned on English that threshold lands around 0.55. Applied to Russian-language military reporting it discards most of the corpus, because that reporting is genuinely dense with coordinates, unit designations, hashtags and timestamps. `functions/src/modules/unified-ingestion/extraction/contentCleanliness.ts:38-43` detects the script first and sets the threshold per script: 0.55 for Latin, 0.15 for Cyrillic, 0.10 for Arabic, 0.05 for CJK. Registry entries can also set `bypassQuarantine`, and MTProto content logs cleanliness failures without quarantining at all — a channel that was explicitly vetted should not be dropped silently by a heuristic.

---

## Refusing to answer

Two gates run before any model call, and both can end the assessment.

`checkPreAssessmentAbstention` (`functions/src/modules/deep-assessment-v4/abstention-gate.ts:123`) checks article count, word count, distinct sources, how many of those sources are on a known-source list, and whether anything at all arrived in the last 24 hours. Markets whose question contains kinetic language — invasion, strike, mobilization — get stricter thresholds and additionally have to show kinetic indicators in the evidence itself.

`evaluatePrecursorGate` (`functions/src/modules/precursor/precursor-gate.ts:192`) then sorts the evidence into `NONE`, `PRECURSOR_ONLY` or `CONFIRMATORY`. The sort is by "evidence mass" — signals weighted by source reliability, signal strength, recency and source diversity — rather than by raw signal count, so ten reposts of one claim do not outweigh two independent reports.

When either gate fails the system writes a skip record and produces no forecast. This is the design decision I'd defend hardest. A forecasting system that always returns a number is easy to build and worthless, because its outputs on thin evidence are indistinguishable from its outputs on good evidence.

---

## Scoring

The intended measure was the Brier score. It is the squared difference between the probability you stated and what actually happened, coded 1 for yes and 0 for no, averaged over resolved questions (`functions/src/modules/shadowScores/computeBrier.ts:35`). Zero is perfect, one is maximally wrong, and saying 50 percent about everything scores 0.25. It penalizes being confident and wrong much harder than being uncertain and wrong, which is the property you want from a forecaster.

There are three things a Brier score cannot tell you, and they matter more here than the formula.

It does not separate two different ways of being good. A forecaster can be well calibrated — when they say 30 percent, things happen 30 percent of the time — while having no ability to tell high-probability events from low-probability ones. Brier collapses both into one number. Reliability diagrams, which is what `functions/src/modules/shadowScores/computeCalibration.ts` builds, are the tool that separates them, and they need enough resolved questions per probability bucket to be readable. The implementation uses ten buckets (`functions/src/modules/shadowScores/types.ts:193`). Ten buckets over a few dozen resolved markets gives you buckets with one or two entries, and a bucket with two entries has an observed frequency of 0, 50 or 100 percent no matter how good the forecast was. You cannot distinguish skill from noise at that sample size, and neither could this system.

It says nothing about question selection. Most geopolitical prediction-market questions resolve "no," because most proposed dramatic events do not happen. A model that says 5 percent to everything will post an excellent Brier score and be useless. Comparing against the market price rather than against zero is the partial fix, and it is why `_delta` is recorded on every assessment, but it is only partial.

And it is retrospective in a way that flatters whoever chose the sample. Scoring the markets that happened to resolve during the window the system was running is not the same as scoring a pre-committed set.

Now the part that matters for reading this repository honestly: **this system never produced a Brier score in production.**

The scoring code is real and reads correctly. It was also never wired to an input. Two independent implementations exist. The first, `functions/src/modules/shadowScores/`, is complete — Brier, directional accuracy, ten calibration buckets, a daily scheduled job — and is not exported from `functions/src/index.ts`, which is the sole deploy manifest, so it never deployed. Its input would have been probability snapshots written under a feature flag that reads `process.env.AIE_PROB_SNAPSHOT_V1` (`functions/src/snapshottingV1/flag.ts:2`); that variable appears in no config file, script or document in this repo, so the snapshots were never written either.

The second implementation, `functions/src/modules/replay/evaluation.ts:25`, did deploy and ran weekly. It reads resolved outcomes from `market_outcomes/`, which is populated only by `resolveMarketOutcome` — a manual HTTP call with a free-text notes field (`functions/src/modules/replay/outcome-store.ts:29`). The automated Polymarket resolution poller that would have populated it, `scheduledResolutionPoll` (`functions/src/modules/resolution/pollPolymarketResolutions.ts:176`), is also absent from `functions/src/index.ts`. Its fallback path for finding a stored forecast looks for a field named `newProbability` (`functions/src/modules/replay/evaluation.ts:185`) which the V4 assessment writer never sets — it writes `probability`. That branch is dead.

So: the pipeline committed forecasts in writing, with timestamps and hashes, which is the hard half of being scorable. The easy half — ingesting the answers — was never finished. I would rather say that plainly than publish a calibration curve built from a handful of hand-entered outcomes.

What did run and does have data behind it is drift monitoring. Every assessment appended a record to `runs/{runId}` with base rate, delta, final probability, confidence and evidence counts (`functions/src/modules/replay/drift-monitor.ts:28`), aggregated nightly into `metrics/daily/{date}`. That tracks whether the system's behavior changed over time. It does not tell you whether the system was right.

---

## What is built and not running

Beyond the scoring path, a substantial amount of this repository is written, compiles, and is not deployed, because `functions/src/index.ts` was deliberately trimmed to a minimal export set for a deploy that kept failing on cold-start dependency loading — the comment block at the top of that file says so, and lines 722 to 960 are the commented-out remainder. Not wired: the hourly Polymarket market refresh (`functions/src/modules/polymarket.ts:129`), the entire `src/api/handlers/` and `src/api/registries/` layer, `src/controllers/`, `src/newsletter/`, `src/analytics/`, `src/backtesting/`, the nine-provider retrieval layer under `src/narrative/multi-provider-retrieval/`, and the learning bridge in `src/bridge/` — the last of which is switched off on purpose and hardcodes `enabled: false` regardless of gate results (`functions/src/bridge/evaluateBridge.ts:109`). The RAG layer is enabled in config and queries a Firestore collection that nothing in this repo writes to, so it returns empty and the assessment proceeds without it. `functions/_legacy_disabled/` holds forty JavaScript files that are prior versions of modules now living in `src/`. The scheduler in `functions/src/modules/scheduled/assessment-scheduler.ts:42` has `// TODO: Implement` where the assessment call should be; production assessments ran through the `opsRunAssessments` HTTP endpoint instead, triggered externally.

---

## Repository layout

`functions/src/` is the backend. `modules/unified-ingestion/` is ingest, `modules/deep-assessment-v4/` is the two-phase assessment, `modules/precursor/` and `modules/deep-assessment-v4/abstention-gate.ts` are the gates, `modules/shadowScores/` and `modules/replay/` are the two scoring implementations, `api/` is the HTTP surface. `src/` is the React frontend, built to `web-dist/`. `pi_scripts/` is everything that runs on the Raspberry Pi. `docs/` holds the operator runbook and the tiering plan that describes what the system was and was not allowed to do to itself.

Data model, all Realtime Database: `osint_packets/{country}/{packetId}` is the canonical ingest sink and the only path the writers are allowed to target (`functions/src/modules/canonical-write.ts:77`). `polymarketMarkets/{region}/{marketId}/deepAssessment` holds forecasts. `runs/` and `metrics/` hold observability. `shadow_scores/` and `market_outcomes/` are the scoring paths that stayed empty.

## Running it

`npm install && npm run dev` for the frontend against a live Firebase project. `cd functions && npm run build` type-checks the backend. The Pi side needs a Telegram API ID and hash, a phone number, and an interactive first login to create the Telethon session; `pi_scripts/forwarder.py` reads those from a local `.env`.

You cannot usefully run the full pipeline without your own Firebase project, Gemini key and Telegram account. No working credentials are distributed with this repository.
