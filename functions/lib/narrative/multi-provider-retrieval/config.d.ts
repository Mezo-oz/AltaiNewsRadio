/**
 * Provider routing configuration and restrictions
 * @module narrative/multi-provider-retrieval/config
 */
import type { ProviderRoutingMap, GlobalFullSetArtifactTypeEnum } from './types';
export declare const geminiApiKey: import("firebase-functions/params").SecretParam;
export declare const exaApiKey: import("firebase-functions/params").SecretParam;
export declare const valyuApiKey: import("firebase-functions/params").SecretParam;
export declare const newsApiKey: import("firebase-functions/params").SecretParam;
/**
 * HARD RULES:
 * 1. No generic web search fallback (NO BING)
 * 2. Valyu only for context artifacts, never quantitative
 * 3. NewsProvider never overrides Tier A sources
 * 4. If all providers fail → UNRETRIEVABLE, surfaced in missingData
 * 5. Tier A success → stop (never try Tier B)
 */
export declare const PROVIDER_MAP: ProviderRoutingMap;
export declare const VALYU_ALLOWED_ARTIFACTS: GlobalFullSetArtifactTypeEnum[];
export declare const VALYU_FORBIDDEN_ARTIFACTS: GlobalFullSetArtifactTypeEnum[];
export declare const VALYU_RATE_LIMIT_HOURLY = 100;
export declare const VALYU_RATE_LIMIT_DAILY = 2000;
//# sourceMappingURL=config.d.ts.map