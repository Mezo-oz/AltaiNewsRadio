import { onRequest } from "firebase-functions/v2/https";

export const getApiMeta = onRequest((req, res) => {
  res.json({
    apiVersion: "v1",
    status: "ok",
    service: "altai-api"
  });
});
