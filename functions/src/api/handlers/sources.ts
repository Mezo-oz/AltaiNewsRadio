import { onRequest } from "firebase-functions/v2/https";
import { SOURCES } from "../registries/sources";

/**
 * GET /v1/sources
 * Public registry of supported sources (metadata only)
 */
export const listSources = onRequest((req, res) => {
  res.json({
    apiVersion: "v1",
    requestId: req.headers["x-request-id"] ?? null,
    data: SOURCES
  });
});
