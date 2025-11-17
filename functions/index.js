/*****************************************************************************************
 *  Altai News Radio – FINAL Polymarket Integration (Gamma-based, Region Keywords, Option C)
 *  Features:
 *   - Uses Gamma /events?closed=false
 *   - Strong “geopolitics anchor” filter (no irrelevant markets)
 *   - Region classification via /polymarketRegionKeywords
 *   - Stores marketSlugs (no URL guessing: UI uses Search)
 *   - Writes per-region (safe for RTDB)
 *   - Includes cleanup + imageProxy functions
 *****************************************************************************************/

const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");

admin.initializeApp();

const db = admin.database();
const storage = admin.storage();

/* ============================================================
   MEDIA CLEANUP HELPERS
   ============================================================ */
function isDeletableImage(filename) {
  const lower = filename.toLowerCase();
  return (
    lower.endsWith(".png") ||
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".webp")
  );
}

/* ============================================================
   WEEKLY MEDIA CLEANUP
   ============================================================ */
exports.cleanupOldMedia = onSchedule(
  {
    schedule: "every monday 00:00",
    timeZone: "UTC",
  },
  async () => {
    const bucket = storage.bucket();
    const [files] = await bucket.getFiles({ prefix: "media/" });
    const now = Date.now();
    const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

    for (const file of files) {
      const name = file.name;
      if (name.endsWith("/")) continue;
      if (name.toLowerCase().endsWith(".mp4")) continue;
      if (name.split("/").length > 2) continue;
      if (!isDeletableImage(name)) continue;

      try {
        const [metadata] = await file.getMetadata();
        const updated = new Date(metadata.updated).getTime();
        if (now - updated > MAX_AGE_MS) await file.delete();
      } catch {}
    }
  }
);

/* ============================================================
   MANUAL MEDIA CLEANUP
   ============================================================ */
exports.cleanupOldMedia_manual = onRequest(async (req, res) => {
  const bucket = storage.bucket();
  const [files] = await bucket.getFiles({ prefix: "media/" });
  const now = Date.now();
  const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

  for (const file of files) {
    const name = file.name;
    if (name.endsWith("/")) continue;
    if (name.toLowerCase().endsWith(".mp4")) continue;
    if (name.split("/").length > 2) continue;
    if (!isDeletableImage(name)) continue;

    try {
      const [metadata] = await file.getMetadata();
      const updated = new Date(metadata.updated).getTime();
      if (now - updated > MAX_AGE_MS) await file.delete();
    } catch {}
  }

  res.send("Manual cleanup complete.");
});

/* ============================================================
   IMAGE PROXY
   ============================================================ */
exports.imageProxy = onRequest(async (req, res) => {
  try {
    const url =
      req.query.url ||
      (req.body && req.body.url);

    if (!url) return res.status(400).send("Missing url");

    const r = await fetch(url);
    if (!r.ok) return res.status(r.status).send("Fetch failed");

    res.set("Content-Type", r.headers.get("content-type") || "image/jpeg");
    res.set("Cache-Control", "public,max-age=3600");
    res.send(Buffer.from(await r.arrayBuffer()));
  } catch (err) {
    res.status(500).send("Proxy error");
  }
});

/* ============================================================
   POLYMARKET IMPORTER – Clean, Search-based links (OPTION C)
   ============================================================ */

const GAMMA_BASE = "https://gamma-api.polymarket.com";

const GEO_ANCHORS = [
  "attack","strike","border","ceasefire","military","missile",
  "airstrike","drone","shelling","invasion","occupation","frontline",
  "troops","clashes","conflict","rocket","rockets","houthi","hezbollah",
  "idf","hamas","gaza","rafah","hostilities","raid","bombardment",
  "evacuate","evacuation"
];

const DEFAULT_REGION_KEYWORDS = {
  ukraine: ["ukraine","kyiv","kiev","crimea","kharkiv","donetsk","luhansk"],
  gaza: ["gaza","rafah","hamas"],
  israel: ["israel","idf","jerusalem","netanyahu"],
  iran: ["iran","tehran","irgc"],
  middle_east: [
    "saudi arabia","saudi","iraq","jordan","gulf",
    "persian gulf","red sea","suez","suez canal"
  ],
  china: ["china","taiwan","beijing","pla","taipei"],
  india_pakistan: ["india","pakistan","kashmir"],
  thailand_cambodia: ["thailand","cambodia","bangkok","phnom"],
  venezuela: ["venezuela","maduro","caracas"],
  south_korea: ["south korea","north korea","seoul","pyongyang"],
  yemen: ["yemen","houthi","houthis"],
  syria: ["syria","damascus","aleppo"],
  turkey: ["turkey","ankara","erdogan"],
  mexico: ["mexico","cartel","cartels"],
  armenia_azerbaijan: ["armenia","azerbaijan","nagorno","karabakh"]
};

// Helper for regex escaping
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Gamma GET helper
async function gammaGetJson(query) {
  const res = await fetch(GAMMA_BASE + query);
  if (!res.ok) {
    const t = await res.text();
    throw new Error(`Gamma error ${res.status}: ${t}`);
  }
  return res.json();
}

// Load or seed region keywords
async function loadRegionKeywords() {
  const ref = db.ref("polymarketRegionKeywords");
  const snap = await ref.get();

  if (snap.exists()) return snap.val();

  await ref.set(DEFAULT_REGION_KEYWORDS);
  return DEFAULT_REGION_KEYWORDS;
}

// Classifier
function classifyEvent(event, regionKeywords) {
  const t = (event.title || "").toLowerCase();
  const d = (event.description || "").toLowerCase();
  const sl = (event.slug || "").toLowerCase();

  const tags = Array.isArray(event.tags)
    ? event.tags.map(t => (t.label || t.slug || "").toLowerCase()).join(" ")
    : "";
  const cats = Array.isArray(event.categories)
    ? event.categories.map(c => (c.label || c.slug || "").toLowerCase()).join(" ")
    : "";

  const full = [t, d, sl, tags, cats].join(" ");

  // must pass geopolitics anchor
  let geo = false;
  for (const a of GEO_ANCHORS) {
    const re = new RegExp(`\\b${escapeRegex(a)}\\b`, "i");
    if (re.test(full)) {
      geo = true;
      break;
    }
  }
  if (!geo) return null;

  // region match
  for (const [region, kws] of Object.entries(regionKeywords)) {
    for (const kw of kws) {
      const re = new RegExp(`\\b${escapeRegex(kw.toLowerCase())}\\b`, "i");
      if (re.test(full)) return region;
    }
  }

  return null;
}

// Build simplified event record
function buildEventRecord(event, region) {
  const title = event.title || event.slug || "";
  const eventSlug = event.slug || event.id;

  const marketSlugs =
    Array.isArray(event.markets)
      ? event.markets.map(m => m.slug).filter(Boolean)
      : [];

  const endDate =
    event.endDate ||
    event.endTime ||
    event.end_date ||
    event.end_time ||
    null;

  const volume =
    event.volume ||
    event.volume_num ||
    event.volume24h ||
    event.liquidity ||
    0;

  return {
    category: "Geopolitics",
    region,
    question: title,
    slug: eventSlug,
    gammaEventId: event.id,
    endDate: endDate || null,
    lastUpdated: Date.now(),
    volume,
    marketSlugs
  };
}

// MAIN IMPORTER
async function fetchAndStorePolymarketMarkets_Gamma() {
  logger.info("Gamma importer starting…");

  const regionKeywords = await loadRegionKeywords();
  const byRegion = {};

  let offset = 0;
  const limit = 200;

  while (true) {
    const events = await gammaGetJson(`/events?closed=false&limit=${limit}&offset=${offset}`);
    if (!Array.isArray(events) || events.length === 0) break;

    for (const ev of events) {
      const region = classifyEvent(ev, regionKeywords);
      if (!region) continue;

      const rec = buildEventRecord(ev, region);
      if (!rec) continue;

      if (!byRegion[region]) byRegion[region] = {};
      byRegion[region][rec.slug] = rec;
    }

    if (events.length < limit) break;
    offset += limit;
  }

  const root = db.ref("polymarketMarkets");
  await root.set(null);

  for (const [region, items] of Object.entries(byRegion)) {
    await root.child(region).set(items);
  }

  logger.info("Gamma importer finished.");
}

/* ============================================================
   TRIGGERS
   ============================================================ */

exports.refreshPolymarketMarkets = onSchedule(
  {
    schedule: "every 30 minutes",
    timeZone: "UTC",
    memory: "512MiB",
    timeoutSeconds: 300,
  },
  async () => {
    try {
      await fetchAndStorePolymarketMarkets_Gamma();
    } catch (err) {
      logger.error("Scheduled importer failed:", err);
    }
  }
);

exports.refreshPolymarketMarkets_manual = onRequest(
  {
    memory: "512MiB",
    timeoutSeconds: 300,
  },
  async (req, res) => {
    try {
      await fetchAndStorePolymarketMarkets_Gamma();
      res.send("Geopolitics markets refreshed (search-based URLs).");
    } catch (err) {
      res.status(500).send("Error: " + err.message);
    }
  }
);
