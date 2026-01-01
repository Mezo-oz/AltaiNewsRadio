import { onRequest } from "firebase-functions/v2/https";
import { logger } from "firebase-functions";
import { defineSecret } from "firebase-functions/params";

import { getApiKeysDb } from "../firestore/getApiKeysDb";
import { generateApiKey } from "./keyUtils";
import { ApiKeyDoc } from "./types";

// -----------------------------------------------------------------------------
// Secrets
// -----------------------------------------------------------------------------
const API_ADMIN_KEY = defineSecret("API_ADMIN_KEY");
const API_KEYS_FIRESTORE_DB_ID = defineSecret("API_KEYS_FIRESTORE_DB_ID");

// -----------------------------------------------------------------------------
// CORS
// -----------------------------------------------------------------------------
function handleCors(res: any, method?: string): boolean {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization, x-admin-key");

  if (method === "OPTIONS") {
    res.status(204).send("");
    return true;
  }
  return false;
}

// -----------------------------------------------------------------------------
// Admin auth
// -----------------------------------------------------------------------------
function requireAdmin(req: any): void {
  const providedKey =
    req.headers["x-admin-key"] ||
    req.headers["authorization"]?.replace("Bearer ", "");

  const adminKey = API_ADMIN_KEY.value();

  if (!adminKey || String(providedKey) !== adminKey) {
    throw new Error("Unauthorized (admin key required)");
  }
}

// -----------------------------------------------------------------------------
// POST /createApiKey
// -----------------------------------------------------------------------------
export const createApiKey = onRequest(
  {
    cors: true,
    secrets: [API_ADMIN_KEY, API_KEYS_FIRESTORE_DB_ID],
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      requireAdmin(req);

      const { userId, plan, label, scopes, rateLimit, env } = req.body || {};
      if (!userId) {
        res.status(400).json({ error: "userId required" });
        return;
      }

      const db = getApiKeysDb();
      const { rawKey, keyHash } = generateApiKey(
        env === "test" ? "anr_test" : "anr_live"

      );

      const now = new Date().toISOString();

      const doc: ApiKeyDoc = {
        keyHash,
        userId: String(userId),
        plan: plan || "pro",
        scopes: scopes || {
          readiness: true,
          regionReadiness: true,
          markets: true,
          resolutions: true,
          shadowScores: false,
        },
        rateLimit: rateLimit || {
          requestsPerMinute: 60,
          requestsPerDay: 5000,
        },
        status: "active",
        createdAt: now,
        ...(label ? { label: String(label) } : {}),
      };

      const ref = await db.collection("api_keys").add(doc);

      logger.info("[API_KEYS] created", {
        keyId: ref.id,
        userId: doc.userId,
        plan: doc.plan,
      });

      // rawKey is returned ONCE
      res.json({ ok: true, keyId: ref.id, rawKey });
    } catch (err) {
      logger.error("[createApiKey]", err);
      res.status(401).json({ error: (err as Error).message });
    }
  }
);

// -----------------------------------------------------------------------------
// POST /revokeApiKey
// -----------------------------------------------------------------------------
export const revokeApiKey = onRequest(
  {
    cors: true,
    secrets: [API_ADMIN_KEY, API_KEYS_FIRESTORE_DB_ID],
  },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    try {
      requireAdmin(req);

      const { keyId } = req.body || {};
      if (!keyId) {
        res.status(400).json({ error: "keyId required" });
        return;
      }

      const db = getApiKeysDb();
      await db.collection("api_keys").doc(String(keyId)).update({
        status: "revoked",
        revokedAt: new Date().toISOString(),
      });

      logger.info("[API_KEYS] revoked", { keyId });
      res.json({ ok: true, keyId });
    } catch (err) {
      logger.error("[revokeApiKey]", err);
      res.status(401).json({ error: (err as Error).message });
    }
  }
);
