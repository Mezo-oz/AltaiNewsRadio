/**
 * MARKET DETECTION & UTILITIES
 *
 * Market type inference, actor detection, and Firebase-safe utilities.
 *
 * @version 4.4
 */
import type { MarketType } from './types';
export declare function inferMarketType(question?: string): MarketType;
export declare function extractPrimaryActor(question: string, region?: string): string | null;
export declare function inferActorFromRegion(region?: string): string | null;
/**
 * Recursively scrub an object to replace non-finite numbers (Infinity, NaN) with null.
 * Firebase rejects writes containing Infinity or NaN.
 *
 * CRITICAL: Call this before any Firebase .set() operation on assessment objects.
 */
export declare function scrubNonFiniteNumbers<T>(obj: T): T;
//# sourceMappingURL=market-utils.d.ts.map