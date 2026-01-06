// functions/src/api/updateRuntimeConfigHttp.ts
import { onRequest } from "firebase-functions/v2/https";
import { getDatabase } from "firebase-admin/database";

export const updateRuntimeConfigHttp = onRequest(async (req, res) => {
  // 🔒 TEMP: restrict by secret or admin check if you want
  if (req.method !== "POST") {
    res.status(405).send("Method not allowed");
    return;
  }

  const updates = req.body;
  if (!updates || typeof updates !== "object") {
    res.status(400).send("Missing body");
    return;
  }

  const db = getDatabase();
  await db.ref("/config/runtime").update(updates);

  res.json({ ok: true, applied: updates });
});
