export type ApiPlan = "free" | "pro" | "enterprise";
export type ApiKeyStatus = "active" | "revoked";

export interface ApiKeyDoc {
  keyHash: string;
  userId: string; // your auth uid or internal id (can be email if you want initially)
  plan: ApiPlan;

  scopes: Record<string, boolean>;

  rateLimit: {
    requestsPerMinute: number;
    requestsPerDay: number;
  };

  status: ApiKeyStatus;

  createdAt: string;
  lastUsedAt?: string;

  label?: string; // optional: "Joe laptop key", etc
}
