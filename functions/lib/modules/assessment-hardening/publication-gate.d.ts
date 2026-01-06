/**
 * PUBLICATION STATUS
 *
 * FIX #7: Publishing gate for UI vs internal assessments.
 * Some assessments exist internally but don't surface to users.
 *
 * @version 1.0.0
 */
export type PublicationStatus = 'published' | 'internal' | 'skipped';
export interface PublicationDecision {
    status: PublicationStatus;
    reason: string;
    decidedAt: string;
    inputs?: {
        rulesetVersion: string;
        evidenceMass: number;
        sourceCount: number;
        hasTier1Source: boolean;
        ageHours: number;
        assessmentLevel: string;
    };
}
export interface PublishableAssessment {
    marketId: string;
    assessmentId: string;
    publicationStatus: PublicationStatus;
    publicationReason?: string;
    publishedAt?: string;
}
export interface PublicationRules {
    minEvidenceMassForPublish: number;
    minSourcesForPublish: number;
    requireTier1Source: boolean;
    maxAgeHoursForPublish: number;
    allowTriagePublish: boolean;
    allowFallbackPublish: boolean;
}
export interface AssessmentContext {
    evidenceMass: number;
    sourceCount: number;
    hasTier1Source: boolean;
    ageHours: number;
    assessmentLevel: 'deep' | 'triage' | 'fallback';
    wasSkipped: boolean;
}
/**
 * Decide publication status for an assessment.
 */
export declare function decidePublicationStatus(context: AssessmentContext, rules?: PublicationRules): PublicationDecision;
/**
 * Update publication status for an assessment.
 */
export declare function setPublicationStatus(marketId: string, assessmentId: string, decision: PublicationDecision): Promise<void>;
export declare function getPublishedAssessments(marketId?: string): Promise<PublishableAssessment[]>;
export declare function getInternalAssessments(marketId?: string): Promise<PublishableAssessment[]>;
export interface PublicationStats {
    published: number;
    internal: number;
    skipped: number;
    total: number;
}
export declare function getPublicationStats(): Promise<PublicationStats>;
//# sourceMappingURL=publication-gate.d.ts.map