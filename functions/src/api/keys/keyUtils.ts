import crypto from "crypto";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

/**
 * Generate a new API key with hash
 * Format: anr_live_<uuid> or anr_test_<uuid>
 */
export function generateApiKey(prefix: "anr_live" | "anr_test" = "anr_live"): {
  rawKey: string;
  keyHash: string;
} {
  const rawKey = `${prefix}_${crypto.randomUUID()}`;
  return { rawKey, keyHash: hashApiKey(rawKey) };
}
