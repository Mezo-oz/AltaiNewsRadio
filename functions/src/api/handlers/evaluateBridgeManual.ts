// functions/src/api/handlers/evaluateBridgeManual.ts

import { onRequest } from "firebase-functions/v2/https";
import { evaluateBridge } from "../../bridge/evaluateBridge";
import { Region } from "../../bridge/bridge.types";

/**
 * MANUAL / ADMIN-ONLY bridge evaluation trigger.
 *
 * IMPORTANT:
 * - This endpoint is for controlled evaluation only.
 * - It does NOT enable learning.
 * - It simply runs evaluateBridge(region) and persists status.
 *
 * SECURITY NOTE:
 * - No auth for now (internal use).
 * - Must NOT be linked from public UI.
 */
export const evaluateBridgeManual = onRequest(async (req, res) => {
  try {
    const region = req.query.region as Region | undefined;

    if (!region) {
      res.status(400).json({
        error: "Missing required query parameter: region",
      });
      return;
    }

    const evaluation = await evaluateBridge(region);

    res.status(200).json({
      message: "Bridge evaluated successfully",
      evaluation,
    });
    return;
  } catch (err) {
    console.error("evaluateBridgeManual error:", err);
    res.status(500).json({
      error: "Failed to evaluate bridge",
    });
    return;
  }
});
