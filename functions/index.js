// functions/index.js

// ---- Core Setup ----
const { onRequest } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");

// Node 18/20 have built-in fetch
const fetch = global.fetch;

// Initialize Admin once
if (!admin.apps.length) {
  admin.initializeApp();
}

/**
 * imageProxy — CORS-safe proxy for images
 *   GET ?url=https://example.com/image.png
 */
exports.imageProxy = onRequest(async (req, res) => {
  const url = req.query.url;
  if (!url) {
    return res.status(400).send("Missing ?url=");
  }

  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Upstream fetch failed: ${r.status} ${r.statusText}`);

    const arrayBuf = await r.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    const contentType = r.headers.get("content-type") || "image/png";

    res.set({
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
      "Access-Control-Allow-Origin": "*",
    });
    res.status(200).send(buf);
  } catch (e) {
    console.error("imageProxy error:", e);
    res.status(500).send("Proxy failed: " + (e?.message || e));
  }
});

// ---- Merge-only sync + HTTPS cleanup are exported from this module
exports.syncFromMyMaps = require("./syncFromMyMaps").syncFromMyMaps;
exports.publicSyncFromMyMaps = require("./syncFromMyMaps").publicSyncFromMyMaps;
exports.cleanupOldMarkers = require("./syncFromMyMaps").cleanupOldMarkers;
























