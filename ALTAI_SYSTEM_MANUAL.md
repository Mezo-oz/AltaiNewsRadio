# ALTAI INTELLIGENCE ENGINE (AIE)
## Complete System Manual v1.2

---

# TABLE OF CONTENTS

1. [System Overview](#1-system-overview)
2. [Directory Structure](#2-directory-structure)
3. [Database Architecture](#3-database-architecture)
4. [Core Concepts](#4-core-concepts)
5. [Key TypeScript Types](#5-key-typescript-types)
6. [Component Interactions](#6-component-interactions)
7. [Important Commands](#7-important-commands)
8. [Endpoint Reference](#8-endpoint-reference)
9. [Configuration Files](#9-configuration-files)
10. [Debugging & Troubleshooting](#10-debugging--troubleshooting)

---

# 1. SYSTEM OVERVIEW

## What AIE Does

Altai Intelligence Engine is an automated geopolitical prediction system that:

1. **Ingests** intelligence from multiple sources (ISW, Telegram, RSS, news APIs)
2. **Processes** content through normalization, classification, and signal extraction
3. **Assesses** prediction markets using LLM analysis + epistemic guardrails
4. **Outputs** timestamped probability assessments with cryptographic proofs

## Technology Stack

| Layer | Technology |
|-------|------------|
| Backend | Firebase Cloud Functions (Node.js 20) |
| Database | Firebase Realtime Database (RTDB) |
| Auth | Firebase Auth + Custom API Keys |
| Payments | Stripe |
| LLM | OpenAI GPT-4, Google Gemini |
| Hosting | Firebase Hosting |
| CI/CD | GitHub Actions |

## Core Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           INGESTION LAYER                                   │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │   Telegram   │  │     ISW      │  │  Wire/RSS   │  │    News      │    │
│  │   MTProto    │  │   Scraper    │  │   Feeds     │  │    APIs      │    │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘    │
│         └──────────────────┴─────────────────┴─────────────────┘            │
│                                    │                                         │
│                                    ▼                                         │
│                    ┌───────────────────────────────┐                        │
│                    │    Source Normalization       │                        │
│                    │    (resolvePacketSource)      │                        │
│                    └───────────────┬───────────────┘                        │
│                                    ▼                                         │
│                    ┌───────────────────────────────┐                        │
│                    │   osint_packets/{region}/*    │  ◄── CANONICAL SINK    │
│                    └───────────────────────────────┘                        │
└─────────────────────────────────────────────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          ASSESSMENT LAYER                                    │
│                                                                              │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │                    Deep Assessment V4                                │    │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐ │    │
│  │  │  Pre-Gate   │→ │  Phase 1    │→ │  Guardrails │→ │  Phase 2    │ │    │
│  │  │  Checks     │  │  Analysis   │  │  + Bounds   │  │  Narrative  │ │    │
│  │  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘ │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
│                                     │                                        │
│                                     ▼                                        │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │                    Precursor Evidence Tier                           │    │
│  │  NONE → ABSTAIN | PRECURSOR_ONLY → bounded | CONFIRMATORY → normal  │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
                                     │
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           OUTPUT LAYER                                       │
│                                                                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
│  │  Assessment  │  │  Timestamp   │  │   Pricing    │  │     API      │    │
│  │   Storage    │  │    Proof     │  │   Signal     │  │   Response   │    │
│  └──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘    │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

# 2. DIRECTORY STRUCTURE

## Top Level

```
altai/
├── functions/                 # Firebase Cloud Functions (backend)
│   ├── src/                   # TypeScript source
│   ├── lib/                   # Compiled JavaScript (gitignored)
│   ├── worldModels/           # Geopolitical world models (JSON)
│   ├── package.json           # Dependencies
│   └── tsconfig.json          # TypeScript config
├── src/                       # Frontend source (Vite/React)
├── web-dist/                  # Built frontend
├── firebase.json              # Firebase config
├── database.rules.json        # RTDB security rules
├── firestore.rules            # Firestore security rules
└── *.md                       # Documentation
```

## Functions Source (`functions/src/`)

```
functions/src/
├── index.ts                   # Main entry point (exports all functions)
├── types/                     # TypeScript type definitions
│   └── index.ts               # Core types (Region, OSINTPacket, etc.)
├── utils/                     # Shared utilities
│   └── index.ts               # getDb(), setCorsHeaders(), verifyAuth()
├── modules/                   # Core business logic
│   ├── assessment-data.ts     # Data loading for assessments
│   ├── deep-assessment-v4.ts  # Main assessment engine
│   ├── epistemic-guardrails.ts # Probability clamping & abstention
│   ├── precursor/             # Precursor Evidence Tier system
│   │   ├── types.ts           # Signal types, bounds, rules
│   │   ├── precursor-gate.ts  # Tier evaluation logic
│   │   ├── extract-precursor-signals.ts
│   │   ├── precursor-bounds.ts
│   │   ├── diag-precursor-tier.ts  # Diagnostic endpoint
│   │   └── hygiene-endpoint.ts     # Data hygiene tools
│   ├── hardening/             # V1 hardening guardrails
│   │   ├── assessment-outcome.ts
│   │   ├── source-identity.ts
│   │   └── ...
│   ├── unified-ingestion/     # Article ingestion system
│   │   ├── storage/           # storeArticle.ts
│   │   ├── sources/           # Source registries
│   │   └── schedulers/        # Scheduled ingestion
│   ├── telegram-api.ts        # Telegram MTProto integration
│   ├── stripe.ts              # Payment processing
│   ├── calibration.ts         # Prediction calibration tracking
│   └── ...
├── api/                       # HTTP API endpoints
│   ├── public/                # Public endpoints
│   └── keys/                  # API key management
├── alerts/                    # Monitoring & alerting
├── scripts/                   # One-off maintenance scripts
└── worldModels/               # See worldModels section
```

## World Models (`functions/worldModels/`)

```
worldModels/
├── WORLD_MODELS_INDEX.json    # Index of all models
├── ukraine/
│   ├── actors.json            # Key actors, objectives, constraints
│   ├── scenarios.json         # Possible outcome scenarios
│   ├── indicators.json        # Observable indicators
│   └── timeline.json          # Key events timeline
├── israel/
├── iran/
├── china/
├── gaza/
├── yemen/
├── syria/
├── regime/                    # Generic regime change models
├── conflict/                  # Generic conflict models
└── nonstate/                  # Non-state actor models
```

---

# 3. DATABASE ARCHITECTURE

## Firebase Realtime Database (RTDB)

### Primary Data Paths

| Path | Purpose | Write Frequency |
|------|---------|-----------------|
| `osint_packets/{region}/*` | **Canonical OSINT storage** | High (ingestion) |
| `osint_packets/{region}/packets/*` | Legacy nested path (deprecated) | Migration only |
| `polymarketMarkets/{region}/{marketId}` | Market data + assessments | Medium |
| `polymarketMarkets/{region}/{marketId}/deepAssessment` | Full assessment output | On assessment |
| `polymarketMarkets/{region}/{marketId}/assessment` | Quick assessment summary | On assessment |

### OSINT Packet Structure

```
osint_packets/ukraine/packet-abc123
├── id: "packet-abc123"
├── title: "ISW: Russian forces advance..."
├── summary: "..."
├── fullText: "..."
├── source: "isw"                    # Normalized canonical source
├── sourceRaw: "Institute for..."    # Original source string
├── sourceType: "analysis"           # rss | telegram | isw | manual
├── url: "https://..."
├── region: "ukraine"
├── timestamp: 1704307200000         # Unix ms (also aliased as 'ts')
├── ts: 1704307200000                # Canonical timestamp for queries
├── reliability: 0.85
├── quality: 0.9
├── classification: {
│   ├── eventType: "military"
│   ├── severity: "high"
│   ├── credibilityScore: 0.8
│   └── relevanceScore: 0.9
│ }
└── _sourceHygiene: {                # Added by backfill if applicable
    ├── previousSource: "unknown"
    └── resolvedAt: "2025-01-03T..."
  }
```

### Market Structure

```
polymarketMarkets/ukraine/russia-x-ukraine-ceasefire-before-2027
├── id: "russia-x-ukraine-ceasefire-before-2027"
├── slug: "russia-x-ukraine-ceasefire-before-2027"
├── question: "Will there be a ceasefire...?"
├── description: "..."
├── endDate: "2027-01-01T00:00:00Z"  # Resolution deadline
├── probability: 0.35                 # Current Polymarket price
├── volume: 1500000
├── liquidity: 250000
├── region: "ukraine"
├── resolved: false
├── lastUpdated: 1704307200000
├── assessment: {                     # Quick summary
│   ├── probability: 28
│   ├── confidence: "low"
│   ├── summary: "..."
│   └── generatedAt: 1704307200000
│ }
└── deepAssessment: {                 # Full assessment
    ├── probability: 0.28
    ├── confidence: "low"
    ├── executiveSummary: "..."
    ├── detailedAnalysis: "..."
    ├── precursor: { ... }
    ├── epistemics: { ... }
    ├── pricing: { signal: "SPECULATIVE", ... }
    ├── timestamp: 1704307200000
    └── txHash: "0x..."              # Timestamp proof
  }
```

### System Paths

| Path | Purpose |
|------|---------|
| `system/heartbeat` | Last successful run timestamps |
| `system/ingestion/stats/*` | Ingestion telemetry |
| `system/alertConfig` | Alert configuration |
| `admins/{uid}` | Admin user registry |
| `users/{uid}` | User profiles |
| `calibration/reports/*` | Calibration metrics |
| `ensemble/predictions/*` | Ensemble model outputs |
| `velocity/{marketId}` | Price velocity tracking |

### Database Indexes

```json
// database.rules.json
"osint_packets": {
  "$country": {
    ".indexOn": ["ts"],
    "packets": {
      ".indexOn": ["ts"]
    }
  }
}
```

---

# 4. CORE CONCEPTS

## Evidence Tier System

The Precursor Evidence Tier is the core assessment decision framework:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        EVIDENCE TIER FLOW                               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│   Packets Loaded                                                        │
│        │                                                                │
│        ▼                                                                │
│   ┌────────────────────────────────────────────┐                       │
│   │  Check for CONFIRMATORY signals            │                       │
│   │  (concrete actions, verified events)       │                       │
│   └─────────────────┬──────────────────────────┘                       │
│                     │                                                   │
│         ┌───────────┴───────────┐                                      │
│         │                       │                                      │
│      Found                  Not Found                                  │
│         │                       │                                      │
│         ▼                       ▼                                      │
│   ┌─────────────┐    ┌────────────────────────────────┐               │
│   │CONFIRMATORY │    │  Check for PRECURSOR signals   │               │
│   │ Normal flow │    │  (indirect, early indicators)  │               │
│   └─────────────┘    └─────────────────┬──────────────┘               │
│                                         │                              │
│                          ┌──────────────┴──────────────┐              │
│                          │                             │              │
│                       Found                       Not Found           │
│                          │                             │              │
│                          ▼                             ▼              │
│                   ┌─────────────┐              ┌─────────────┐       │
│                   │PRECURSOR_   │              │    NONE     │       │
│                   │ONLY         │              │   ABSTAIN   │       │
│                   │Bounded prob │              │             │       │
│                   │Low confid.  │              │             │       │
│                   └─────────────┘              └─────────────┘       │
│                                                                       │
└───────────────────────────────────────────────────────────────────────┘
```

### Tier Definitions

| Tier | Definition | Probability Handling |
|------|------------|---------------------|
| **NONE** | No relevant evidence | ABSTAIN (no probability output) |
| **PRECURSOR_ONLY** | Indirect/early indicators only | Bounded to [0.15, 0.40] or similar |
| **CONFIRMATORY** | Concrete verified events | Normal assessment (0.05-0.95) |

### Precursor Signal Types

| Type | Description | Example |
|------|-------------|---------|
| `RHETORIC_SHIFT` | Tone change from key actors | Putin softens language on talks |
| `INFO_OPS` | Disinformation campaigns | Russian media narrative shift |
| `DIPLOMATIC_POSTURE` | Mediator engagement | Turkey hosts delegation |
| `FORCE_POSTURE_HINT` | Partial mobilization signs | Troop movements near border |
| `ECONOMIC_PRESSURE` | Sanctions/energy leverage | New sanctions package |
| `ELITE_SIGNAL` | Insider behavior | Oligarch defection rumors |
| `PUBLIC_OPINION` | Protests, polling | Peace protests in Moscow |
| `THIRD_PARTY_SIGNAL` | UN/multilateral signals | UN Security Council draft |
| `NEGATIVE_EVIDENCE` | Absence of expected signals | No new troops deployed |
| `STRUCTURAL_DIPLOMATIC_CONTEXT` | **DERIVED**: Aggregated context | (computed, not detected) |

## Two-Phase Assessment Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          PHASE 1: ANALYTICAL CORE                       │
├─────────────────────────────────────────────────────────────────────────┤
│  • Cold, mechanical, strict                                             │
│  • Anchors to structural priors                                         │
│  • Applies confidence band clamping                                     │
│  • Outputs structured JSON                                              │
│  • PROBABILITY IS LOCKED AFTER THIS PHASE                               │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                          PHASE 2: SENIOR INTEL BRIEF                    │
├─────────────────────────────────────────────────────────────────────────┤
│  • Calm, professional prose                                             │
│  • CANNOT modify probability                                            │
│  • Explains the judgment                                                │
│  • Uses world models for context                                        │
└─────────────────────────────────────────────────────────────────────────┘
```

## Epistemic Guardrails

Probability is always clamped to prevent overconfidence:

| Guard | Rule |
|-------|------|
| **Hard Clamp** | All probabilities bounded to [0.05, 0.95] |
| **Precursor Bounds** | PRECURSOR_ONLY bounded to narrower range |
| **Base Rate Anchor** | Cannot deviate >30% from historical base rate |
| **Temporal Decay** | Long-dated markets decay toward 50% |

## Source Normalization

All sources are resolved to canonical identifiers at ingestion time:

```typescript
const SOURCE_REGISTRY = {
  'institute for the study of war': 'isw',
  'reuters': 'reuters',
  'associated press': 'ap',
  'bbc': 'bbc',
  'telegram deepstatemap': 'deepstatemap',
  // ... 80+ mappings
};

// Resolution priority:
// 1. sourceId
// 2. publisher
// 3. channelId
// 4. channel
// 5. source
// 6. fallback "unknown"
```

---

# 5. KEY TYPESCRIPT TYPES

## Core Types (`functions/src/types/index.ts`)

### Region

```typescript
export type Region = 
  | 'ukraine' | 'israel' | 'iran' | 'gaza' | 'china' 
  | 'syria' | 'yemen' | 'korea' | 'venezuela' | 'middle_east'
  | 'india_pakistan' | 'thailand_cambodia' | 'south_korea' 
  | 'global' | 'emerging' | string;
```

### OSINTPacket

```typescript
export interface OSINTPacket {
  id: string;
  title: string;
  summary: string;
  content?: string;
  source: string;                    // Normalized canonical source
  sourceType: 'rss' | 'telegram' | 'isw' | 'manual' | 'scraper';
  url?: string;
  region: Region;
  timestamp: number;                 // Unix milliseconds
  reliability: number;               // 0-1
  quality?: number;                  // 0-1, text quality score
  normalized?: boolean;
  classification?: {
    eventType?: string;
    severity?: string;
    credibilityScore?: number;
    relevanceScore?: number;
  };
  crossRegions?: string[];           // Multi-region intel
}
```

### PolymarketMarket

```typescript
export interface PolymarketMarket {
  id: string;
  slug: string;
  question: string;
  description?: string;
  outcomes: PolymarketOutcome[];
  probability: number;               // YES probability 0-1
  volume: number;
  liquidity: number;
  endDate?: string;                  // ISO date string
  resolved: boolean;
  resolution?: 'YES' | 'NO' | null;
  region: Region;
  lastUpdated: number;
  assessment?: MarketAssessment;
  ensemble?: EnsemblePrediction;
}
```

### MarketAssessment

```typescript
export interface MarketAssessment {
  probability: number;               // 0-100 (percentage)
  confidence: 'low' | 'medium' | 'high';
  summary: string;
  reasoning?: string;
  keyFactors?: string[];
  generatedAt: number;
  model: string;
  intelSources?: number;
}
```

## Precursor Types (`functions/src/modules/precursor/types.ts`)

### EvidenceTier

```typescript
export type EvidenceTier = 'NONE' | 'PRECURSOR_ONLY' | 'CONFIRMATORY';
```

### PrecursorSignal

```typescript
export interface PrecursorSignal {
  type: PrecursorSignalType;
  direction: 'UP' | 'DOWN';
  strength: 'WEAK' | 'MODERATE' | 'STRONG';
  credibility: number;               // 0-1
  timestamp: number;
  sourceIds: string[];
  excerpt?: string;
  url?: string;
  rawPacketId?: string;
  derived?: boolean;                 // True for STRUCTURAL_DIPLOMATIC_CONTEXT
}
```

### PrecursorBounds

```typescript
export interface PrecursorBounds {
  min: number;                       // Minimum probability (0-1)
  max: number;                       // Maximum probability (0-1)
  reason: string;
  marketClass?: string;
}
```

### Key Constants

```typescript
export const RECENCY_WINDOWS = {
  CONFIRMATORY_HOURS: 72,            // 3 days
  PRECURSOR_HOURS: 168,              // 7 days
  PRECURSOR_DECAY_HALF_LIFE_HOURS: 48
};

export const SOURCE_DIVERSITY_RULES = {
  MAX_SINGLE_SOURCE_CONTRIBUTION: 0.40,
  MIN_DISTINCT_SOURCES: 2,
  MIN_SIGNAL_COUNT: 2,
  MIN_NET_SCORE: 0.8
};

export const CONTEXTUAL_AGGREGATION_RULES = {  // CPA
  MIN_HORIZON_MONTHS: 6,
  MIN_DISTINCT_TYPES: 3,
  MIN_DISTINCT_SOURCES: 2,
  RECENCY_WINDOW_HOURS: 168
};
```

---

# 6. COMPONENT INTERACTIONS

## Data Flow: Ingestion to Assessment

```
┌──────────────────────────────────────────────────────────────────────────┐
│                         INGESTION FLOW                                   │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  SOURCES                 PROCESSING                  STORAGE             │
│  ───────                 ──────────                  ───────             │
│                                                                          │
│  Telegram ─────┐                                                         │
│  (MTProto)     │         ┌────────────────┐                             │
│                ├────────→│  normalization │                             │
│  ISW Scraper ──┤         │  classification│                             │
│                │         │  deduplication │────────→ osint_packets/     │
│  RSS Feeds ────┤         │  quality score │              {region}/*     │
│                │         └────────────────┘                             │
│  News APIs ────┘                 │                                       │
│                                  │                                       │
│                                  ▼                                       │
│                    ┌─────────────────────────┐                          │
│                    │   Source Normalization  │                          │
│                    │   resolvePacketSource() │                          │
│                    └─────────────────────────┘                          │
│                                  │                                       │
│                                  ▼                                       │
│                    ┌─────────────────────────┐                          │
│                    │  writeCanonicalPacket() │                          │
│                    │  canonical-write.ts     │                          │
│                    └─────────────────────────┘                          │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

## Data Flow: Assessment Pipeline

```
┌──────────────────────────────────────────────────────────────────────────┐
│                        ASSESSMENT FLOW                                   │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  REQUEST                                                                 │
│     │                                                                    │
│     ▼                                                                    │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │ 1. TEMPORAL VALIDITY CHECK                                        │   │
│  │    checkTemporalValidity() - Is market still valid?               │   │
│  └────────────────────────────────┬─────────────────────────────────┘   │
│                                   │                                      │
│                                   ▼                                      │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │ 2. LOAD DATA                                                      │   │
│  │    assessment-data.ts                                             │   │
│  │    - loadPacketsFromOsint(region, maxAgeHours)                   │   │
│  │    - loadArticlesFromIndex(region)                               │   │
│  │    - buildAssessmentContext()                                    │   │
│  └────────────────────────────────┬─────────────────────────────────┘   │
│                                   │                                      │
│                                   ▼                                      │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │ 3. PRECURSOR GATE                                                 │   │
│  │    precursor-gate.ts                                              │   │
│  │    - evaluatePrecursorGate()                                     │   │
│  │    - Extract signals from packets                                 │   │
│  │    - Determine tier: NONE | PRECURSOR_ONLY | CONFIRMATORY        │   │
│  └────────────────────────────────┬─────────────────────────────────┘   │
│                                   │                                      │
│          NONE → ABSTAIN           │           PRECURSOR/CONFIRMATORY    │
│               │                   │                   │                  │
│               ▼                   │                   ▼                  │
│  ┌────────────────────┐           │  ┌──────────────────────────────┐   │
│  │ Return abstention  │           │  │ 4. PHASE 1: ANALYTICAL CORE  │   │
│  │ response           │           │  │    - LLM analysis            │   │
│  └────────────────────┘           │  │    - Prior anchoring         │   │
│                                   │  │    - Probability calculation │   │
│                                   │  └───────────────┬──────────────┘   │
│                                   │                  │                   │
│                                   │                  ▼                   │
│                                   │  ┌──────────────────────────────┐   │
│                                   │  │ 5. EPISTEMIC GUARDRAILS      │   │
│                                   │  │    - Clamp to [0.05, 0.95]   │   │
│                                   │  │    - Apply precursor bounds  │   │
│                                   │  │    - Base rate anchor        │   │
│                                   │  └───────────────┬──────────────┘   │
│                                   │                  │                   │
│                                   │                  ▼                   │
│                                   │  ┌──────────────────────────────┐   │
│                                   │  │ 6. PHASE 2: INTEL BRIEF      │   │
│                                   │  │    - World model context     │   │
│                                   │  │    - Narrative generation    │   │
│                                   │  │    - CANNOT change prob      │   │
│                                   │  └───────────────┬──────────────┘   │
│                                   │                  │                   │
│                                   │                  ▼                   │
│                                   │  ┌──────────────────────────────┐   │
│                                   │  │ 7. TIMESTAMP PROOF           │   │
│                                   │  │    - Hash commitment         │   │
│                                   │  │    - Blockchain anchoring    │   │
│                                   │  └───────────────┬──────────────┘   │
│                                   │                  │                   │
│                                   │                  ▼                   │
│                                   │  ┌──────────────────────────────┐   │
│                                   │  │ 8. STORE & RESPOND           │   │
│                                   │  │    - Write to RTDB           │   │
│                                   │  │    - Return assessment       │   │
│                                   │  └──────────────────────────────┘   │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

## Component Dependencies

```
┌─────────────────────────────────────────────────────────────────────────┐
│                      COMPONENT DEPENDENCIES                             │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  deep-assessment-v4.ts                                                  │
│       │                                                                 │
│       ├──→ assessment-data.ts (data loading)                           │
│       │         └──→ utils/index.ts (getDb)                            │
│       │                                                                 │
│       ├──→ precursor/precursor-gate.ts (tier evaluation)               │
│       │         ├──→ precursor/extract-precursor-signals.ts            │
│       │         ├──→ precursor/precursor-bounds.ts                     │
│       │         └──→ precursor/types.ts (constants)                    │
│       │                                                                 │
│       ├──→ epistemic-guardrails.ts (probability clamping)              │
│       │                                                                 │
│       ├──→ world-model-loader.ts (context for Phase 2)                 │
│       │                                                                 │
│       ├──→ timestamps.ts (cryptographic proofs)                        │
│       │                                                                 │
│       ├──→ pricing.ts (pricing signal classification)                  │
│       │                                                                 │
│       └──→ temporal-validity-guard.ts (market expiry check)            │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

---

# 7. IMPORTANT COMMANDS

## Development

```bash
# Navigate to functions directory
cd functions

# Install dependencies
npm install

# Build TypeScript
npm run build

# Start local emulator
npm run serve
# or
firebase emulators:start --only functions

# View function logs
npm run logs
# or
firebase functions:log

# Run TypeScript compiler in watch mode (optional, for dev)
npx tsc --watch
```

## Deployment

```bash
# Full deploy (build + deploy)
npm run deploy

# Deploy only functions
firebase deploy --only functions

# Deploy specific function
firebase deploy --only functions:deepAssessV4

# Deploy hosting
firebase deploy --only hosting

# Deploy all
firebase deploy
```

## Database Operations

```bash
# View database rules
cat database.rules.json

# Deploy database rules
firebase deploy --only database

# Export database (requires gcloud)
gcloud firestore export gs://YOUR_BUCKET/backup

# View realtime database (via Firebase Console)
# https://console.firebase.google.com/project/YOUR_PROJECT/database
```

## Hygiene & Maintenance Scripts

```bash
cd functions

# Dry run - see what would change
npx ts-node src/scripts/backfill-osint-sources.ts --dry-run

# Execute source backfill (14 days)
npx ts-node src/scripts/backfill-osint-sources.ts

# Specific region only
npx ts-node src/scripts/backfill-osint-sources.ts --region ukraine

# Custom window (7 days)
npx ts-node src/scripts/backfill-osint-sources.ts --days 7
```

## Testing Endpoints (curl)

```bash
# Health check
curl https://YOUR_PROJECT.cloudfunctions.net/ping

# Quick health
curl https://YOUR_PROJECT.cloudfunctions.net/quickHealthCheck

# Deep Assessment
curl -X POST https://YOUR_PROJECT.cloudfunctions.net/deepAssessV4 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -d '{"region": "ukraine", "marketId": "russia-x-ukraine-ceasefire-before-2027"}'

# Diagnostic endpoint (no LLM call)
curl -X POST https://YOUR_PROJECT.cloudfunctions.net/diagPrecursorTier \
  -H "Content-Type: application/json" \
  -d '{"region": "ukraine", "marketId": "russia-x-ukraine-ceasefire-before-2027"}'

# Hygiene - Market Timestamps (dry run)
curl -X POST https://YOUR_PROJECT.cloudfunctions.net/hygieneMarketTimestamps \
  -H "Content-Type: application/json" \
  -d '{"dryRun": true}'

# Hygiene - OSINT Sources (execute)
curl -X POST https://YOUR_PROJECT.cloudfunctions.net/hygieneOsintSources \
  -H "Content-Type: application/json" \
  -d '{"dryRun": false, "days": 14}'
```

---

# 8. ENDPOINT REFERENCE

## Core Assessment Endpoints

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `deepAssessV4` | POST | API Key | Full two-phase assessment |
| `batchDeepAssessV4` | POST | API Key | Batch assessment for region |
| `diagPrecursorTier` | POST | None | Diagnostic (no LLM, fast) |
| `getMarketAssessment` | GET | None | Public assessment retrieval |

## Health & Monitoring

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `ping` | GET | None | Basic health check |
| `quickHealthCheck` | GET | None | System status |
| `getSystemHealth` | GET | Admin | Detailed system health |
| `getPipelineAudit` | GET | Admin | Pipeline audit trail |

## Ingestion Endpoints

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `scheduledMtprotoIngestion` | Scheduled | - | Telegram MTProto ingestion |
| `scheduledWireIngestion` | Scheduled | - | Wire service RSS |
| `scheduledNewsIngestion` | Scheduled | - | News API ingestion |
| `scheduledAnalysisIngestion` | Scheduled | - | Analysis (ISW) ingestion |

## Hygiene Endpoints

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `hygieneMarketTimestamps` | POST | None | Set market endDates |
| `hygieneOsintSources` | POST | None | Backfill source normalization |
| `runDataHygiene` | POST | None | Combined hygiene |

## Payment Endpoints

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `createCheckoutSession` | POST | Firebase Auth | Start Stripe checkout |
| `stripeWebhook` | POST | Stripe Signature | Handle Stripe webhooks |
| `checkSubscription` | POST | Firebase Auth | Check subscription status |
| `createPortalSession` | POST | Firebase Auth | Stripe customer portal |

## API Key Management

| Endpoint | Method | Auth | Purpose |
|----------|--------|------|---------|
| `getNewApiKey` | POST | Firebase Auth | Create new API key |
| `rotateApiKey` | POST | Firebase Auth | Rotate existing key |

---

# 9. CONFIGURATION FILES

## `firebase.json`

```json
{
  "functions": {
    "source": "functions",
    "runtime": "nodejs20"
  },
  "hosting": [{
    "target": "main",
    "public": "web-dist",
    "rewrites": [
      { "source": "**", "destination": "/index.html" }
    ]
  }],
  "database": {
    "rules": "database.rules.json"
  }
}
```

## `functions/package.json` (Key Dependencies)

```json
{
  "engines": { "node": "20" },
  "main": "lib/index.js",
  "dependencies": {
    "firebase-admin": "^12.0.0",
    "firebase-functions": "^7.0.0",
    "openai": "^4.104.0",
    "@google/generative-ai": "^0.24.1",
    "axios": "^1.13.2",
    "cheerio": "^1.1.2",
    "telegram": "^2.26.22",
    "stripe": "^20.0.0",
    "zod": "^3.25.76"
  }
}
```

## `.github/workflows/isw_daily.yaml`

Daily ISW scraping workflow (runs 8 AM UTC).

---

# 10. DEBUGGING & TROUBLESHOOTING

## Common Issues

### "sources: ['unknown']" in diagnostics

**Cause:** Source normalization not applied at ingestion time.

**Fix:**
1. Run hygiene backfill:
   ```bash
   curl -X POST .../hygieneOsintSources -d '{"dryRun": false, "days": 14}'
   ```
2. Verify with diagnostic:
   ```bash
   curl -X POST .../diagPrecursorTier -d '{"region": "ukraine"}'
   ```

### "isLongHorizon: false" when it should be true

**Cause:** Market missing `endDate`.

**Fix:**
1. Run market timestamp hygiene:
   ```bash
   curl -X POST .../hygieneMarketTimestamps -d '{"dryRun": false}'
   ```
2. Or manually set in Firebase Console:
   ```
   polymarketMarkets/ukraine/russia-x-ukraine-ceasefire-before-2027/endDate
   → "2027-01-01T00:00:00Z"
   ```

### Assessment returns ABSTAIN unexpectedly

**Check:**
1. Evidence tier in diagnostic output
2. Packet count in last 72 hours
3. Source diversity (need ≥2 distinct sources)
4. Signal count (need ≥2 signals for PRECURSOR_ONLY)

### Firebase Functions timeout

**Cause:** Function running > configured timeout.

**Fix:** Increase timeout in function definition:
```typescript
export const myFunction = onRequest({
  timeoutSeconds: 300,  // 5 minutes
  memory: '1GiB'
}, async (req, res) => { ... });
```

### TypeScript compilation errors

```bash
cd functions
npm run build
# Check errors in output

# Common fix: missing dependency
npm install --save <package>

# Common fix: type mismatch
# Check types/index.ts for correct interface
```

## Useful Diagnostic Queries

### Check recent packets (Firebase Console)

```
osint_packets/ukraine
  → Order by: timestamp (descending)
  → Last 50
```

### Check market data

```
polymarketMarkets/ukraine/your-market-id
  → Check endDate, resolved, lastUpdated
  → Check deepAssessment timestamp
```

### Check system health

```
system/heartbeat
  → lastIngestionSuccess
  → lastAssessmentSuccess
```

## Log Locations

- **Firebase Console** → Functions → Logs
- **GCP Console** → Logging → Cloud Functions
- **Local emulator** → Terminal output

## Emergency Procedures

### Disable a scheduled function

In Firebase Console → Functions → Select function → "Pause"

### Force re-assessment

```bash
curl -X POST .../deepAssessV4 \
  -H "Authorization: Bearer KEY" \
  -d '{"region": "ukraine", "marketId": "...", "force": true}'
```

### Clear corrupted data

Use Firebase Console to delete specific paths, then re-run ingestion.

---

# APPENDIX: QUICK REFERENCE CARDS

## Evidence Tier Quick Reference

```
NONE           → ABSTAIN (no output)
PRECURSOR_ONLY → Bounded [0.15, 0.40], confidence=low
CONFIRMATORY   → Normal [0.05, 0.95], confidence varies
```

## Recency Windows

```
Confirmatory:  72 hours  (3 days)
Precursor:     168 hours (7 days)
CPA:           168 hours (7 days)
```

## Source Diversity Requirements

```
Min distinct sources:     2
Max single source share:  40%
Min signal count:         2
Min net score:            0.8
```

## Probability Bounds by Market Class

```
ceasefire/peace:          [0.15, 0.40]
regime_change:            [0.08, 0.25]
territorial:              [0.10, 0.35]
military_action:          [0.12, 0.30]
default:                  [0.10, 0.30]
```

## CPA (Contextual Precursor Aggregation) Requirements

```
Min horizon:              6 months
Eligible classes:         ceasefire, peace_process, negotiated_settlement
Min distinct types:       3
Min distinct sources:     2
Fixed strength:           WEAK
Max score contribution:   25%
```

---

*Last updated: January 3, 2026*
*Version: AIE v1.2.x*
