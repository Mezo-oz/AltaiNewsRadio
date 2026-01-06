// functions/media.js - Media handling (image proxy, storage cleanup)
// Handles image proxying with SSRF protection and media deletion

const { onRequest } = require("firebase-functions/v2/https");
const { onValueDeleted } = require("firebase-functions/v2/database");
const { logger } = require("firebase-functions");
const { admin, CONFIG, setCorsHeadersPublic } = require('./utils');

// ============================================================
// SSRF PROTECTION
// ============================================================
function isUrlSafe(urlString) {
  try {
    const parsed = new URL(urlString);
    
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { safe: false, reason: 'Invalid protocol' };
    }
    
    // Check blocked patterns
    for (const pattern of CONFIG.BLOCKED_URL_PATTERNS) {
      if (pattern.test(urlString)) {
        return { safe: false, reason: 'Blocked URL pattern' };
      }
    }
    
    // Check domain allowlist
    const hostname = parsed.hostname.toLowerCase();
    const isAllowed = CONFIG.ALLOWED_IMAGE_DOMAINS.some(domain => 
      hostname === domain || hostname.endsWith('.' + domain)
    );
    
    if (!isAllowed) {
      return { safe: false, reason: `Domain not allowed: ${hostname}` };
    }
    
    return { safe: true };
  } catch (e) {
    return { safe: false, reason: 'Invalid URL' };
  }
}

// ============================================================
// DELETE MARKER MEDIA (Storage Cleanup Trigger)
// ============================================================
exports.deleteMarkerMedia = onValueDeleted(
  "/features/{featureId}",
  async (event) => {
    const data = event.data.val();
    const featureId = event.params.featureId;

    if (!data || !data.properties || !data.properties.image) {
      logger.info(`No image to delete for feature ${featureId}`);
      return;
    }

    const imageUrl = data.properties.image;
    const bucket = admin.storage().bucket();

    try {
      const encodedPath = imageUrl.split("/o/")[1].split("?")[0];
      const filePath = decodeURIComponent(encodedPath);

      await bucket.file(filePath).delete();
      logger.info(`Deleted media for feature ${featureId}: ${filePath}`);

    } catch (err) {
      logger.error(`Error deleting media for feature ${featureId}:`, err);
    }
  }
);

// ============================================================
// IMAGE PROXY (with SSRF protection)
// ============================================================
exports.imageProxy = onRequest(async (req, res) => {
  setCorsHeadersPublic(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    const url =
      (req.query.url && String(req.query.url)) ||
      (req.body && req.body.url && String(req.body.url));

    if (!url) {
      res.status(400).json({ error: "Missing 'url' parameter." });
      return;
    }

    // SSRF Protection
    const urlCheck = isUrlSafe(url);
    if (!urlCheck.safe) {
      logger.warn(`imageProxy blocked: ${urlCheck.reason} - ${url}`);
      res.status(403).json({ error: urlCheck.reason });
      return;
    }

    logger.info("Proxying image:", url);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SignalNoiseBot/1.0'
        }
      });
      clearTimeout(timeout);
      
      if (!response.ok) {
        logger.error(`Image fetch failed: ${response.status} ${response.statusText}`);
        res.status(response.status).json({ error: `Failed: ${response.statusText}` });
        return;
      }

      const ct = response.headers.get("content-type") || "";
      if (!ct.startsWith("image/")) {
        res.status(400).json({ error: "URL does not return an image" });
        return;
      }

      res.set("Content-Type", ct);
      res.set("Cache-Control", "public, max-age=3600");
      res.set("X-Content-Type-Options", "nosniff");

      const buffer = Buffer.from(await response.arrayBuffer());
      
      // 10MB size limit
      if (buffer.length > 10 * 1024 * 1024) {
        res.status(413).json({ error: "Image too large" });
        return;
      }
      
      res.status(200).send(buffer);
      
    } catch (fetchErr) {
      clearTimeout(timeout);
      if (fetchErr.name === 'AbortError') {
        res.status(504).json({ error: "Upstream timeout" });
      } else {
        throw fetchErr;
      }
    }
    
  } catch (err) {
    logger.error("imageProxy error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});

// ============================================================
// DEEPSTATE PROXY (for map tiles)
// ============================================================
exports.deepStateProxy = onRequest(async (req, res) => {
  setCorsHeadersPublic(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  
  try {
    const url = req.query.url;
    
    if (!url) {
      return res.status(400).json({ error: "Missing 'url' parameter" });
    }
    
    // Only allow deepstatemap.live
    if (!url.includes('deepstatemap.live')) {
      return res.status(403).json({ error: "Only deepstatemap.live URLs allowed" });
    }
    
    logger.info("Proxying DeepState:", url);
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'SignalNoiseBot/1.0',
          'Accept': 'image/*,*/*'
        }
      });
      clearTimeout(timeout);
      
      if (!response.ok) {
        logger.warn(`DeepState fetch failed: ${response.status}`);
        return res.status(response.status).json({ error: `Upstream error: ${response.status}` });
      }
      
      const ct = response.headers.get("content-type") || "image/png";
      res.set("Content-Type", ct);
      res.set("Cache-Control", "public, max-age=300"); // 5 min cache
      res.set("X-Content-Type-Options", "nosniff");
      
      const buffer = Buffer.from(await response.arrayBuffer());
      res.status(200).send(buffer);
      
    } catch (fetchErr) {
      clearTimeout(timeout);
      if (fetchErr.name === 'AbortError') {
        return res.status(504).json({ error: "Upstream timeout" });
      }
      throw fetchErr;
    }
    
  } catch (err) {
    logger.error("deepStateProxy error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  }
});
