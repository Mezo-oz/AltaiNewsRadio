# Legacy Modules Archive

**Status:** ARCHIVED - Not imported anywhere in the codebase

**Date archived:** 2026-01-01

**Reason:** These modules are no longer in active use. They have been retained for reference but should not be imported.

## Contents

- `backfill-assessment-role.ts` - One-time backfill script
- `cloud-sentinel.ts` - Deprecated monitoring
- `content-validation.ts` - Replaced by new validation system
- `curated-parser.ts` - Deprecated parser
- `discord-alerts.ts` - Replaced by unified alerting
- `full-text-ingestion.ts` - Superseded by unified-ingestion
- `isw-audit.ts` - Deprecated audit tool
- `isw-extractor.ts` - Replaced by ISWProvider
- `map-editor.ts` - Deprecated editor
- `parse-telegram-proxy.ts` - Replaced by unified-ingestion
- `patch-pipeline.ts` - Deprecated patching
- `poa-endpoints.ts` - Deprecated endpoints
- `scheduled-ingestion.ts` - Replaced by unified-ingestion/schedulers
- `smartAssessmentTrigger.ts` - Deprecated trigger
- `telegram-primary.ts` - Replaced by unified-ingestion
- `verifyAssessmentProof.ts` - Deprecated verification

## Safe to delete?

Yes, if no regressions occur after testing. Keep for one release cycle before permanent deletion.
