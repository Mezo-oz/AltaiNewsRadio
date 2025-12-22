import { onRequest } from "firebase-functions/v2/https";
import { REGIONS } from "../registries/regions";

/**
 * GET /v1/regions
 * Public registry of supported regions
 */
export const listRegions = onRequest((req, res) => {
  res.json({
    apiVersion: "v1",
    requestId: req.headers["x-request-id"] ?? null,
    data: REGIONS
  });
});
