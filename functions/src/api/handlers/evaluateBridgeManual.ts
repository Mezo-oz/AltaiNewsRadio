import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";

import { evaluateBridge } from "../../bridge/evaluateBridge";
import { Region } from "../../bridge/bridge.types";

// -----------------------------------------------------------------------------
// Secrets
// -----------------------------------------------------------------------------
const API_ADMIN_KEY = defineSecret("API_ADMIN_KEY");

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

/**
 * MANUAL / ADMIN-ONLY bridge evaluation trigger.
 *
 * IMPORTANT:
 * - Admin-only
 * - Does NOT enable learning
 * - Does NOT mutate model weights
 * - Runs evaluateBridge(region) for diagnostics / shadow evaluation
 */
export const evaluateBridgeManual = onRequest(
  {
    cors: true,
    secrets: [API_ADMIN_KEY],
  },
  async (req, res) => {
    try {
      requireAdmin(req);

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
    } catch (err) {
      logger.error("evaluateBridgeManual error", err);
      res.status(401).json({
        error: (err as Error).message,
      });
    }
  }
);
