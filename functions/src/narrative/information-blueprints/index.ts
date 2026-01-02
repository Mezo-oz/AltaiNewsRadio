/**
 * INFORMATION BLUEPRINTS V2 — Global Full Set Integration
 * 
 * Maps each NarrativeEventClass to a set of retrieval tasks with:
 * - artifactType
 * - scope
 * - ttlDays
 * - required boolean
 * - whyItMatters (human-friendly)
 * - queryTemplateId
 * - params function based on market + region + actors
 * - tier preferences
 * 
 * @version 2.0
 */

// Types
export * from './types';

// Context utilities
export * from './context-utils';

// Blueprint definitions
export * from './blueprints';

// Registry and accessor functions
export * from './registry';
