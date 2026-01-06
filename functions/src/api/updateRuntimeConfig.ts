import { onCall } from "firebase-functions/v2/https";
import { getDatabase } from "firebase-admin/database";
import { logger } from "firebase-functions";

export const updateRuntimeConfig = onCall(async (req) => {
  const auth = req.auth;
  if (!auth?.token?.admin && !auth?.token?.system) {
    throw new Error("Unauthorized");
  }

  // ✅ FIX: support both callable clients AND functions:shell
  const updates =
    req.data ??
    req.rawRequest?.body ??
    null;

  if (!updates || typeof updates !== "object") {
    logger.warn("Request body is missing data", updates);
    throw new Error("Invalid request");
  }

  const db = getDatabase();
  await db.ref("/config/runtime").update(updates);

  return { ok: true, applied: updates };
});
