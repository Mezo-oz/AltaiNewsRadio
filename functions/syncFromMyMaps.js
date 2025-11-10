// functions/syncFromMyMaps.js
// Parses a public or Firebase Storage–hosted KML feed and syncs its markers to Firebase Realtime Database.

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");
const fetch = global.fetch;
const xml2js = require("xml2js");

// Initialize Firebase Admin if not already initialized
if (!admin.apps.length) admin.initializeApp();

const db = admin.database();

/**
 * Helper: makeFirebaseSafeKey()
 */
function makeFirebaseSafeKey(title, lat, lng) {
  const safeTitle = String(title)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^\w-]+/g, "");

  const safeLat = String(lat).replace(/[.#$/\[\]]/g, "_");
  const safeLng = String(lng).replace(/[.#$/\[\]]/g, "_");

  const key = `${safeTitle}-${safeLat}_${safeLng}`.replace(/[.#$/\[\]]/g, "_");
  return key.substring(0, 100);
}

/**
 * publicSyncFromMyMaps — reads and parses exported KML.
 */
exports.publicSyncFromMyMaps = onRequest(async (req, res) => {
  // --- Allow browser access (CORS) ---
  res.set("Access-Control-Allow-Origin", "https://anrtestmap.web.app");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).send("");

  try {
    console.log("🔄 Syncing data from exported KML...");

    const KML_URL =
      "https://firebasestorage.googleapis.com/v0/b/anrtestmap.firebasestorage.app/o/ANRTestMap.kml?alt=media&token=73b25a29-46d0-4ef0-9392-076a3e21a04d";

    const response = await fetch(KML_URL);
    if (!response.ok)
      throw new Error(`Fetch failed: ${response.status} ${response.statusText}`);
    const kmlText = await response.text();

    const parser = new xml2js.Parser({ explicitArray: false });
    const kmlData = await parser.parseStringPromise(kmlText);

    // Recursively collect placemarks
    function collectPlacemarks(node, list = []) {
      if (!node) return list;
      if (node.Placemark) {
        const items = Array.isArray(node.Placemark)
          ? node.Placemark
          : [node.Placemark];
        list.push(...items);
      }
      if (node.Folder) {
        const folders = Array.isArray(node.Folder)
          ? node.Folder
          : [node.Folder];
        folders.forEach((f) => collectPlacemarks(f, list));
      }
      return list;
    }

    const placemarks = collectPlacemarks(kmlData?.kml?.Document);
    if (!placemarks.length)
      return res.status(400).send("No markers found in KML file.");

    console.log(`📍 Found ${placemarks.length} placemarks in KML file.`);

    const ref = db.ref("/features");
    const newData = {};
    let added = 0,
      skipped = 0;

    for (const p of placemarks) {
      const name = p.name || "";
      const coords = p?.Point?.coordinates?.trim() || "";
      if (!coords || !name.trim()) {
        skipped++;
        continue;
      }
      const [lng, lat] = coords.split(",").map(Number);
      if (!lat || !lng) {
        skipped++;
        continue;
      }

      const key = makeFirebaseSafeKey(name, lat, lng);
      newData[key] = {
        geometry: { coordinates: [lng, lat] },
        properties: {
          title: name,
          description: p.description || "",
          image:
            p?.ExtendedData?.Data?.value ||
            (p.description?.match(/<img[^>]+src="([^"]+)"/)?.[1] ?? null),
        },
      };
      added++;
    }

    // Remove old "point_" entries
    const existingSnap = await ref.once("value");
    const existingData = existingSnap.val() || {};
    let removed = 0;
    for (const key in existingData) {
      if (key.toLowerCase().startsWith("point_")) {
        await ref.child(key).remove();
        removed++;
      }
    }

    await ref.set(newData);
    await db.ref("/lastSyncTime").set(new Date().toISOString());

    console.log(
      `✅ Sync complete — Added: ${added}, Skipped: ${skipped}, Removed old: ${removed}`
    );
    res
      .status(200)
      .send(
        `Sync complete — Added: ${added}, Skipped: ${skipped}, Removed old: ${removed}`
      );
  } catch (err) {
    console.error("❌ Sync failed:", err);
    res.status(500).send("Error syncing KML data: " + err.message);
  }
});

/**
 * cleanupOldMarkers — removes empty or duplicated markers manually.
 */
exports.cleanupOldMarkers = onRequest(async (req, res) => {
  // --- Allow browser access (CORS) ---
  res.set("Access-Control-Allow-Origin", "https://anrtestmap.web.app");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(204).send("");

  try {
    console.log("🧹 Running cleanupOldMarkers...");
    const ref = db.ref("/features");
    const snapshot = await ref.once("value");
    const data = snapshot.val() || {};

    let deleted = 0;
    for (const key in data) {
      if (key.toLowerCase().startsWith("point_")) {
        await ref.child(key).remove();
        deleted++;
      }
    }

    console.log(`🧾 Cleanup finished — Deleted ${deleted} orphaned markers`);
    res
      .status(200)
      .send(`Cleanup finished — Deleted ${deleted} orphaned markers`);
  } catch (err) {
    console.error("❌ Cleanup failed:", err);
    res.status(500).send("Cleanup failed: " + err.message);
  }
}); // <-- this closing brace was missing

// ---- Scheduled Weekly (Daily) Sync ----
/**
 * Runs automatically once per day at 02:00 UTC.
 * Change "0 2 * * *" to "0 2 * * 0" for weekly on Sunday.
 */
exports.dailyAutoSync = onSchedule("0 2 * * *", async (event) => {
  console.log("⏰ Running scheduled KML sync...");
  try {
    const fakeReq = { method: "GET" };
    const fakeRes = {
      status: (code) => ({
        send: (msg) => console.log(`HTTP ${code}: ${msg}`),
      }),
      set: () => {},
    };
    await exports.publicSyncFromMyMaps.run(fakeReq, fakeRes);
    console.log("✅ Scheduled sync completed successfully.");
  } catch (err) {
    console.error("❌ Scheduled sync failed:", err);
  }
});














































