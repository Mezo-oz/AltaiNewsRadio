/**
 * ARTIFACT SCHEMAS V2 — Global Full Set
 * 
 * Universal artifact envelope with typed payloads for all artifact types.
 * All artifacts are FACT-ONLY - no analysis, no implications.
 * 
 * @version 2.0
 */

// Enums & constants
export * from './enums';

// Envelope & metadata schemas
export * from './envelope';

// Domain-specific schemas
export * from './schemas';

// Type union & registry
export * from './registry';

// Validation utilities
export * from './validators';
