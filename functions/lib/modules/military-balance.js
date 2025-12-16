"use strict";
/**
 * Military Balance Module
 *
 * Handles ingestion, storage, and retrieval of IISS Military Balance data.
 *
 * ARCHITECTURE (Hybrid):
 * 1. Firestore: militaryData/{countryCode} - Structured force data for direct lookups
 * 2. Firestore: militaryBalanceChunks/{chunkId} - Text chunks with embeddings for RAG
 *
 * USAGE:
 * - getMilitaryStats('russia') → { personnel, equipment, budget }
 * - queryMilitaryBalance('Russian tank modernization') → relevant text chunks
 * - getMilitaryContext(region, question) → combined structured + RAG for assessments
 */
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRegionalMatchupsEndpoint = exports.synthesizeForceBalanceEndpoint = exports.getForceRatioEndpoint = exports.getMilitaryStatsEndpoint = exports.queryMilitaryBalanceEndpoint = exports.setMilitaryData = exports.uploadMilitaryBalance = exports.REGIONAL_MATCHUPS = void 0;
exports.getMilitaryStats = getMilitaryStats;
exports.getMultipleMilitaryStats = getMultipleMilitaryStats;
exports.calculateForceRatio = calculateForceRatio;
exports.synthesizeForceBalance = synthesizeForceBalance;
exports.queryMilitaryBalance = queryMilitaryBalance;
exports.getMilitaryContext = getMilitaryContext;
exports.ingestMilitaryBalancePDF = ingestMilitaryBalancePDF;
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const firebase_functions_1 = require("firebase-functions");
const admin = __importStar(require("firebase-admin"));
const utils_1 = require("../utils");
// Secrets
const OPENAI_API_KEY = (0, params_1.defineSecret)('OPENAI_API_KEY');
// Initialize admin if needed
if (!admin.apps.length) {
    admin.initializeApp();
}
// Get Firestore instance - use named database "anrai"
function getFirestore() {
    const { getFirestore: getFs } = require('firebase-admin/firestore');
    return getFs(admin.app(), 'anrai');
}
// ============================================================================
// STRUCTURED DATA: Direct Lookups
// ============================================================================
/**
 * Get military stats for a specific country
 */
async function getMilitaryStats(countryCode) {
    const firestore = getFirestore();
    const doc = await firestore.collection('militaryData').doc(countryCode.toLowerCase()).get();
    if (!doc.exists) {
        firebase_functions_1.logger.warn(`No military data for country: ${countryCode}`);
        return null;
    }
    return doc.data();
}
/**
 * Get military stats for multiple countries (for comparisons)
 */
async function getMultipleMilitaryStats(countryCodes) {
    const firestore = getFirestore();
    const results = {};
    // Firestore getAll for batch read
    const refs = countryCodes.map(code => firestore.collection('militaryData').doc(code.toLowerCase()));
    const docs = await firestore.getAll(...refs);
    docs.forEach((doc, index) => {
        if (doc.exists) {
            results[countryCodes[index].toLowerCase()] = doc.data();
        }
    });
    return results;
}
/**
 * Calculate force ratio between two countries
 */
async function calculateForceRatio(country1, country2, metric = 'tanks') {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const stats = await getMultipleMilitaryStats([country1, country2]);
    const s1 = stats[country1.toLowerCase()];
    const s2 = stats[country2.toLowerCase()];
    if (!s1 || !s2) {
        return null;
    }
    let val1, val2;
    switch (metric) {
        case 'tanks':
            val1 = ((_a = s1.equipment) === null || _a === void 0 ? void 0 : _a.tanks) || 0;
            val2 = ((_b = s2.equipment) === null || _b === void 0 ? void 0 : _b.tanks) || 0;
            break;
        case 'aircraft':
            val1 = ((_c = s1.equipment) === null || _c === void 0 ? void 0 : _c.aircraft) || 0;
            val2 = ((_d = s2.equipment) === null || _d === void 0 ? void 0 : _d.aircraft) || 0;
            break;
        case 'personnel':
            val1 = ((_e = s1.personnel) === null || _e === void 0 ? void 0 : _e.active) || 0;
            val2 = ((_f = s2.personnel) === null || _f === void 0 ? void 0 : _f.active) || 0;
            break;
        case 'budget':
            val1 = ((_g = s1.budget) === null || _g === void 0 ? void 0 : _g.usd_billions) || 0;
            val2 = ((_h = s2.budget) === null || _h === void 0 ? void 0 : _h.usd_billions) || 0;
            break;
    }
    if (val2 === 0)
        return null;
    const ratio = val1 / val2;
    return {
        ratio,
        details: `${s1.country} (${val1}) vs ${s2.country} (${val2}) - ${metric}: ${ratio.toFixed(2)}:1`
    };
}
/**
 * Synthesize qualitative force balance assessment using LLM
 * Results are cached for 24 hours
 */
async function synthesizeForceBalance(region, sideA, sideB) {
    const firestore = getFirestore();
    const cacheId = `${region}_${sideA.countries.sort().join('-')}_vs_${sideB.countries.sort().join('-')}`;
    const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours
    // Check cache first
    const cacheDoc = await firestore.collection('forceBalanceCache').doc(cacheId).get();
    if (cacheDoc.exists) {
        const cached = cacheDoc.data();
        if (cached.cachedUntil > Date.now()) {
            firebase_functions_1.logger.info(`Cache hit for force balance: ${cacheId}`);
            return cached;
        }
    }
    // Fetch stats for all countries
    const allCountries = [...sideA.countries, ...sideB.countries];
    const allStats = await getMultipleMilitaryStats(allCountries);
    // Aggregate stats by side
    const aggregateSide = (countries) => {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m;
        const agg = {
            personnel: { active: 0, reserve: 0, paramilitary: 0 },
            equipment: { tanks: 0, apc_ifv: 0, artillery: 0, mlrs: 0, aircraft: 0, helicopters: 0, ships: 0, submarines: 0 },
            budget: { usd_billions: 0 },
            countries: []
        };
        for (const code of countries) {
            const stats = allStats[code.toLowerCase()];
            if (stats) {
                agg.personnel.active += ((_a = stats.personnel) === null || _a === void 0 ? void 0 : _a.active) || 0;
                agg.personnel.reserve += ((_b = stats.personnel) === null || _b === void 0 ? void 0 : _b.reserve) || 0;
                agg.personnel.paramilitary += ((_c = stats.personnel) === null || _c === void 0 ? void 0 : _c.paramilitary) || 0;
                agg.equipment.tanks += ((_d = stats.equipment) === null || _d === void 0 ? void 0 : _d.tanks) || 0;
                agg.equipment.apc_ifv += ((_e = stats.equipment) === null || _e === void 0 ? void 0 : _e.apc_ifv) || 0;
                agg.equipment.artillery += ((_f = stats.equipment) === null || _f === void 0 ? void 0 : _f.artillery) || 0;
                agg.equipment.mlrs += ((_g = stats.equipment) === null || _g === void 0 ? void 0 : _g.mlrs) || 0;
                agg.equipment.aircraft += ((_h = stats.equipment) === null || _h === void 0 ? void 0 : _h.aircraft) || 0;
                agg.equipment.helicopters += ((_j = stats.equipment) === null || _j === void 0 ? void 0 : _j.helicopters) || 0;
                agg.equipment.ships += ((_k = stats.equipment) === null || _k === void 0 ? void 0 : _k.ships) || 0;
                agg.equipment.submarines += ((_l = stats.equipment) === null || _l === void 0 ? void 0 : _l.submarines) || 0;
                agg.budget.usd_billions += ((_m = stats.budget) === null || _m === void 0 ? void 0 : _m.usd_billions) || 0;
                agg.countries.push({ name: stats.country, stats });
            }
        }
        return agg;
    };
    const statsA = aggregateSide(sideA.countries);
    const statsB = aggregateSide(sideB.countries);
    // Build LLM prompt
    const prompt = `You are a military balance analyst. Analyze the force balance between two sides.

REGION/CONTEXT: ${region}

SIDE A: ${sideA.name}
Countries: ${statsA.countries.map(c => c.name).join(', ')}
AGGREGATE STATS:
- Active Personnel: ${statsA.personnel.active.toLocaleString()}
- Reserve: ${statsA.personnel.reserve.toLocaleString()}
- Main Battle Tanks: ${statsA.equipment.tanks.toLocaleString()}
- APCs/IFVs: ${statsA.equipment.apc_ifv.toLocaleString()}
- Artillery: ${statsA.equipment.artillery.toLocaleString()}
- MLRS: ${statsA.equipment.mlrs.toLocaleString()}
- Combat Aircraft: ${statsA.equipment.aircraft.toLocaleString()}
- Helicopters: ${statsA.equipment.helicopters.toLocaleString()}
- Major Surface Combatants: ${statsA.equipment.ships.toLocaleString()}
- Submarines: ${statsA.equipment.submarines.toLocaleString()}
- Defense Budget: $${statsA.budget.usd_billions.toFixed(1)}B

SIDE B: ${sideB.name}
Countries: ${statsB.countries.map(c => c.name).join(', ')}
AGGREGATE STATS:
- Active Personnel: ${statsB.personnel.active.toLocaleString()}
- Reserve: ${statsB.personnel.reserve.toLocaleString()}
- Main Battle Tanks: ${statsB.equipment.tanks.toLocaleString()}
- APCs/IFVs: ${statsB.equipment.apc_ifv.toLocaleString()}
- Artillery: ${statsB.equipment.artillery.toLocaleString()}
- MLRS: ${statsB.equipment.mlrs.toLocaleString()}
- Combat Aircraft: ${statsB.equipment.aircraft.toLocaleString()}
- Helicopters: ${statsB.equipment.helicopters.toLocaleString()}
- Major Surface Combatants: ${statsB.equipment.ships.toLocaleString()}
- Submarines: ${statsB.equipment.submarines.toLocaleString()}
- Defense Budget: $${statsB.budget.usd_billions.toFixed(1)}B

TASK: Provide a qualitative military balance assessment. Consider:
1. Raw numbers don't tell the whole story - factor in technology levels, training, logistics, geography
2. Different domains (ground, air, naval) may favor different sides
3. Budget indicates sustainment capability and modernization potential
4. Reserve mobilization capacity matters for prolonged conflict

Return ONLY valid JSON:
{
  "qualitativeBalance": "decisive_advantage_A|advantage_A|slight_advantage_A|parity|slight_advantage_B|advantage_B|decisive_advantage_B|unclear",
  "overallAssessment": "2-3 sentence overall assessment",
  "domainAnalysis": {
    "ground": "1-2 sentences on ground forces balance",
    "air": "1-2 sentences on air power balance", 
    "naval": "1-2 sentences on naval balance",
    "missiles": "1-2 sentences on missile/fires capability",
    "logistics": "1-2 sentences on sustainment/logistics"
  },
  "keyFactors": ["factor 1", "factor 2", "factor 3", "up to 6 factors"],
  "caveats": ["caveat 1", "caveat 2", "important limitations"]
}`;
    const OpenAI = require('openai');
    const openai = new OpenAI();
    const completion = await openai.chat.completions.create({
        model: 'gpt-4o',
        response_format: { type: 'json_object' },
        messages: [
            { role: 'system', content: 'You are a military analyst. Output only strict JSON. Be specific and analytical, not generic.' },
            { role: 'user', content: prompt }
        ]
    });
    const parsed = JSON.parse(completion.choices[0].message.content);
    const result = {
        region,
        sideA,
        sideB,
        qualitativeBalance: parsed.qualitativeBalance,
        overallAssessment: parsed.overallAssessment,
        domainAnalysis: parsed.domainAnalysis,
        keyFactors: parsed.keyFactors || [],
        caveats: parsed.caveats || [],
        generatedAt: Date.now(),
        cachedUntil: Date.now() + CACHE_DURATION
    };
    // Cache the result
    await firestore.collection('forceBalanceCache').doc(cacheId).set(result);
    firebase_functions_1.logger.info(`Generated and cached force balance: ${cacheId}`);
    return result;
}
/**
 * Pre-defined regional matchups for quick synthesis
 */
exports.REGIONAL_MATCHUPS = {
    'ukraine': {
        sideA: { name: 'Russia & Allies', countries: ['russia', 'belarus'] },
        sideB: { name: 'Ukraine', countries: ['ukraine'] }
    },
    'taiwan': {
        sideA: { name: 'China', countries: ['china'] },
        sideB: { name: 'Taiwan & Likely Supporters', countries: ['taiwan', 'japan', 'usa'] }
    },
    'korea': {
        sideA: { name: 'North Korea', countries: ['northkorea'] },
        sideB: { name: 'South Korea & US', countries: ['southkorea', 'usa', 'japan'] }
    },
    'iran_israel': {
        sideA: { name: 'Iran & Proxies', countries: ['iran', 'syria', 'lebanon'] },
        sideB: { name: 'Israel', countries: ['israel'] }
    },
    'gulf': {
        sideA: { name: 'Iran', countries: ['iran'] },
        sideB: { name: 'GCC Coalition', countries: ['saudi', 'uae', 'kuwait', 'bahrain', 'oman', 'qatar'] }
    },
    'india_pakistan': {
        sideA: { name: 'India', countries: ['india'] },
        sideB: { name: 'Pakistan', countries: ['pakistan'] }
    },
    'india_china': {
        sideA: { name: 'India', countries: ['india'] },
        sideB: { name: 'China', countries: ['china'] }
    },
    'nato_russia': {
        sideA: { name: 'NATO Eastern Flank', countries: ['poland', 'romania', 'estonia', 'latvia', 'lithuania', 'germany', 'uk', 'france'] },
        sideB: { name: 'Russia & Belarus', countries: ['russia', 'belarus'] }
    },
    'greece_turkey': {
        sideA: { name: 'Greece', countries: ['greece'] },
        sideB: { name: 'Turkey', countries: ['turkey'] }
    },
    'ethiopia_regional': {
        sideA: { name: 'Ethiopia', countries: ['ethiopia'] },
        sideB: { name: 'Eritrea & Regional', countries: ['eritrea', 'sudan'] }
    }
};
// ============================================================================
// RAG: Vector Search for Qualitative Content
// ============================================================================
/**
 * Query Military Balance chunks using semantic search
 */
async function queryMilitaryBalance(query, options = {}) {
    const { limit = 5, country, region, minSimilarity = 0.7 } = options;
    const firestore = getFirestore();
    // Generate query embedding
    const queryEmbedding = await (0, utils_1.embedText)(query);
    // Build query
    let collectionQuery = firestore.collection('militaryBalanceChunks');
    if (country) {
        collectionQuery = collectionQuery.where('metadata.country', '==', country.toLowerCase());
    }
    if (region) {
        collectionQuery = collectionQuery.where('metadata.region', '==', region.toLowerCase());
    }
    // Fetch all matching chunks (for small corpus like Military Balance, this is fine)
    // For larger corpora, use Pinecone or Firestore vector search extension
    const snapshot = await collectionQuery.get();
    const results = [];
    snapshot.forEach(doc => {
        const chunk = doc.data();
        const similarity = (0, utils_1.cosineSimilarity)(queryEmbedding, chunk.embedding);
        if (similarity >= minSimilarity) {
            results.push({ chunk, similarity });
        }
    });
    // Sort by similarity and return top N
    results.sort((a, b) => b.similarity - a.similarity);
    return results.slice(0, limit);
}
/**
 * Get combined Military Balance context for assessments
 * Returns both structured data and relevant text chunks
 */
async function getMilitaryContext(region, question) {
    var _a, _b, _c, _d;
    // Map regions to relevant countries
    const regionCountryMap = {
        'ukraine': ['russia', 'ukraine', 'belarus'],
        'gaza': ['israel', 'egypt'],
        'israel': ['israel', 'iran', 'lebanon', 'syria'],
        'iran': ['iran', 'israel', 'usa', 'saudi'],
        'china': ['china', 'taiwan', 'usa', 'japan'],
        'yemen': ['yemen', 'saudi', 'uae', 'iran'],
        'syria': ['syria', 'turkey', 'russia', 'iran'],
        'korea': ['north_korea', 'south_korea', 'usa', 'japan']
    };
    const countries = regionCountryMap[region.toLowerCase()] || [];
    // Get structured data for relevant countries
    const structuredData = await getMultipleMilitaryStats(countries);
    // Query RAG for relevant chunks
    const ragResults = await queryMilitaryBalance(question, {
        limit: 3,
        region: region.toLowerCase(),
        minSimilarity: 0.65
    });
    const relevantChunks = ragResults.map(r => r.chunk.text);
    // Generate summary string for prompt injection
    let summary = '';
    if (Object.keys(structuredData).length > 0) {
        summary += '**MILITARY BALANCE DATA (IISS):**\n';
        for (const [code, stats] of Object.entries(structuredData)) {
            summary += `${stats.country}: ${((_a = stats.personnel.active) === null || _a === void 0 ? void 0 : _a.toLocaleString()) || '?'} active personnel, `;
            summary += `${((_c = (_b = stats.equipment) === null || _b === void 0 ? void 0 : _b.tanks) === null || _c === void 0 ? void 0 : _c.toLocaleString()) || '?'} tanks, `;
            summary += `$${((_d = stats.budget) === null || _d === void 0 ? void 0 : _d.usd_billions) || '?'}B defense budget\n`;
        }
    }
    if (relevantChunks.length > 0) {
        summary += '\n**RELEVANT IISS ANALYSIS:**\n';
        relevantChunks.forEach((chunk, i) => {
            summary += `[${i + 1}] ${chunk.substring(0, 400)}...\n\n`;
        });
    }
    return { structuredData, relevantChunks, summary };
}
// ============================================================================
// INGESTION: PDF Processing
// ============================================================================
/**
 * Process uploaded Military Balance PDF
 * Extracts text, chunks it, generates embeddings, stores in Firestore
 */
async function ingestMilitaryBalancePDF(pdfText, year, options = {}) {
    const { chunkSize = 1500, chunkOverlap = 200 } = options;
    const firestore = getFirestore();
    firebase_functions_1.logger.info(`Ingesting Military Balance ${year}, text length: ${pdfText.length}`);
    // Split into chunks with overlap
    const chunks = chunkText(pdfText, chunkSize, chunkOverlap);
    firebase_functions_1.logger.info(`Created ${chunks.length} chunks`);
    // Process chunks in batches to avoid rate limits
    const BATCH_SIZE = 10;
    let chunksCreated = 0;
    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
        const batch = chunks.slice(i, i + BATCH_SIZE);
        // Generate embeddings for batch
        const embedPromises = batch.map(chunk => (0, utils_1.embedText)(chunk.text));
        const embeddings = await Promise.all(embedPromises);
        // Store in Firestore
        const writeBatch = firestore.batch();
        batch.forEach((chunk, idx) => {
            const chunkId = `mb-${year}-${i + idx}`;
            const docRef = firestore.collection('militaryBalanceChunks').doc(chunkId);
            const chunkDoc = {
                id: chunkId,
                text: chunk.text,
                embedding: embeddings[idx],
                metadata: {
                    source: `IISS Military Balance ${year}`,
                    year,
                    country: chunk.detectedCountry,
                    section: chunk.detectedSection,
                    region: chunk.detectedRegion
                },
                createdAt: Date.now()
            };
            writeBatch.set(docRef, chunkDoc);
            chunksCreated++;
        });
        await writeBatch.commit();
        firebase_functions_1.logger.info(`Processed chunks ${i} to ${i + batch.length}`);
        // Rate limit pause
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    // Also try to extract structured country data
    const countriesExtracted = await extractStructuredCountryData(pdfText, year);
    return { chunksCreated, countriesExtracted };
}
/**
 * Chunk text with overlap and metadata detection
 */
function chunkText(text, chunkSize, overlap) {
    const chunks = [];
    // Country detection patterns
    const countryPatterns = {
        'russia': /\b(Russia|Russian Federation|Moscow)\b/i,
        'ukraine': /\b(Ukraine|Ukrainian|Kyiv)\b/i,
        'china': /\b(China|PRC|Chinese|Beijing|PLA)\b/i,
        'taiwan': /\b(Taiwan|ROC|Taipei)\b/i,
        'iran': /\b(Iran|Iranian|Tehran|IRGC)\b/i,
        'israel': /\b(Israel|Israeli|IDF|Tel Aviv)\b/i,
        'north_korea': /\b(North Korea|DPRK|Pyongyang|KPA)\b/i,
        'south_korea': /\b(South Korea|ROK|Seoul)\b/i,
        'usa': /\b(United States|USA|US military|Pentagon)\b/i,
        'turkey': /\b(Turkey|Turkish|Ankara)\b/i,
        'saudi': /\b(Saudi Arabia|Saudi|Riyadh)\b/i,
    };
    // Section detection patterns
    const sectionPatterns = {
        'ground_forces': /\b(ground forces|army|tanks|artillery|infantry|armoured)\b/i,
        'air_force': /\b(air force|aircraft|aviation|fighters|bombers|helicopters)\b/i,
        'navy': /\b(navy|naval|ships|submarines|fleet|maritime)\b/i,
        'strategic': /\b(strategic|nuclear|ballistic|ICBM|deterrent)\b/i,
        'defense_economics': /\b(defense budget|military spending|procurement|GDP)\b/i,
    };
    // Region detection
    const regionPatterns = {
        'europe': /\b(Europe|European|NATO|Baltic|Eastern Europe)\b/i,
        'middle_east': /\b(Middle East|Gulf|Levant|Arabian)\b/i,
        'asia_pacific': /\b(Asia|Pacific|Indo-Pacific|East Asia|Southeast Asia)\b/i,
        'eurasia': /\b(Eurasia|Central Asia|Caucasus|Post-Soviet)\b/i,
    };
    let position = 0;
    while (position < text.length) {
        const end = Math.min(position + chunkSize, text.length);
        let chunkText = text.slice(position, end);
        // Try to break at sentence boundary
        if (end < text.length) {
            const lastPeriod = chunkText.lastIndexOf('. ');
            if (lastPeriod > chunkSize * 0.7) {
                chunkText = chunkText.slice(0, lastPeriod + 1);
            }
        }
        // Detect metadata
        let detectedCountry;
        let detectedSection;
        let detectedRegion;
        for (const [country, pattern] of Object.entries(countryPatterns)) {
            if (pattern.test(chunkText)) {
                detectedCountry = country;
                break;
            }
        }
        for (const [section, pattern] of Object.entries(sectionPatterns)) {
            if (pattern.test(chunkText)) {
                detectedSection = section;
                break;
            }
        }
        for (const [region, pattern] of Object.entries(regionPatterns)) {
            if (pattern.test(chunkText)) {
                detectedRegion = region;
                break;
            }
        }
        chunks.push({
            text: chunkText.trim(),
            detectedCountry,
            detectedSection,
            detectedRegion
        });
        position += chunkText.length - overlap;
    }
    return chunks;
}
/**
 * Extract structured country data from text (basic pattern matching)
 * For best results, manually input key stats
 */
async function extractStructuredCountryData(text, year) {
    // This is a simplified extractor - for production, you'd want more sophisticated parsing
    // or manual data entry for accuracy
    const firestore = getFirestore();
    let extracted = 0;
    // Pattern for personnel figures (simplified)
    const personnelPattern = /(\w+(?:\s+\w+)?)\s*(?:armed forces|military)?\s*(?:personnel|troops|strength)[:\s]+(?:approximately\s+)?(\d[\d,]+)/gi;
    // This is intentionally basic - Military Balance tables are complex
    // Recommend manual structured data entry for accuracy
    firebase_functions_1.logger.info(`Structured extraction attempted for year ${year} - recommend manual entry for accuracy`);
    return extracted;
}
// ============================================================================
// HTTP ENDPOINTS
// ============================================================================
/**
 * Upload and process Military Balance PDF
 */
exports.uploadMilitaryBalance = (0, https_1.onRequest)({
    cors: true,
    memory: '2GiB',
    timeoutSeconds: 540,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const user = await (0, utils_1.requireAdminUser)(req);
        if (!user) {
            res.status(401).json({ ok: false, error: 'Unauthorized' });
            return;
        }
        const { text, year } = req.body;
        if (!text || !year) {
            res.status(400).json({ ok: false, error: 'Missing text or year' });
            return;
        }
        firebase_functions_1.logger.info(`Processing Military Balance ${year} upload`);
        const result = await ingestMilitaryBalancePDF(text, parseInt(year));
        res.json(Object.assign(Object.assign({ ok: true }, result), { message: `Ingested ${result.chunksCreated} chunks from Military Balance ${year}` }));
    }
    catch (error) {
        firebase_functions_1.logger.error('uploadMilitaryBalance error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Manually set structured military data for a country
 */
exports.setMilitaryData = (0, https_1.onRequest)({
    cors: true,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const user = await (0, utils_1.requireAdminUser)(req);
        if (!user) {
            res.status(401).json({ ok: false, error: 'Unauthorized' });
            return;
        }
        const data = req.body;
        if (!data.countryCode) {
            res.status(400).json({ ok: false, error: 'Missing countryCode' });
            return;
        }
        const firestore = getFirestore();
        await firestore.collection('militaryData').doc(data.countryCode.toLowerCase()).set(Object.assign(Object.assign({}, data), { updatedAt: Date.now() }));
        firebase_functions_1.logger.info(`Set military data for ${data.countryCode}`);
        res.json({ ok: true, countryCode: data.countryCode });
    }
    catch (error) {
        firebase_functions_1.logger.error('setMilitaryData error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Query Military Balance (for testing/debugging)
 */
exports.queryMilitaryBalanceEndpoint = (0, https_1.onRequest)({
    cors: true,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { query, country, region, limit } = req.query;
        if (!query) {
            res.status(400).json({ ok: false, error: 'Missing query parameter' });
            return;
        }
        const results = await queryMilitaryBalance(query, {
            country: country,
            region: region,
            limit: parseInt(limit) || 5
        });
        res.json({
            ok: true,
            results: results.map(r => ({
                text: r.chunk.text.substring(0, 300) + '...',
                similarity: r.similarity.toFixed(3),
                metadata: r.chunk.metadata
            }))
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('queryMilitaryBalance error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get military stats for a country
 */
exports.getMilitaryStatsEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { country, countries } = req.query;
        if (countries) {
            // Multiple countries
            const codes = countries.split(',');
            const stats = await getMultipleMilitaryStats(codes);
            res.json({ ok: true, stats });
        }
        else if (country) {
            // Single country
            const stats = await getMilitaryStats(country);
            if (!stats) {
                res.status(404).json({ ok: false, error: 'Country not found' });
                return;
            }
            res.json({ ok: true, stats });
        }
        else {
            res.status(400).json({ ok: false, error: 'Missing country or countries parameter' });
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('getMilitaryStats error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get force ratio comparison
 */
exports.getForceRatioEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        const { country1, country2, metric } = req.query;
        if (!country1 || !country2) {
            res.status(400).json({ ok: false, error: 'Missing country1 or country2' });
            return;
        }
        const result = await calculateForceRatio(country1, country2, metric || 'tanks');
        if (!result) {
            res.status(404).json({ ok: false, error: 'Could not calculate ratio - missing data' });
            return;
        }
        res.json(Object.assign({ ok: true }, result));
    }
    catch (error) {
        firebase_functions_1.logger.error('getForceRatio error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Synthesize qualitative force balance assessment
 * GET: ?region=ukraine (uses predefined matchup)
 * POST: { region, sideA: { name, countries }, sideB: { name, countries } }
 */
exports.synthesizeForceBalanceEndpoint = (0, https_1.onRequest)({
    cors: true,
    timeoutSeconds: 60,
    secrets: [OPENAI_API_KEY]
}, async (req, res) => {
    var _a, _b;
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    try {
        let region;
        let sideA;
        let sideB;
        if (req.method === 'GET') {
            // Use predefined matchup
            region = req.query.region;
            if (!region) {
                res.status(400).json({
                    ok: false,
                    error: 'Missing region parameter',
                    availableRegions: Object.keys(exports.REGIONAL_MATCHUPS)
                });
                return;
            }
            const matchup = exports.REGIONAL_MATCHUPS[region.toLowerCase()];
            if (!matchup) {
                res.status(400).json({
                    ok: false,
                    error: `Unknown region: ${region}`,
                    availableRegions: Object.keys(exports.REGIONAL_MATCHUPS)
                });
                return;
            }
            sideA = matchup.sideA;
            sideB = matchup.sideB;
        }
        else {
            // Custom matchup from POST body
            const body = req.body;
            region = body.region;
            sideA = body.sideA;
            sideB = body.sideB;
            if (!region || !((_a = sideA === null || sideA === void 0 ? void 0 : sideA.countries) === null || _a === void 0 ? void 0 : _a.length) || !((_b = sideB === null || sideB === void 0 ? void 0 : sideB.countries) === null || _b === void 0 ? void 0 : _b.length)) {
                res.status(400).json({
                    ok: false,
                    error: 'POST requires: region, sideA: { name, countries[] }, sideB: { name, countries[] }'
                });
                return;
            }
        }
        const result = await synthesizeForceBalance(region, sideA, sideB);
        res.json({ ok: true, synthesis: result });
    }
    catch (error) {
        firebase_functions_1.logger.error('synthesizeForceBalance error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * List available regional matchups
 */
exports.getRegionalMatchupsEndpoint = (0, https_1.onRequest)({
    cors: true
}, async (req, res) => {
    (0, utils_1.setCorsHeaders)(req, res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return;
    }
    res.json({
        ok: true,
        matchups: Object.entries(exports.REGIONAL_MATCHUPS).map(([key, val]) => ({
            region: key,
            sideA: val.sideA.name,
            sideB: val.sideB.name,
            countriesA: val.sideA.countries,
            countriesB: val.sideB.countries
        }))
    });
});
// Internal functions are already exported via their declarations above
//# sourceMappingURL=military-balance.js.map