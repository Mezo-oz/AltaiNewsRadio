import { onRequest } from "firebase-functions/v2/https";
import { TOPICS } from "../registries/topics";

/**
 * GET /v1/topics
 * Public registry of supported topics
 */
export const listTopics = onRequest((req, res) => {
  res.json({
    apiVersion: "v1",
    requestId: req.headers["x-request-id"] ?? null,
    data: TOPICS
  });
});
