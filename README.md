README
=============

Altai Intelligence Engine (AIE) / Altai News Radio (ANR)
========================================================

Altai Intelligence Engine (AIE) is a structured geopolitical intelligence and forecasting platform that transforms open-source information (OSINT) into probabilistic assessments, narratives, and historical records using a gated, auditable, and fail-closed pipeline.

Altai News Radio (ANR) is the public-facing presentation layer built on top of AIE.

This project is designed around epistemic discipline: every assessment is time-bounded, evidence-scoped, and reproducible. Nothing “learns,” mutates, or self-updates without explicit human promotion.

Core Principles
===============
No Auto-Truth
The system does not automatically update beliefs, world models, or probabilities based on new data. All structural changes are proposal-based and human-gated.

Fail-Closed by Default
If ingestion health, evidence sufficiency, temporal validity, or schema integrity fails, assessments are skipped—not guessed.

Append-Only Intelligence
Historical packets, assessments, and snapshots are never overwritten. This preserves auditability and allows future backtesting.

Separation of Concerns
Evidence ingestion, probability generation, narrative synthesis, and world-model changes are explicitly separated and independently gated.

What the System Does
====================
Ingests OSINT from multiple sources (Telegram relays, structured scrapers, curated feeds)

Canonicalizes raw signals into structured OSINT packets

Applies deterministic gating (health, freshness, duplication, sufficiency)

Produces probability assessments with explicit assumptions and constraints

Generates narrative summaries strictly downstream of probabilities

Anchors outputs with cryptographic hashes and timestamps

Preserves historical state for audit, replay, and calibration

High-Level Architecture
======================
[ OSINT Sources ]
        |
        v
[ Ingestion Bridges ]
        |
        v
[ Canonical OSINT Packets ]
        |
        v
[ Gating & Eligibility ]
        |
        v
[ Probability Assessment ]
        |
        v
[ Narrative Synthesis ]
        |
        v
[ Timestamping & Storage ]
        |
        v
[ Web UI / API ]


Each stage is explicitly bounded, logged, and validated before downstream execution.

Key Features
=============
Structured OSINT Pipeline

Deterministic ingestion paths

Duplicate and echo suppression

Time-windowed evidence loading

Source health monitoring

Probabilistic Forecasting

Explicit base-rate constraints

Indicator-driven adjustments

Confidence and delta tracking

Skip logic when evidence is insufficient

World-Model Discipline
======================
Separate “world model proposal” layer

Human-gated promotion of structural changes

No implicit state mutation

Audit & Verification

Append-only storage

Content hashing

Timestamp anchoring

Historical replay compatibility (learning disabled in V1)

Tech Stack (Public Overview)
============================

Backend: TypeScript (Node.js, Cloud Functions)

Storage: Firebase Realtime Database (canonical), Firestore (derived views)

Frontend: React + MapLibre

Ingestion: Containerized scrapers, Telegram MTProto relay

LLMs: Used only in bounded roles (probability reasoning vs narrative synthesis)

Infrastructure: Docker, CI/CD pipelines, health checks, Discord webhooks

Note: Architectural choices prioritize determinism, auditability, and operational clarity over raw throughput.
==============================================================================================================

Repository Structure (Simplified)
================================

/functions
  /modules
    /assessment
    /ingestion
    /osint-synthesis
    /world-model
/web
  /map
  /dashboard
/scripts
/docs


Internal modules follow strict interface and gating conventions.

Project Status
==============

Current Phase: V1 / V1.1

Learning loops intentionally disabled

Backtesting scaffolding present but inactive

Focus on data accumulation, stability, and correctness

Future versions will introduce calibrated learning, shadow scoring, and formal backtests once sufficient historical data exists.

Non-Goals (By Design)
======================

No real-time trading automation

No self-modifying belief systems

No black-box “confidence scores”

No unbounded LLM reasoning over raw data

Intended Use Cases
==================

Geopolitical risk analysis

Forecast comparison against prediction markets

OSINT research and archival

Decision-support tooling (not automated decisions)

Licensing
=========

This repository is currently not open-source.

A business-source or dual-license model is under consideration.
All rights reserved unless otherwise specified.

Disclaimer
==========

This software provides analytical assessments, not advice.
Predictions are probabilistic, time-bounded, and subject to uncertainty.

Contact
=======

For collaboration, research discussions, or licensing inquiries:

mezooz@altainewsrad.io
