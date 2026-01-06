/**
 * PROMPT VERSIONING SYSTEM
 *
 * Immutable storage and retrieval of prompts.
 * Enables rollback, A/B testing, and audit trails.
 *
 * @version 1.0.0
 */
export type PromptType = 'assessment_deep' | 'assessment_triage' | 'assessment_fallback' | 'proposal_extraction' | 'source_annotation';
export interface PromptVersion {
    id: string;
    type: PromptType;
    version: string;
    content: string;
    contentHash: string;
    promptContentHash: string;
    createdAt: string;
    createdBy: string;
    isActive: boolean;
    notes?: string;
    parentVersion?: string;
}
export interface PromptMetadata {
    type: PromptType;
    activeVersion: string;
    versions: string[];
    lastUpdated: string;
}
export declare function createPromptVersion(type: PromptType, content: string, createdBy: string, notes?: string): Promise<PromptVersion>;
export declare function activatePromptVersion(type: PromptType, versionId: string): Promise<void>;
export declare function getActivePrompt(type: PromptType): Promise<PromptVersion | null>;
export declare function getPromptVersion(type: PromptType, versionId: string): Promise<PromptVersion | null>;
export declare function listPromptVersions(type: PromptType): Promise<PromptVersion[]>;
export declare function getActivePromptContent(type: PromptType): Promise<string | null>;
export declare function getActivePromptVersionId(type: PromptType): Promise<string | null>;
/**
 * Rollback to a previous version.
 */
export declare function rollbackPrompt(type: PromptType, targetVersionId: string): Promise<void>;
//# sourceMappingURL=prompt-versioning.d.ts.map