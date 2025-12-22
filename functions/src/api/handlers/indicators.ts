import { onRequest } from "firebase-functions/v2/https";
import { INDICATORS } from "../registries/indicators";

/**
 * GET /v1/indicators
 * Public registry of supported indicators
 */
export const listIndicators = onRequest((req, res) => {
  res.json({
    apiVersion: "v1",
    requestId: req.headers["x-request-id"] ?? null,
    data: INDICATORS
  });
});
