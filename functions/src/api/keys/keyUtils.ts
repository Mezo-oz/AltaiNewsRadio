import crypto from "crypto";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function generateApiKey(prefix: "aie_live" | "aie_test" = "aie_live"): {
  rawKey: string;
  keyHash: string;
} {
  const rawKey = `${prefix}_${crypto.randomBytes(24).toString("hex")}`;
  return { rawKey, keyHash: hashApiKey(rawKey) };
}
