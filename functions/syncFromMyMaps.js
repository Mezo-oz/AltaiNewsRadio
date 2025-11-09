const functions = require("firebase-functions");
const admin = require("firebase-admin");
const xml2js = require("xml2js");
const cors = require("cors")({ origin: true });

if (!admin.apps.length) admin.initializeApp();

// Node 18+ / 20 built-in fetch
const fetch = global.fetch;

/** Fetch & parse KML */
async function fetchKML() {
  const KML_URL =
    "https://www.google.com/maps/d/u/0/kml?mid=1_60UIWZhYZjTKJ3JcWb9vPJS5ID9AO4&forcekml=1";
  const resp = await fetch(KML_URL);
  let xmlText = await resp.text();

  xmlText = xmlText
    .replace(/[^\x09\x0A\x0D\x20-\x7F]/g, "")
    .replace(/&(?!amp;|lt;|gt;|quot;|apos;)/g, "&amp;")
    .replace(/<br>/g, "<br/>");

  const parser = new xml2js.Parser({ explicitArray: true, trim: true });
  const kml = await parser.parseStringPromise(xmlText);
  return kml?.kml?.Document?.[0] || null;
}

/** Extract placemarks (adds proxy rewrite for My Maps images) */
function extractPlacemarks(doc) {
  const out = [];
  if (!doc) return out;

  function walk(node) {
    (node.Placemark || []).forEach((pm) => {
      const name = pm.name?.[0] || "Untitled";
      const desc = pm.description?.[0] || "";
      const coordStr = pm.Point?.[0]?.coordinates?.[0] || "";
      const parts = coordStr.split(",").map((v) => parseFloat(v));

      // 🧩 Replace My Maps image URLs with proxied versions
      const proxiedDesc = desc.replace(
        /https:\/\/mymaps\.usercontent\.google\.com\/hostedimage\/[^"']+/g,
        (url) =>
          `https://us-central1-anrtestmap.cloudfunctions.net/imageProxy?url=${encodeURIComponent(
            url
          )}`
      );

      if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        const [lng, lat] = parts;
        out.push({
          geometry: { type: "Point", coordinates: [lng, lat] },
          properties: {
            title: name,
            description: proxiedDesc, // use proxied description
            icon: "https://maps.gstatic.com/mapfiles/ms2/micons/red-dot.png",
            timestamp: Date.now(),
          },
        });
      }
    });
    (node.Folder || []).forEach(walk);
  }

  walk(doc);
  return out;
}

/** 🔒 Secure sync (for Cloud Scheduler) */
exports.syncFromMyMaps = functions.https.onRequest(async (req, res) => {
  const AUTH_TOKEN = "ChineseCheckers-isM4pl3Str1ng";
  const authHeader = req.headers.authorization || "";

  if (AUTH_TOKEN && authHeader !== `Bearer ${AUTH_TOKEN}`) {
    res.status(403).send("❌ Unauthorized request");
    return;
  }

  cors(req, res, async () => {
    try {
      const doc = await fetchKML();
      const newPoints = extractPlacemarks(doc);
      const ref = admin.database().ref("/features");
      const snap = await ref.once("value");
      const existing = snap.val() || {};
      const merged = { ...existing };

      newPoints.forEach((f) => {
        let key = `${f.properties.title}-${f.geometry.coordinates.join(",")}`;
        key = key.replace(/[.#$/[\]\s,]/g, "_").toLowerCase();
        merged[key] = f;
      });

      await ref.set(merged);
      await admin.database().ref("/lastSyncTime").set(new Date().toISOString());
      res.set("Access-Control-Allow-Origin", "*");
      res
        .status(200)
        .send(`✅ Secure sync merged ${newPoints.length} points from My Maps.`);
    } catch (err) {
      console.error("Sync error:", err);
      res.status(500).send("❌ Sync failed: " + err.message);
    }
  });
});

/** 🌐 Public sync (for website) — no auth */
exports.publicSyncFromMyMaps = functions.https.onRequest(async (req, res) => {
  cors(req, res, async () => {
    try {
      const doc = await fetchKML();
      const newPoints = extractPlacemarks(doc);
      const ref = admin.database().ref("/features");
      const snap = await ref.once("value");
      const existing = snap.val() || {};
      const merged = { ...existing };

      newPoints.forEach((f) => {
        let key = `${f.properties.title}-${f.geometry.coordinates.join(",")}`;
        key = key.replace(/[.#$/[\]\s,]/g, "_").toLowerCase();
        merged[key] = f;
      });

      await ref.set(merged);
      await admin.database().ref("/lastSyncTime").set(new Date().toISOString());
      res.set("Access-Control-Allow-Origin", "*");
      res
        .status(200)
        .send(`✅ Public sync merged ${newPoints.length} points from My Maps.`);
    } catch (err) {
      console.error("Public sync error:", err);
      res.status(500).send("❌ Public sync failed: " + err.message);
    }
  });
});

/** 🧹 Cleanup (for daily Cloud Scheduler) */
exports.cleanupOldMarkers = functions.https.onRequest(async (req, res) => {
  try {
    const AUTH_TOKEN = "ChineseCheckers-isM4pl3Str1ng";
    const authHeader = req.headers.authorization || "";
    if (AUTH_TOKEN && authHeader !== `Bearer ${AUTH_TOKEN}`) {
      return res.status(403).send("❌ Unauthorized request");
    }

    const cutoff = Date.now() - 1000 * 60 * 60 * 24 * 7; // 7 days
    const ref = admin.database().ref("/features");
    const snap = await ref.once("value");
    const updates = {};
    const deletedTitles = [];

    snap.forEach((child) => {
      const val = child.val();
      const ts = val?.properties?.timestamp;
      if (!ts || ts < cutoff) {
        updates[child.key] = null;
        deletedTitles.push(val?.properties?.title || "(untitled)");
      }
    });

    if (Object.keys(updates).length > 0) {
      await ref.update(updates);

      const logRef = admin.database().ref("/deletionLog").push();
      await logRef.set({
        deletedMarkers: deletedTitles,
        deletedCount: deletedTitles.length,
        timestamp: new Date().toISOString(),
      });

      const logListRef = admin.database().ref("/deletionLog");
      const logSnap = await logListRef.once("value");
      const entries = logSnap.val() || {};
      const keys = Object.keys(entries);
      if (keys.length > 30) {
        const excess = keys.length - 30;
        const oldest = keys.slice(0, excess);
        const trim = {};
        oldest.forEach((k) => (trim[k] = null));
        await logListRef.update(trim);
      }

      const msg = `🧹 Deleted ${deletedTitles.length} expired markers`;
      console.log(msg);
      res.status(200).send(msg);
    } else {
      const msg = "✅ No old markers to delete";
      console.log(msg);
      res.status(200).send(msg);
    }
  } catch (err) {
    console.error("Cleanup error:", err);
    res.status(500).send("❌ Cleanup failed: " + err.message);
  }
});





































