// unified-ingestion/index.ts

// Core
export * from "./core/types";
export * from "./core/constants";

// Shared
export * from "./shared/logging";

// Extraction (for tests and direct use)
export { extractArticle, fetchWithRetry } from "./extraction/extractArticle";
export { extractTelegramChannel } from "./extraction/extractTelegram";
export { checkContentCleanliness } from "./extraction/contentCleanliness";

// Storage
export { storeArticle } from "./storage/storeArticle";

// Circuit Breaker
export { 
  getSourceHealth, 
  isSourcePaused, 
  recordSourceSuccess, 
  recordSourceFailure,
  recordQuarantine
} from "./circuitBreaker/sourceHealth";

// Runners
export { ingestFromRSS } from "./runners/ingestFromRSS";
export { ingestFromList } from "./runners/ingestFromList";
export { ingestFromTelegram } from "./runners/ingestFromTelegram";

// HTTP
export { ingest } from "./http/ingest";
export { testExtract } from "./http/testExtract";
export { ingestionStatus } from "./http/ingestionStatus";
export { systemHealth } from "./http/systemHealth";
export { sourceHealthStatus } from "./http/sourceHealthStatus";

// Schedulers
export { scheduledWireIngestion } from "./schedulers/scheduledWireIngestion";
export { scheduledNewsIngestion } from "./schedulers/scheduledNewsIngestion";
export { scheduledAnalysisIngestion } from "./schedulers/scheduledAnalysisIngestion";
export { scheduledTelegramIngestion } from "./schedulers/scheduledTelegramIngestion";
export { scheduledMtprotoIngestion } from "./schedulers/scheduledMtprotoIngestion";
export { scheduledHealthCheck } from "./schedulers/scheduledHealthCheck";

// MTProto
export { ingestMtprotoSnapshots } from "./mtproto/ingestMtprotoSnapshots";
export { requestMtprotoIngestion } from "./mtproto/requestMtprotoIngestion";

// Sources
export { SOURCE_REGISTRY } from "./sources/sourceRegistry";
export type { SourceConfig } from "./sources/sourceRegistry";