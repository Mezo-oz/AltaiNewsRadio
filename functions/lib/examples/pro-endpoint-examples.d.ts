/**
 * EXAMPLE: Applying Subscription Enforcement to Existing Endpoint
 *
 * This file shows how to update the checkSubscription endpoint and
 * add Pro-only endpoints using the new middleware.
 *
 * Copy the relevant patterns into your actual endpoint files.
 */
export declare const checkSubscriptionV2: import("firebase-functions/v2/https").HttpsFunction;
export declare const premiumDeltas: import("firebase-functions/v2/https").HttpsFunction;
interface DeepAssessmentRequest {
    marketId: string;
    includeHistory?: boolean;
}
export declare const deepAssessment: import("firebase-functions/v2/https").CallableFunction<DeepAssessmentRequest, any, unknown>;
export declare const existingEndpointWithProFeature: import("firebase-functions/v2/https").CallableFunction<any, Promise<{
    premium: {
        id: string;
        analysis: string;
        sources: any[];
    };
    tier: string;
    id: string;
    title: string;
} | {
    premium: any;
    tier: string;
    upgradePrompt: string;
    id: string;
    title: string;
}>, unknown>;
export {};
//# sourceMappingURL=pro-endpoint-examples.d.ts.map