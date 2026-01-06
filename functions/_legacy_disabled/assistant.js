/**
 * assistant.js - Altai Dev Copilot
 * 
 * AI-powered admin assistant that can query Firebase data,
 * explain the system, and help debug issues.
 */

const { onRequest } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");

// Lazy load OpenAI
let _openai = null;
function getOpenAI() {
  if (!_openai) {
    const OpenAI = require("openai");
    _openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return _openai;
}

// Lazy load database
let _db = null;
function getDb() {
  if (!_db) {
    _db = admin.database();
  }
  return _db;
}

// CORS handler
function corsHandler(req, res, handler) {
  res.set("Access-Control-Allow-Origin", "*");
  res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  
  if (req.method === "OPTIONS") {
    res.status(204).send("");
    return;
  }
  
  return handler();
}

const SYSTEM_PROMPT = `
You are the internal engineering assistant for "Altai Intelligence Engine" (AIE), a geopolitical forecasting platform.

## What AIE Does
- Aggregates OSINT from sources like Reuters, AP, ISW, BBC, UK MOD, DeepState
- Compares AI predictions against Polymarket betting markets
- Uses Bayesian learning to update source reliability based on prediction outcomes
- Tracks accuracy with Brier scores (lower = better, 0 = perfect)

## Key Data Paths in Firebase
- /polymarketMarkets/{region}/{id} - Markets with prices
- /system/reliability/sources/{name} - Learned source weights
- /assessments/{region}/{marketId} - AI assessments
- /intel/raw/{region} - OSINT packets
- /scraper_logs - Daily scraper logs

## Scrapers
- dailyIntelligenceScraper runs at 2 AM UTC
- telegramScraper runs every 2 hours  
- Sources: ISW, Reuters, AP, BBC, UK MOD, CIT, Rybar
- Check /scraper_logs for last run status

## Your Role
- Be concise and technical
- Reference specific Firebase paths
- Help debug data issues
`.trim();

const SCOPES = {
  general: {
    description: "General questions about the system",
    fetcher: async () => ({})
  },
  
  reliability: {
    description: "Source reliability and learning system",
    fetcher: async () => {
      const db = getDb();
      const [sourcesSnap, historySnap] = await Promise.all([
        db.ref("/system/reliability/sources").once("value"),
        db.ref("/system/reliability/history").orderByKey().limitToLast(20).once("value")
      ]);
      return {
        sources: sourcesSnap.val() || {},
        recentHistory: historySnap.val() || {}
      };
    }
  },
  
  divergence: {
    description: "AIE vs Polymarket divergence alerts",
    fetcher: async () => {
      const db = getDb();
      const regions = ['ukraine', 'gaza', 'israel', 'iran', 'china'];
      const divergent = [];
      let totalActive = 0;
      
      for (const region of regions) {
        const marketsSnap = await db.ref(`/polymarketMarkets/${region}`).once("value");
        const markets = marketsSnap.val() || {};
        
        Object.entries(markets).forEach(([id, market]) => {
          if (market.active === false || market.resolved) return;
          totalActive++;
          
          const assessment = market.aieAssessment || market.assessment;
          if (assessment?.probability && market.outcomePrices) {
            const aiePct = assessment.probability;
            const polyPct = parseFloat(market.outcomePrices?.Yes || 0) * 100;
            const gap = Math.abs(aiePct - polyPct);
            
            if (gap > 15) {
              divergent.push({
                id, region,
                question: market.question?.substring(0, 80),
                aie: aiePct.toFixed(1) + "%",
                polymarket: polyPct.toFixed(1) + "%",
                gap: gap.toFixed(1) + "%"
              });
            }
          }
        });
      }
      
      return {
        totalActiveMarkets: totalActive,
        divergentMarkets: divergent.sort((a, b) => parseFloat(b.gap) - parseFloat(a.gap)).slice(0, 10)
      };
    }
  },
  
  health: {
    description: "System health and recent activity",
    fetcher: async () => {
      const db = getDb();
      const [sourcesSnap, scraperSnap] = await Promise.all([
        db.ref("/system/reliability/sources").once("value"),
        db.ref("/scraper_logs").orderByKey().limitToLast(5).once("value")
      ]);
      
      const sources = sourcesSnap.val() || {};
      
      return {
        scraperLogs: scraperSnap.val() || {},
        sourcesTracked: Object.keys(sources).length,
        sourceSummary: Object.entries(sources).map(([name, s]) => ({
          name,
          learned: s.learnedReliability?.toFixed(2) || "N/A",
          base: s.baseReliability?.toFixed(2) || "N/A",
          observations: s.totalPredictions || 0
        }))
      };
    }
  },
  
  market: {
    description: "Deep dive on a specific market (requires marketId and region)",
    fetcher: async (params) => {
      const marketId = params?.marketId;
      const region = params?.region || 'ukraine';
      
      if (!marketId) {
        return { error: "No marketId provided. Pass marketId in scopeParams." };
      }
      
      const db = getDb();
      const [marketSnap, assessmentSnap] = await Promise.all([
        db.ref(`/polymarketMarkets/${region}/${marketId}`).once("value"),
        db.ref(`/assessments/${region}/${marketId}`).once("value")
      ]);
      
      return {
        market: marketSnap.val(),
        assessment: assessmentSnap.val()
      };
    }
  },
  
  osint: {
    description: "OSINT packets and intel data",
    fetcher: async (params) => {
      const region = params?.region || 'ukraine';
      const db = getDb();
      
      const packetsSnap = await db.ref(`/intel/raw/${region}`)
        .orderByChild("timestamp")
        .limitToLast(15)
        .once("value");
      
      const packets = [];
      packetsSnap.forEach(snap => {
        const p = snap.val();
        packets.push({
          id: snap.key,
          source: p.sourceName || p.source,
          headline: (p.summary || p.headline)?.substring(0, 100),
          timestamp: p.timestamp
        });
      });
      
      return { region, recentPackets: packets.reverse() };
    }
  },
  
  scrapers: {
    description: "Scraper status and recent data ingestion",
    fetcher: async () => {
      const db = getDb();
      const [scraperSnap, telegramSnap] = await Promise.all([
        db.ref("/scraper_logs").orderByKey().limitToLast(5).once("value"),
        db.ref("/telegram_scraper_logs").orderByKey().limitToLast(5).once("value")
      ]);
      
      return {
        dailyScraperLogs: scraperSnap.val() || {},
        telegramScraperLogs: telegramSnap.val() || {}
      };
    }
  }
};

/**
 * Main admin assistant endpoint
 * FIXED: Added secrets config for OPENAI_API_KEY
 */
exports.adminAssistant = onRequest(
  { 
    cors: true,
    timeoutSeconds: 60,
    memory: "512MiB",
    secrets: ["OPENAI_API_KEY"]  // THIS WAS MISSING!
  },
  async (req, res) => {
    return corsHandler(req, res, async () => {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Missing authorization token" });
      }
      
      const idToken = authHeader.split("Bearer ")[1];
      
      try {
        const decodedToken = await admin.auth().verifyIdToken(idToken);
        const db = getDb();
        const adminSnap = await db.ref(`/admins/${decodedToken.uid}`).once("value");
        const isAdmin = adminSnap.exists() || 
                        decodedToken.admin === true || 
                        decodedToken.uid === "AIERn6nzpiZxqjX1p5AkthG5vrB3";
        
        if (!isAdmin) {
          return res.status(403).json({ error: "Admin access required" });
        }
      } catch (authErr) {
        console.error("Auth error:", authErr);
        return res.status(401).json({ error: "Invalid token" });
      }
      
      const { question, scope = "general", scopeParams = {} } = req.body;
      
      if (!question || typeof question !== "string") {
        return res.status(400).json({ error: "Missing 'question' in request body" });
      }
      
      if (!SCOPES[scope]) {
        return res.status(400).json({ 
          error: `Invalid scope '${scope}'`,
          validScopes: Object.keys(SCOPES)
        });
      }
      
      try {
        console.log(`[Assistant] Scope: ${scope}, Question: ${question.substring(0, 50)}...`);
        const context = await SCOPES[scope].fetcher(scopeParams);
        const contextString = JSON.stringify(context, null, 2).slice(0, 15000);
        
        const openai = getOpenAI();
        const completion = await openai.chat.completions.create({
          model: "gpt-4o",
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { 
              role: "user", 
              content: `## Current Data Context (scope: ${scope})\n\`\`\`json\n${contextString}\n\`\`\`\n\n## My Question\n${question}`
            }
          ],
          max_tokens: 2000,
          temperature: 0.3
        });
        
        const answer = completion.choices[0]?.message?.content || "No response generated.";
        
        return res.json({
          ok: true,
          answer,
          scope,
          tokensUsed: completion.usage?.total_tokens
        });
        
      } catch (err) {
        console.error("[Assistant] Error:", err);
        return res.status(500).json({ 
          error: "Assistant error", 
          details: err.message 
        });
      }
    });
  }
);

exports.getAssistantScopes = onRequest({ cors: true }, async (req, res) => {
  return corsHandler(req, res, async () => {
    const scopes = Object.entries(SCOPES).map(([key, val]) => ({
      id: key,
      description: val.description
    }));
    res.json({ ok: true, scopes });
  });
});