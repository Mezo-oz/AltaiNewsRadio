export interface BaseResource {
    id: string;
    createdAt: string;
    updatedAt: string;
    schemaVersion: number;
}
export interface AssessmentProbability {
    yes: number;
    no: number;
    model: string;
    calibrationBand?: string;
}
export interface MarketReference {
    impliedYes: number;
    deltaYes: number;
}
export interface Assessment extends BaseResource {
    marketId: string;
    regionId: string;
    revision: number;
    probability: AssessmentProbability;
    marketReference?: MarketReference;
}
//# sourceMappingURL=types.d.ts.map