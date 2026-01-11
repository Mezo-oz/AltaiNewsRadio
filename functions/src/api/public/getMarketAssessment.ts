import { onRequest } from "firebase-functions/v2/https";
import * as admin from "firebase-admin";

/**
 * GET /getMarketAssessment?marketId=...&region=...
 * This endpoint is intentionally public (read-only) per V1 API contract.
 * No authentication required.
 */
export const getMarketAssessment = onRequest(
  { cors: true, minInstances: 1 },
  async (req, res) => {
    try {
      const marketId = req.query.marketId as string;
      const region = req.query.region as string;

      if (!marketId || !region) {
        res.status(400).json({ error: "marketId and region are required" });
        return;
      }

      const snap = await admin
        .database()
        .ref(`polymarketMarkets/${region}/${marketId}`)
        .once("value");

      if (!snap.exists()) {
        res.status(404).json({ error: "Assessment not found" });
        return;
      }

      const market = snap.val();
      const assessment = market.deepAssessment;

      if (!assessment) {
        res.status(404).json({ error: "Assessment not found for this market" });
        return;
      }

      res.json({
        marketId,
        region,
        probability: assessment.probability,
        confidence: assessment.confidence,
        generatedAt: assessment.storedAt || assessment.generatedAt,
      });
    } catch (err) {
      console.error("getMarketAssessment error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);
