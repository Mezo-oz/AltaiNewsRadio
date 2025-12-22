/* ============================================================
 * TYPES BARREL
 * ============================================================
 *
 * - domain.ts    → internal system truth
 * - canonical.ts → public API contracts
 * - legacy.ts    → deprecated / migration only
 */

// Internal domain types (default imports inside system)
export * from './domain';

// Public API contracts (explicit import in API layer)
export * from './canonical';

// Legacy / deprecated (DO NOT USE for new code)
export * from './legacy';
