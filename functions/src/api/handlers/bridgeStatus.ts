// functions/src/api/handlers/bridgeStatus.ts

import { onRequest } from "firebase-functions/v2/https";
import { getDatabase } from "firebase-admin/database";
import { Region } from "../../bridge/bridge.types";

export const getBridgeStatus = onRequest(async (req, res) => {
  try {
    const region = req.query.region as Region | undefined;

    if (!region) {
      res.status(400).json({
        error: "Missing required query parameter: region",
      });
      return;
    }

    const ref = getDatabase().ref(`/bridge/status/${region}`);
    const snapshot = await ref.get();

    if (!snapshot.exists()) {
      res.status(404).json({
        region,
        status: "not_evaluated",
        message: "Bridge has not been evaluated for this region yet",
      });
      return;
    }

    res.status(200).json(snapshot.val());
    return;
  } catch (err) {
    console.error("getBridgeStatus error:", err);
    res.status(500).json({
      error: "Failed to fetch bridge status",
    });
    return;
  }
});

