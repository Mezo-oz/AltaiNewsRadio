export type ApiPlan = "free" | "pro" | "enterprise";
export type ApiKeyStatus = "active" | "revoked";
export interface ApiKeyDoc {
    keyHash: string;
    userId: string;
    plan: ApiPlan;
    scopes: Record<string, boolean>;
    rateLimit: {
        requestsPerMinute: number;
        requestsPerDay: number;
    };
    status: ApiKeyStatus;
    createdAt: string;
    lastUsedAt?: string;
    label?: string;
}
//# sourceMappingURL=types.d.ts.map