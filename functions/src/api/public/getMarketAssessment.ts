import { onRequest } from "firebase-functions/v2/https";
import { requireApiKey } from "../auth/requireApiKey";
import { API_KEYS_FIRESTORE_DB_ID } from "../firestore/getApiKeysDb";
import * as admin from "firebase-admin";

export const getMarketAssessment = onRequest(
  { secrets: [API_KEYS_FIRESTORE_DB_ID] },
  async (req, res) => {
    try {
      await requireApiKey(req);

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

      const assessment = snap.val();

      res.json({
        marketId,
        region,
        probability: assessment.probability,
        confidence: assessment.confidence,
        generatedAt: assessment.generatedAt,
      });
    } catch (err) {
      console.error("getMarketAssessment error:", err);
      res.status(401).json({ error: "Unauthorized" });
    }
  }
);
