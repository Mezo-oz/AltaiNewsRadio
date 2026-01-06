/**
 * ACTOR ID CANONICALIZATION
 *
 * Generates deterministic, consistent actor IDs.
 * Prevents duplicates like "Valery_Zaluzhny" vs "zaluzhny_v".
 *
 * @version 1.0.0
 */
export interface ActorNameParts {
    firstName?: string;
    lastName: string;
    patronymic?: string;
    suffix?: string;
}
/**
 * Generate canonical actor ID from name.
 *
 * Format: {normalized_first}_{normalized_last}
 *
 * Examples:
 * - "Valery Zaluzhny" → "valery_zaluzhny"
 * - "Валерій Залужний" → "valeriy_zaluzhnyi"
 * - "Kim Jong Un" → "kim_jong_un"
 */
export declare function generateActorId(name: string): string;
/**
 * Generate actor ID from structured name parts.
 */
export declare function generateActorIdFromParts(parts: ActorNameParts): string;
/**
 * Check if two names likely refer to the same person.
 */
export declare function isSameActor(name1: string, name2: string): boolean;
/**
 * Get canonical actor ID, resolving aliases.
 */
export declare function getCanonicalActorId(name: string): string;
/**
 * Register a new alias for an actor.
 */
export declare function registerAlias(canonicalId: string, alias: string): void;
//# sourceMappingURL=actor-canonicalization.d.ts.map