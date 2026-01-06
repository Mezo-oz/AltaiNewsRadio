// functions/osint.js - OSINT ingestion and processing
// Handles marker-to-OSINT conversion and intel packet uploads

const { onRequest } = require("firebase-functions/v2/https");
const { onValueCreated } = require("firebase-functions/v2/database");
const { logger } = require("firebase-functions");
const { admin, getDb, setCorsHeaders, getOpenAI, requireAdminUser, embedText } = require('./utils');

const REGIONS = [
  "ukraine", "gaza", "israel", "china", "thailand_cambodia", "venezuela",
  "middle_east", "india_pakistan", "iran", "south_korea", "yemen", "syria",
  "turkey", "sudan", "myanmar", "mali"
];

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function toNumberSafe(val, fallback = 0) {
  const n = Number(val);
  return isNaN(n) ? fallback : n;
}

function classifyRegionByCoordinates(lat, lng) {
  // Ukraine region
  if (lat >= 44 && lat <= 53 && lng >= 22 && lng <= 41) return "ukraine";
  // Gaza/Israel region
  if (lat >= 29 && lat <= 34 && lng >= 34 && lng <= 36) {
    if (lat <= 31.6 && lng <= 34.6) return "gaza";
    return "israel";
  }
  // Iran
  if (lat >= 24 && lat <= 40 && lng >= 44 && lng <= 64) return "iran";
  // China/Taiwan
  if (lat >= 18 && lat <= 54 && lng >= 73 && lng <= 135) return "china";
  // Yemen
  if (lat >= 12 && lat <= 19 && lng >= 42 && lng <= 55) return "yemen";
  // Syria
  if (lat >= 32 && lat <= 38 && lng >= 35 && lng <= 43) return "syria";
  // Korea
  if (lat >= 33 && lat <= 43 && lng >= 124 && lng <= 132) return "south_korea";
  // India/Pakistan
  if (lat >= 23 && lat <= 37 && lng >= 60 && lng <= 80) return "india_pakistan";
  // Venezuela
  if (lat >= 0 && lat <= 13 && lng >= -74 && lng <= -59) return "venezuela";
  
  return null;
}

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

async function indexFeature(featureId, feature) {
  const db = getDb();
  const text = `${feature.properties?.title || ""}\n${feature.properties?.description || ""}`;
  if (!text.trim()) return;

  const embedding = await embedText(text);

  await db.ref(`featureEmbeddings/${featureId}`).set({
    region: (feature.properties?.region || "").toLowerCase(),
    embedding,
    timestamp: feature.properties?.createdAt || Date.now()
  });
}

async function indexOsintPacket(region, packetId, packet) {
  const db = getDb();
  const text = [
    packet.summary || "",
    packet.fullText || "",
    (packet.tags || []).join(", "),
    packet.sourceName || ""
  ].join("\n\n").trim();

  if (!text) return;

  const embedding = await embedText(text);

  await db.ref(`intelEmbeddings/${region}/${packetId}`).set({
    embedding,
    timestamp: packet.timestamp,
    refPath: `intel/raw/${region}/${packetId}`
  });
}

// ============================================================
// MARKER TO OSINT (Database Trigger)
// ============================================================
exports.markerToOsint = onValueCreated({
  ref: "/features/{featureId}",
  secrets: ["OPENAI_API_KEY"]
}, async (event) => {
  const db = getDb();
  const featureId = event.params.featureId;
  const feature = event.data.val();

  if (!feature || !feature.properties) {
    logger.warn("markerToOsint: invalid feature", { featureId });
    return;
  }

  const props = feature.properties;
  const coords = feature.geometry?.coordinates || [null, null];
  const [lng, lat] = coords;
  
  // Auto-assign region
  let region = (props.region || "").toLowerCase();
  
  if (!region && lat != null && lng != null) {
    region = classifyRegionByCoordinates(lat, lng);
    if (region) {
      await db.ref(`features/${featureId}/properties/region`).set(region);
      logger.info("markerToOsint: auto-assigned region", { featureId, region });
    }
  }
  
  if (!region) {
    const title = props.title || "";
    const description = props.description || "";
    region = classifyRegionFallback(`${title} ${description}`);
    if (region) {
      await db.ref(`features/${featureId}/properties/region`).set(region);
    }
  }

  if (!region || !REGIONS.includes(region)) {
    logger.info("markerToOsint: could not determine region", { featureId });
    return;
  }

  // Index for RAG
  try {
    await indexFeature(featureId, { ...feature, properties: { ...props, region } });
  } catch (err) {
    logger.error("markerToOsint: indexing failed", { featureId, error: String(err) });
  }

  // GPT Analysis
  const openai = getOpenAI();
  const title = props.title || "Untitled Event";
  const description = props.description || "";
  const tags = props.tags || [];

  const analysisPrompt = `You are analyzing a map marker event.

Event: ${title}
Description: ${description}
Tags: ${tags.join(", ")}
Region: ${region}
Location: ${lat ? `${lat}, ${lng}` : "unknown"}

Return ONLY valid JSON:
{
  "summary": "2-3 sentence analysis",
  "signalDirection": -1 | 0 | 1,
  "signalStrength": 1-5,
  "sourceReliability": 3-5,
  "impactLevel": "low" | "medium" | "high",
  "analystNotes": "brief assessment",
  "extractedTags": ["tags"]
}`;

  let aiAnalysis;
  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: analysisPrompt }],
      temperature: 0.3
    });
    aiAnalysis = JSON.parse(completion.choices[0].message.content);
  } catch (err) {
    logger.error("markerToOsint: GPT failed", { error: String(err) });
    aiAnalysis = {
      summary: `${title}: ${description}`,
      signalDirection: 0,
      signalStrength: 3,
      sourceReliability: 4,
      impactLevel: "medium",
      analystNotes: "Auto-converted",
      extractedTags: tags
    };
  }

  // Create OSINT packet
  const timestamp = props.createdAt || Date.now();
  const packet = {
    region,
    sourceName: "Altai Map Marker",
    sourceType: "field_report",
    sourceReliability: Math.min(1, toNumberSafe(aiAnalysis.sourceReliability, 4) / 5),
    signalDirection: [-1, 0, 1].includes(aiAnalysis.signalDirection) ? aiAnalysis.signalDirection : 0,
    signalStrength: Math.min(1, toNumberSafe(aiAnalysis.signalStrength, 3) / 5),
    impactLevel: aiAnalysis.impactLevel || "medium",
    summary: aiAnalysis.summary,
    fullText: description,
    analystNotes: aiAnalysis.analystNotes,
    locationName: title,
    latitude: lat,
    longitude: lng,
    markerFeatureId: featureId,
    tags: aiAnalysis.extractedTags || tags,
    linkedMarkets: [],
    timestamp
  };

  await db.ref(`intel/raw/${region}/${timestamp}`).set(packet);
  await indexOsintPacket(region, timestamp, packet);

  logger.info("markerToOsint: created OSINT packet", { featureId, region, timestamp });
});

// ============================================================
// UPLOAD INTEL PACKET (Manual)
// ============================================================
exports.uploadIntelPacket = onRequest({
  secrets: ["OPENAI_API_KEY"]
}, async (req, res) => {
  setCorsHeaders(req, res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  try {
    const user = await requireAdminUser(req);
    if (!user) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const db = getDb();
    const body = req.body || {};
    const region = (body.region || "").toLowerCase().trim();
    
    if (!region) {
      return res.status(400).json({ error: "Region required" });
    }

    const timestamp = Date.now();
    
    let dir = body.signalDirection;
    if (dir === "escalation") dir = 1;
    else if (dir === "deescalation") dir = -1;
    else if (dir === "neutral") dir = 0;
    else if (![-1, 0, 1].includes(dir)) dir = 0;

    const packet = {
      region,
      sourceName: body.sourceName || "",
      sourceType: body.sourceType || "",
      sourceReliability: Math.min(1, Math.max(0, toNumberSafe(body.sourceReliability, 2.5) / 5)),
      signalDirection: dir,
      signalStrength: Math.min(1, Math.max(0, toNumberSafe(body.signalStrength, 0) / 5)),
      timeRelevance: body.timeRelevance || "short_term",
      locationName: body.locationName || "",
      impactLevel: body.impactLevel || "",
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
      fullText: body.fullText || "",
      analystNotes: body.analystNotes || "",
      summary: body.summary || "",
      linkedMarkets: Array.isArray(body.linkedMarkets) ? body.linkedMarkets : [],
      tags: Array.isArray(body.tags) ? body.tags : [],
      timestamp
    };

    const refPath = `intel/raw/${region}/${timestamp}`;
    await db.ref(refPath).set(packet);
    await indexOsintPacket(region, timestamp, packet);

    return res.json({ ok: true, refPath, packet });

  } catch (err) {
    logger.error("uploadIntelPacket error:", err);
    return res.status(500).json({ error: String(err.message) });
  }
});

// Export helpers
module.exports.indexOsintPacket = indexOsintPacket;
module.exports.indexFeature = indexFeature;
module.exports.REGIONS = REGIONS;
module.exports.classifyRegionFallback = classifyRegionFallback;
