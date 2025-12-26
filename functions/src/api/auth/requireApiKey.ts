import { hashApiKey } from "../keys/keyUtils";
import { getApiKeysDb } from "../firestore/getApiKeysDb";

export async function requireApiKey(req: any): Promise<{
  keyId: string;
  userId: string;
  plan: string;
  scopes: Record<string, boolean>;
}> {
  const apiKey =
    req.headers["x-api-key"] ||
    req.headers["authorization"]?.replace("Bearer ", "");

  if (!apiKey) throw new Error("API key missing");

  const keyHash = hashApiKey(String(apiKey));
  const db = getApiKeysDb();

  const snap = await db
    .collection("api_keys")
    .where("keyHash", "==", keyHash)
    .where("status", "==", "active")
    .limit(1)
    .get();

  if (snap.empty) throw new Error("Invalid API key");

  const doc = snap.docs[0];
  const data = doc.data() as any;

  // fire-and-forget lastUsedAt update
  doc.ref.update({ lastUsedAt: new Date().toISOString() }).catch(() => {});

  return {
    keyId: doc.id,
    userId: data.userId,
    plan: data.plan,
    scopes: data.scopes || {},
  };
}
