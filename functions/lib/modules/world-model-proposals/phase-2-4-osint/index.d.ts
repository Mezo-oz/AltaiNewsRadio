/**
 * PHASE 2.4 - WORLD MODEL PROPOSAL GENERATION FROM SYNTHETIC OSINT
 *
 * Isolated module for generating world model proposals from synthetic structural OSINT.
 *
 * ⚠️ MODULE ISOLATION GUARANTEES:
 * - NO imports from assessments modules
 * - NO imports from markets modules
 * - NO imports from promotion modules
 * - NO imports from Polymarket modules
 * - NO world model mutation
 * - NO auto-apply logic
 *
 * This module is a DRY-RUN change system only.
 * Proposals are stored but NEVER applied.
 *
 * @version 2.4.0
 * @phase 2.4
 */
export { OsintClassification, Phase24OsintPacket, Phase24Proposal, Phase24PreparedAction, Phase24AutoReviewFlags, Phase24GenerationResult, Phase24WriteResult, PHASE_24_STORAGE_PATH, PHASE_24_VERSION } from './types';
export { STRUCTURAL_KEYWORDS, containsStructuralKeyword, getMatchedKeyword, detectRoleType } from './structural-keywords';
export { generateWorldModelProposalFromOsint, generateProposalId, validatePacket } from './osint-proposal-generator';
export { writePhase24Proposal, getPhase24Proposal, listPhase24Proposals } from './osint-proposal-writer';
export { createTestPacket, createKeywordTestPackets, runTestInjection, runGateTests, TestInjectionResult } from './test-injection';
//# sourceMappingURL=index.d.ts.map