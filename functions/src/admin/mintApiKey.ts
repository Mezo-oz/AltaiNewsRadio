import { onRequest } from "firebase-functions/v2/https";
import crypto from "crypto";
import { hashApiKey } from "../api/keys/keyUtils";
import { getApiKeysDb } from "../api/firestore/getApiKeysDb";

export const mintApiKey = onRequest(
  {
    secrets: ["API_KEYS_FIRESTORE_DB_ID"],
  },
  async (_req, res) => {
    const plaintextKey = "anr_assessments_final_" + crypto.randomUUID();
    const keyHash = hashApiKey(plaintextKey);

    const db = getApiKeysDb();

    await db.collection("api_keys").add({
      keyHash,
      status: "active",
      plan: "internal",
      userId: "mezooz",
      scopes: {
        assessments: true,
      },
      createdAt: new Date().toISOString(),
    });

    // RETURN ONCE — SAVE IT
    res.json({
      apiKey: plaintextKey,
      note: "SAVE THIS NOW — IT CANNOT BE RECOVERED",
    });
  }
);
