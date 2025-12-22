import { onRequest } from "firebase-functions/v2/https";

/**
 * GET /v1/meta
 * Public API metadata endpoint
 */
export const getApiMeta = onRequest({ cors: true }, (req, res) => {
  if (req.method !== "GET") {
    res.status(405).json({
      apiVersion: "v1",
      error: {
        code: "INVALID_ARGUMENT",
        message: "Method not allowed"
      }
    });
    return;
  }

  res.json({
    apiVersion: "v1",
    status: "ok",
    service: "altai-api"
  });
});

