/**
 * imageProxy.js
 * Fetches and caches remote icons/images for markers safely.
 */

const { onRequest } = require("firebase-functions/v2/https");
const fetch = (...args) =>
  import("node-fetch").then(({ default: fetch }) => fetch(...args));

exports.imageProxy = onRequest(async (req, res) => {
  const targetUrl = req.query.url;
  if (!targetUrl) {
    return res.status(400).send("Missing ?url parameter");
  }

  try {
    const response = await fetch(targetUrl);
    if (!response.ok) throw new Error(`Fetch failed: ${response.status}`);

    const contentType = response.headers.get("content-type") || "image/png";
    const buffer = await response.arrayBuffer();

    res.set("Content-Type", contentType);
    res.set("Cache-Control", "public, max-age=86400, s-maxage=86400");
    res.set("Access-Control-Allow-Origin", "*");

    res.status(200).send(Buffer.from(buffer));
  } catch (err) {
    console.error("❌ Proxy error:", err);
    res.status(500).send("Failed to fetch image: " + err.message);
  }
});
