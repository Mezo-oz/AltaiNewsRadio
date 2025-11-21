// functions/index.js

const { onRequest } = require("firebase-functions/v2/https");
const { logger } = require("firebase-functions");
const { onValueDeleted } = require("firebase-functions/v2/database");
const { onSchedule } = require("firebase-functions/v2/scheduler");

const admin = require("firebase-admin");
admin.initializeApp();
const db = admin.database();


/* ============================================================
   DELETE MEDIA WHEN A MARKER IS DELETED (V2 — FIXED)
   ============================================================ */
exports.deleteMarkerMedia = onValueDeleted(
  "/features/{featureId}",
  async (event) => {

    // v2 RTDB uses event.data directly
    const data = event.data.val();
    const featureId = event.params.featureId;

    if (!data || !data.properties || !data.properties.image) {
      logger.info(`No image to delete for feature ${featureId}`);
      return;
    }

    const imageUrl = data.properties.image;
    const bucket = admin.storage().bucket();  // <-- safer than storage.bucket()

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
   IMAGE PROXY
   ============================================================ */
exports.imageProxy = onRequest(async (req, res) => {
  try {
    const url =
      (req.query.url && String(req.query.url)) ||
      (req.body && req.body.url && String(req.body.url));

    if (!url) {
      res.status(400).send("Missing 'url' parameter.");
      return;
    }

    logger.info("Proxying image:", url);

    const response = await fetch(url);
    if (!response.ok) {
      logger.error(`Image fetch failed: ${response.status} ${response.statusText}`);
      res.status(response.status).send(`Failed: ${response.statusText}`);
      return;
    }

    const ct = response.headers.get("content-type") || "image/jpeg";
    res.set("Content-Type", ct);
    res.set("Cache-Control", "public, max-age=3600");

    const buffer = Buffer.from(await response.arrayBuffer());
    res.status(200).send(buffer);
  } catch (err) {
    logger.error("imageProxy error:", err);
    res.status(500).send("Internal Server Error");
  }
});

/* ============================================================
   REGION CLASSIFIER — KEYWORD FALLBACK
   ============================================================ */
function classifyRegionFallback(question) {
  const q = (question || "").toLowerCase();

  if (/ukraine|kyiv|kiev|donetsk|luhansk|crimea|dnipro|odesa|odessa|kharkiv/.test(q)) return "ukraine";
  if (/gaza|rafah|hamas/.test(q)) return "gaza";
  if (/israel|tel aviv|idf|jerusalem|netanyahu/.test(q)) return "israel";
  if (/china|taiwan|beijing|pla|taipei|strait/.test(q)) return "china";
  if (/thailand|cambodia|bangkok|phnom penh/.test(q)) return "thailand_cambodia";
  if (/venezuela|maduro|caracas/.test(q)) return "venezuela";
  if (/middle east|saudi|iraq|jordan|gulf/.test(q)) return "middle_east";
  if (/india|pakistan|kashmir|delhi|islamabad/.test(q)) return "india_pakistan";
  if (/iran|tehran|irgc/.test(q)) return "iran";
  if (/korea|seoul|pyongyang/.test(q)) return "south_korea";
  if (/yemen|houthi|aden|bab el-mandeb/.test(q)) return "yemen";
  if (/syria|damascus|aleppo/.test(q)) return "syria";
  if (/turkey|ankara|erdogan/.test(q)) return "turkey";

  return null;
}

/* ============================================================
   REGION CLASSIFIER — OPTION C
   (Category hints + fallback)
   ============================================================ */
function inferRegionFromMarket(market) {
  const question = market.question || market.title || "";

  // Gamma has "category" and sometimes subcategory in related event objects.
  // We mainly rely on question text for now.
  return classifyRegionFallback(question);
}

/* ============================================================
   GAMMA MARKETS API (OFFICIAL)
   ============================================================ */

const GAMMA_MARKETS_URL = "https://gamma-api.polymarket.com/markets";

/**
 * Fetch one page of markets from Gamma API.
 */
async function fetchGammaMarketsPage(offset, limit = 500) {
  const url = `${GAMMA_MARKETS_URL}?closed=false&limit=${limit}&offset=${offset}`;
  logger.info(`Fetching Gamma markets page: ${url}`);

  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text();
    logger.error("Gamma markets API failed:", res.status, text);
    throw new Error(`Gamma markets API error ${res.status}`);
  }

  const data = await res.json();
  if (!Array.isArray(data)) {
    logger.warn("Gamma /markets response is not an array, got:", typeof data);
    return [];
  }
  return data;
}

/**
 * Build our internal market record from a Gamma market object.
 */
function buildPolymarketRecordFromGamma(m) {
  const question = m.question || "";
  const slug = m.slug || "";
  if (!slug || !question) return null;

  const url = `https://polymarket.com/event/${slug}`;

  const endDateIso = m.endDateIso || m.endDate || null;
  const endDate = endDateIso ? Date.parse(endDateIso) || null : null;

  const volume =
    m.volumeNum ??
    m.volume ??
    0;

  // Outcomes/outcomePrices may be JSON strings or arrays depending on Gamma config.
  let outcomes = [];
  try {
    let names = m.outcomes;
    let prices = m.outcomePrices;

    if (typeof names === "string") {
      try { names = JSON.parse(names); } catch (_) {}
    }
    if (typeof prices === "string") {
      try { prices = JSON.parse(prices); } catch (_) {}
    }

    if (Array.isArray(names)) {
      outcomes = names.map((name, idx) => ({
        name,
        price: Array.isArray(prices) ? prices[idx] ?? null : null,
      }));
    }
  } catch (err) {
    logger.warn("Error parsing outcomes/outcomePrices for", slug, err);
  }

  return {
    category: m.category || "Geopolitics",
    question,
    slug,
    url,
    endDate,
    lastUpdated: Date.now(),
    volume,
    active: m.active === true && m.closed !== true,
    closed: !!m.closed,
    outcomes,
  };
}

/**
 * MAIN IMPORTER — FINAL VERSION (Gamma API + nested event.title)
 */
async function fetchAndStorePolymarketMarkets_Gamma() {
  logger.info("Starting Gamma geopolitics importer (final version)…");

  const byRegion = {};
  const pageSize = 500;
  let offset = 0;

  while (true) {
    const markets = await fetchGammaMarketsPage(offset, pageSize);
    if (!markets.length) break;

    logger.info(`Processing ${markets.length} markets from offset ${offset}…`);

    for (const m of markets) {
      // Extract nested event title
      // Extract nested event title
const event = Array.isArray(m.events) && m.events.length > 0 ? m.events[0] : null;
const title = event?.title || m.slug || "";
const titleLower = title.toLowerCase();

    // 1️⃣ SPORTS BLACKLIST — safe, geopolitics-friendly
    const isSports =
      // FIFA Friendlies pattern: fif-AAA-BBB-YYYY-MM-DD
      /\bfif-[a-z]{3}-[a-z]{3}-\d{4}-\d{2}-\d{2}\b/.test(titleLower) ||

      // Generic sports/fifa/league terms
      /\bfifa\b/.test(titleLower) ||
      /\buefa\b/.test(titleLower) ||
      /\bconcacaf\b/.test(titleLower) ||
      /\bconmebol\b/.test(titleLower) ||
      /\bnba\b/.test(titleLower) ||
      /\bnfl\b/.test(titleLower) ||
      /\bnhl\b/.test(titleLower) ||
      /\bmlb\b/.test(titleLower) ||
      /\bmls\b/.test(titleLower) ||
      /\bncaa\b/.test(titleLower) ||
      /\bpremier league\b/.test(titleLower) ||
      /\bchampions league\b/.test(titleLower) ||
      /\bbundesliga\b/.test(titleLower) ||
      /\bla liga\b/.test(titleLower) ||
      /\bserie a\b/.test(titleLower) ||

      // Sports-specific vocabulary (NEVER used in geopolitics)
      /\bfixture\b/.test(titleLower) ||
      /\bodds\b/.test(titleLower) ||
      /\bspread\b/.test(titleLower) ||
      /\bmoneyline\b/.test(titleLower) ||
      /\bover\/under\b/.test(titleLower) ||
      // "draw" used ONLY in sports as "tie"
      /\bdraw\b/.test(titleLower) ||

      // International sports match patterns (Qatar VS Canada etc.)
      /\bvs [a-z]{3}\b/.test(titleLower) ||
      /\bvs\b/.test(titleLower);

    // Skip sports markets entirely
    if (isSports) continue;


    // 2️⃣ GEOPOLITICS DETECTOR — strict & safe
    const isGeopolitics =
      /\bukraine\b/.test(titleLower) ||
      /\brussia\b/.test(titleLower) ||
      /\bgaza\b/.test(titleLower) ||
      /\bisrael\b/.test(titleLower) ||
      /\bhamas\b/.test(titleLower) ||
      /\biran\b/.test(titleLower) ||
      /\btaiwan\b/.test(titleLower) ||
      /\bchina\b/.test(titleLower) ||
      /\bvenezuela\b/.test(titleLower) ||
      /\bcambodia\b/.test(titleLower) ||
      /\bthailand\b/.test(titleLower) ||
      /\bpakistan\b/.test(titleLower) ||
      /\bindia\b/.test(titleLower) ||
      /\byemen\b/.test(titleLower) ||
      /\bsyria\b/.test(titleLower) ||
      /\bkorea\b/.test(titleLower) ||
      /\bjerusalem\b/.test(titleLower) ||
      /\bcrimea\b/.test(titleLower) ||
      /\bkharkiv\b/.test(titleLower) ||
      /\bdonetsk\b/.test(titleLower) ||
      /\brafah\b/.test(titleLower) ||
      /\bmiddle east\b/.test(titleLower);

    if (!isGeopolitics) continue;

      // Infer region
      const region = classifyRegionFallback(title);
      if (!region) continue;

      // Build record combining root + event
      const record = {
        category: "Geopolitics",
        question: title,
        slug: m.slug,
        url: `https://polymarket.com/event/${m.slug}`,
        endDate: m.endDateIso ? Date.parse(m.endDateIso) || null : null,
        lastUpdated: Date.now(),
        volume: Number(m.volume) || 0,
        outcomes: (() => {
          let names = m.outcomes;
          let prices = m.outcomePrices;

          try {
            if (typeof names === "string") names = JSON.parse(names);
            if (typeof prices === "string") prices = JSON.parse(prices);
          } catch (_) {}

          if (Array.isArray(names)) {
            return names.map((name, idx) => ({
              name,
              price: Array.isArray(prices) ? prices[idx] ?? null : null,
            }));
          }
          return [];
        })(),
        image: event?.image || null,
        eventDate: event?.eventDate || null,
      };

      if (!record.slug) continue;

      // Store into region bucket
      if (!byRegion[region]) byRegion[region] = {};
      byRegion[region][record.slug] = record;
    }

    if (markets.length < pageSize) break;
    offset += pageSize;
  }

  logger.info("Finished processing Gamma markets. Regions found:", Object.keys(byRegion));

  // Overwrite DB
  await db.ref("polymarketMarkets").set(byRegion);

  logger.info("Gamma geopolitics import complete (final version).");
}

/* ============================================================
   SCHEDULED IMPORT (every 30 minutes)
   ============================================================ */
exports.refreshPolymarketMarkets = onSchedule(
  {
    schedule: "every 30 minutes",
    timeZone: "UTC",
    memory: "512MiB",
    timeoutSeconds: 180,
  },
  async () => {
    try {
      await fetchAndStorePolymarketMarkets_Gamma();
    } catch (err) {
      logger.error("Scheduled Polymarket Gamma importer failed:", err);
    }
  }
);

/* ============================================================
   MANUAL IMPORT ENDPOINT
   ============================================================ */
exports.refreshPolymarketMarkets_manual = onRequest(
  {
    memory: "512MiB",
    timeoutSeconds: 180,
  },
  async (req, res) => {
    try {
      await fetchAndStorePolymarketMarkets_Gamma();
      res.status(200).send("Geopolitics markets refreshed from Gamma API.");
    } catch (err) {
      logger.error("Manual Polymarket Gamma importer failed:", err);
      res.status(500).send("Error: " + err.message);
    }
  }
);

/* ============================================================
   AUTH GATE FOR LOCKING /editor AND /analysis
   ============================================================ */
const path = require("path");

exports.authGate = onRequest(async (req, res) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : null;

    if (!token) {
      return res.status(401).send("Unauthorized");
    }

    const decoded = await admin.auth().verifyIdToken(token).catch(() => null);
    if (!decoded) {
      return res.status(401).send("Unauthorized");
    }

    // Determine which admin page is being accessed
    const folder = req.path.startsWith("/editor") ? "editor" : "analysis";

    // Serve index.html from the correct folder
    return res.sendFile("index.html", {
      root: path.join(__dirname, "../public", folder)
    });

  } catch (err) {
    console.error("authGate error:", err);
    return res.status(401).send("Unauthorized");
  }
});

/* ============================================================
   DEEPSTATE TERRITORY AREA CALCULATION (FINAL VERSION)
   ============================================================ */

const turf = require("@turf/turf");
const TOTAL_UKRAINE_KM2 = 603628; // DeepState reference total area

exports.deepStateProxy = onRequest(async (req, res) => {
  res.set("Access-Control-Allow-Origin", "*");

  try {
    // Fetch DeepState polygon layers
    const url = "https://deepstatemap.live/api/territory";
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("DeepState responded with HTTP " + response.status);
    }

    const layers = await response.json();

    // DeepState shapes:
    // layers[0] = occupied areas (before + after 2022)
    // layers[1] = liberated
    // layers[2] = maybe unknown (not always present)

    let occupiedTotal = 0;
    let liberatedTotal = 0;
    let unknownTotal = 0;

    if (layers[0]) {
      occupiedTotal = turf.area(layers[0]) / 1_000_000; // km²
    }
    if (layers[1]) {
      liberatedTotal = turf.area(layers[1]) / 1_000_000;
    }
    if (layers[2]) {
      unknownTotal = turf.area(layers[2]) / 1_000_000;
    }

    // DeepState does NOT distinguish before/after Feb 2022 anymore
    // But your UI expects both. We approximate:
    //
    // - "occupiedBefore" is territory Russia held prior to Feb 2022 (Crimea + Donbas)
    //   = roughly 43,000 km² (stable baseline)
    //
    // - "occupiedAfter" = occupiedTotal - baseline

    const BASELINE_BEFORE_2022 = 43000; // Crimea + LDNR regions

    const occupiedBefore = BASELINE_BEFORE_2022;
    const occupiedAfter = Math.max(occupiedTotal - BASELINE_BEFORE_2022, 0);

    const totalOccupied = occupiedBefore + occupiedAfter;

    function pct(v) {
      return Number(((v / TOTAL_UKRAINE_KM2) * 100).toFixed(2));
    }

    const result = {
      occupiedAfterFeb2022: {
        km2: Math.round(occupiedAfter),
        percent: pct(occupiedAfter)
      },
      occupiedBeforeFeb2022: {
        km2: Math.round(occupiedBefore),
        percent: pct(occupiedBefore)
      },
      liberated: {
        km2: Math.round(liberatedTotal),
        percent: pct(liberatedTotal)
      },
      unknown: {
        km2: Math.round(unknownTotal),
        percent: pct(unknownTotal)
      },
      totalTemporarilyOccupied: {
        km2: Math.round(totalOccupied),
        percent: pct(totalOccupied)
      }
    };

    return res.status(200).json(result);

  } catch (err) {
    console.error("DeepState Proxy Error:", err);
    return res.status(500).json({
      error: "Failed to compute DeepState stats",
      details: String(err)
    });
  }
});


/**
 * Builds a News Sitemap XML string.
 */
function buildNewsSitemap(items) {
  const header =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<news:newsmap xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n` +
    `              xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n`;

  const footer = `\n</news:newsmap>`;

  let body = "";

  items.forEach(item => {
    const {
      id,
      title,
      titleRu,
      timestamp,
      region
    } = item;

    // English entry
    body += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <news:news>
      <news:publication>
        <news:name>Altai News Radio</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${timestamp}</news:publication_date>
      <news:title>${title}</news:title>
    </news:news>
  </url>
`;

    // If RU title exists, also output RU URL
    if (titleRu) {
      body += `
  <url>
    <loc>https://altainewsrad.io/ru/event/${id}</loc>
    <news:news>
      <news:publication>
        <news:name>Altai News Radio (RU)</news:name>
        <news:language>ru</news:language>
      </news:publication>
      <news:publication_date>${timestamp}</news:publication_date>
      <news:title>${titleRu}</news:title>
    </news:news>
  </url>
`;
    }
  });

  return header + body + footer;
}

const { onRequest: onRequestV2 } = require("firebase-functions/v2/https");

/* ============================================================
   V2 — NEWS SITEMAP (48 hours)
============================================================ */
exports.sitemapNews = onRequestV2(async (req, res) => {
  try {
    const now = Date.now();
    const cutoff = now - 48 * 60 * 60 * 1000;

    const snap = await db.ref("features").once("value");
    const features = snap.val() || {};

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<news:newsmap xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
              xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n`;

    Object.entries(features).forEach(([id, feat]) => {
      const p = feat.properties || {};
      if (!p.createdAt || p.createdAt < cutoff) return;

      const iso = new Date(p.createdAt).toISOString();
      xml += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <news:news>
      <news:publication>
        <news:name>Altai News Radio</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${iso}</news:publication_date>
      <news:title>${p.title || "Event"}</news:title>
    </news:news>
  </url>`;
    });

    xml += `\n</news:newsmap>`;

    res.set("Content-Type", "application/xml").status(200).send(xml);

  } catch (err) {
    console.error(err);
    res.status(500).send("News sitemap failed.");
  }
});


/* ============================================================
   V2 — EVENT SITEMAP (all events ever)
============================================================ */
exports.sitemapEvents = onRequestV2(async (req, res) => {
  try {
    const snap = await db.ref("features").once("value");
    const features = snap.val() || {};

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

    Object.entries(features).forEach(([id, feat]) => {
      const p = feat.properties || {};
      const iso = new Date(p.createdAt || Date.now()).toISOString();

      xml += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <lastmod>${iso}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`;
    });

    xml += `\n</urlset>`;

    res.set("Content-Type", "application/xml").status(200).send(xml);

  } catch (err) {
    console.error(err);
    res.status(500).send("Events sitemap failed.");
  }
});


/* ============================================================
   V2 — IMAGE SITEMAP (all event images)
============================================================ */
/* ============================================================
   IMAGE SITEMAP FIXED — with XML escaping
============================================================ */
exports.sitemapImages = onRequestV2(async (req, res) => {
  try {
    const snap = await db.ref("features").once("value");
    const features = snap.val() || {};

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;

    Object.entries(features).forEach(([id, feat]) => {
      const p = feat.properties || {};
      if (!p.image) return;

      // Escape special characters for XML
      const img = p.image
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      const title = (p.title || "Event Image")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      xml += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <image:image>
      <image:loc>${img}</image:loc>
      <image:title>${title}</image:title>
    </image:image>
  </url>`;
    });

    xml += `\n</urlset>`;

    res.set("Content-Type", "application/xml").status(200).send(xml);

  } catch (err) {
    console.error("ERROR in sitemapImages:", err);
    res.status(500).send("Image sitemap generation failed");
  }
});

// ============================================================
// ALTAI AI CHAT — GPT-5.1 REGION SNAPSHOT BACKEND
// ============================================================

let openaiClient = null;

// ------------------------------
// INIT OPENAI CLIENT
// ------------------------------
async function getOpenAIClient() {
  if (!openaiClient) {
    const OpenAI = (await import("openai")).default;
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiClient;
}

// ------------------------------
// LOAD A SMALL REGION SNAPSHOT FROM FIREBASE
// ------------------------------
async function loadAltaiRegionSnapshot(regionId) {
  // 1) EVENTS: load from /features
  const eventsSnap = await db.ref("features").once("value");
  const allFeatures = eventsSnap.val() || {};

  let events = Object.entries(allFeatures)
    .map(([id, feat]) => {
      const p = feat.properties || {};
      const g = feat.geometry || {};
      const coords = Array.isArray(g.coordinates) ? g.coordinates : [null, null];

      return {
        id,
        region: (p.region || "").toLowerCase(),
        title: p.title || "Untitled",
        createdAt: p.createdAt || 0,
        description: p.description || "",
        lat: coords[1],
        lng: coords[0]
      };
    });

  // Filter to region if specified
  if (regionId) {
    const rLower = regionId.toLowerCase();
    events = events.filter(e => e.region === rLower);
  }

  // Sort newest first and limit to 20
  events.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  events = events.slice(0, 20);

  // 2) POLYMARKET MARKETS
  let markets = {};
  if (regionId) {
    const polySnap = await db.ref(`polymarketMarkets/${regionId}`).once("value");
    const raw = polySnap.val() || {};
    // Flatten a bit and limit to top 10 by volume
    markets = Object.values(raw)
      .map(m => ({
        question: m.question,
        slug: m.slug,
        volume: m.volume || 0,
        outcomes: m.outcomes || []
      }))
      .sort((a, b) => (b.volume || 0) - (a.volume || 0))
      .slice(0, 10);
  }

  // 3) REGION META (if you maintain /regions/{regionId})
  let regionMeta = {};
  if (regionId) {
    const regionSnap = await db.ref(`regions/${regionId}`).once("value");
    regionMeta = regionSnap.val() || {};
  }

  return {
    regionId: regionId || null,
    events,
    markets,
    regionMeta
  };
}

// ============================================================
// MAIN CLOUD FUNCTION — Chat Completions (stable, region-only)
// ============================================================

exports.altaiChat = onRequest(
  { cors: true, secrets: ["OPENAI_API_KEY"] },
  async (req, res) => {
    try {
      const userMessage = (req.body?.message || "").trim();

      if (!userMessage) {
        return res.json({ reply: "Please type a question.", region: null });
      }

      const openai = await getOpenAIClient();

      // --------------------------------------------
      // REGION DETECTION — prefer Altai helper first
      // --------------------------------------------
      let matchedRegion = classifyRegionFallback(userMessage); // uses your existing helper

      // If classifier returns null, we could still infer from text later,
      // but for now we treat it as global.
      const snapshot = await loadAltaiRegionSnapshot(matchedRegion);

      // If no region detected and the user isn't clearly asking about geography,
      // respond normally instead of forcing an intel brief.
      const nonIntelTriggers = ["hello", "hi", "hey", "help", "who are you", "what do you do"];

      const lowerMsg = userMessage.toLowerCase();
      const isSmallTalk = nonIntelTriggers.some(t => lowerMsg.startsWith(t));

      if (!matchedRegion && isSmallTalk) {
        const completion = await openai.chat.completions.create({
          model: "gpt-5.1",
          messages: [
            {
              role: "system",
              content: `
      You are Altai AI, the assistant for Altai News Radio.
      Be friendly, concise, and helpful.
      Do NOT use intel brief formatting here.
      `
            },
            { role: "user", content: userMessage }
          ]
        });

        return res.json({
          reply: completion.choices?.[0]?.message?.content?.trim() || "Hello!",
          region: null
        });
      }

      // --------------------------------------------
      // BUILD SMALL, REGION-ONLY SYSTEM PROMPT
      // --------------------------------------------
      const systemPrompt = `
      You are Altai AI — the global intelligence assistant for Altai News Radio.

      Your mission:
      1. Combine **local Altai platform data** (events, markets, metadata) with 
      2. **global intelligence and geopolitical knowledge** (general ChatGPT reasoning)
      to produce the highest-quality geopolitical briefs on the internet.

      RULES:

      • **ALTAI-FIRST DATA PRIORITY**  
        When the Altai dataset contains events, markets, or metadata for a region:
        - Summarize them clearly.
        - Treat them as ground truth for Altai’s reporting.
        - Never invent Altai events.

      • **GLOBAL INTEL FUSION**  
        After summarizing Altai’s data, you MUST add global geopolitical context using 
        the full reasoning power of GPT-5.1:
        - Current situational picture
        - Military posture
        - Diplomatic signals
        - OSINT developments
        - Strategic forecasts
        - Polymarket-style probability interpretation
        This is allowed even when Altai has limited or incomplete data.

      • **NON-ANSWERS ARE NOT ALLOWED**  
        If Altai has no region data, DO NOT say “Altai has no data.”  
        Instead say:  
        - “Altai has no direct events logged, but based on open knowledge, here is the current picture…”

      • **FORMAT: INTELLIGENCE BRIEF**  
      Your responses must always use the following structure:

      1. **BLUF (Bottom Line Up Front)**
      2. **Altai Events Summary** (if any)
      3. **Polymarket Intelligence** (if any)
      4. **Global OSINT Picture**
      5. **Strategic Assessment / Forecast**
      6. **Additional Notes (Optional)**

      • Keep everything crisp, readable, and ChatGPT-quality.
      • Do NOT output raw JSON ever.

      You are free to use your entire world knowledge unless it contradicts Altai’s dataset.

      Current region: ${snapshot.regionId || "unknown"}

      ===== REGION EVENTS (max 20, raw for your use only) =====
      ${JSON.stringify(snapshot.events)}

      ===== REGION POLYMARKET MARKETS (max 10, raw for your use only) =====
      ${JSON.stringify(snapshot.markets)}

      ===== REGION META =====
      ${JSON.stringify(snapshot.regionMeta)}
      `;


      // --------------------------------------------
      // CALL GPT-5.1 VIA CHAT COMPLETIONS
      // --------------------------------------------
      const completion = await openai.chat.completions.create({
        model: "gpt-5.1",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage }
        ]
      });

      const reply =
        completion.choices?.[0]?.message?.content?.trim() ||
        "I'm sorry — I couldn't generate a response.";

      // --------------------------------------------
      // RETURN REPLY + REGION (frontend moves map)
// --------------------------------------------
      return res.json({
        reply,
        region: snapshot.regionId || matchedRegion || null
      });

    } catch (err) {
      console.error("ALTAI AI — CRITICAL ERROR:", err);
      return res.status(500).json({
        reply: "My systems encountered an error. Please try again.",
        region: null
      });
    }
  }
);

