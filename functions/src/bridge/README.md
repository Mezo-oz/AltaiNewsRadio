# Bridge Gating Module

Purpose:
The bridge is a hard safety boundary between canonical intelligence
and any learning, scoring, or predictive behavior.

Rules:
- Bridge is read-only over intelligence/*
- Bridge writes only to bridge/status/*
- Learning code MUST check bridge.status.enabled
- No gate may enable learning silently

If in doubt:
Learning stays disabled.
