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

import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';
import { getDb, setCorsHeaders, requireAdminUser, embedText, cosineSimilarity } from '../utils';

// Secrets
const OPENAI_API_KEY = defineSecret('OPENAI_API_KEY');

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
// TYPES
// ============================================================================

interface MilitaryStats {
  country: string;
  countryCode: string;
  year: number;
  personnel: {
    active: number;
    reserve: number;
    paramilitary?: number;
  };
  equipment: {
    tanks?: number;
    apc_ifv?: number;  // APCs and IFVs combined
    artillery?: number;
    mlrs?: number;
    aircraft?: number;
    helicopters?: number;
    ships?: number;
    submarines?: number;
  };
  budget: {
    usd_billions: number;
    percent_gdp?: number;
  };
  notes?: string[];
  updatedAt: number;
  source: string;
}

interface MilitaryBalanceChunk {
  id: string;
  text: string;
  embedding: number[];
  metadata: {
    source: string;
    year: number;
    country?: string;
    region?: string;
    section?: string;  // e.g., "Ground Forces", "Air Force", "Strategic Assessment"
    pageRange?: string;
  };
  createdAt: number;
}

interface ForceBalanceSummary {
  region: string;
  sideA: { name: string; countries: string[] };
  sideB: { name: string; countries: string[] };
  qualitativeBalance: 'decisive_advantage_A' | 'advantage_A' | 'slight_advantage_A' | 
                      'parity' | 
                      'slight_advantage_B' | 'advantage_B' | 'decisive_advantage_B' |
                      'unclear';
  overallAssessment: string;
  domainAnalysis: {
    ground: string;
    air: string;
    naval: string;
    missiles: string;
    logistics: string;
  };
  keyFactors: string[];
  caveats: string[];
  generatedAt: number;
  cachedUntil: number;
}

// ============================================================================
// STRUCTURED DATA: Direct Lookups
// ============================================================================

/**
 * Get military stats for a specific country
 */
export async function getMilitaryStats(countryCode: string): Promise<MilitaryStats | null> {
  const firestore = getFirestore();
  const doc = await firestore.collection('militaryData').doc(countryCode.toLowerCase()).get();
  
  if (!doc.exists) {
    logger.warn(`No military data for country: ${countryCode}`);
    return null;
  }
  
  return doc.data() as MilitaryStats;
}

/**
 * Get military stats for multiple countries (for comparisons)
 */
export async function getMultipleMilitaryStats(countryCodes: string[]): Promise<Record<string, MilitaryStats>> {
  const firestore = getFirestore();
  const results: Record<string, MilitaryStats> = {};
  
  // Firestore getAll for batch read
  const refs = countryCodes.map(code => 
    firestore.collection('militaryData').doc(code.toLowerCase())
  );
  
  const docs = await firestore.getAll(...refs);
  
  docs.forEach((doc, index) => {
    if (doc.exists) {
      results[countryCodes[index].toLowerCase()] = doc.data() as MilitaryStats;
    }
  });
  
  return results;
}

/**
 * Calculate force ratio between two countries
 */
export async function calculateForceRatio(
  country1: string, 
  country2: string,
  metric: 'tanks' | 'aircraft' | 'personnel' | 'budget' = 'tanks'
): Promise<{ ratio: number; details: string } | null> {
  const stats = await getMultipleMilitaryStats([country1, country2]);
  
  const s1 = stats[country1.toLowerCase()];
  const s2 = stats[country2.toLowerCase()];
  
  if (!s1 || !s2) {
    return null;
  }
  
  let val1: number, val2: number;
  
  switch (metric) {
    case 'tanks':
      val1 = s1.equipment?.tanks || 0;
      val2 = s2.equipment?.tanks || 0;
      break;
    case 'aircraft':
      val1 = s1.equipment?.aircraft || 0;
      val2 = s2.equipment?.aircraft || 0;
      break;
    case 'personnel':
      val1 = s1.personnel?.active || 0;
      val2 = s2.personnel?.active || 0;
      break;
    case 'budget':
      val1 = s1.budget?.usd_billions || 0;
      val2 = s2.budget?.usd_billions || 0;
      break;
  }
  
  if (val2 === 0) return null;
  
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
export async function synthesizeForceBalance(
  region: string,
  sideA: { name: string; countries: string[] },
  sideB: { name: string; countries: string[] }
): Promise<ForceBalanceSummary> {
  const firestore = getFirestore();
  const cacheId = `${region}_${sideA.countries.sort().join('-')}_vs_${sideB.countries.sort().join('-')}`;
  const CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours
  
  // Check cache first
  const cacheDoc = await firestore.collection('forceBalanceCache').doc(cacheId).get();
  if (cacheDoc.exists) {
    const cached = cacheDoc.data() as ForceBalanceSummary;
    if (cached.cachedUntil > Date.now()) {
      logger.info(`Cache hit for force balance: ${cacheId}`);
      return cached;
    }
  }
  
  // Fetch stats for all countries
  const allCountries = [...sideA.countries, ...sideB.countries];
  const allStats = await getMultipleMilitaryStats(allCountries);
  
  // Aggregate stats by side
  const aggregateSide = (countries: string[]) => {
    const agg = {
      personnel: { active: 0, reserve: 0, paramilitary: 0 },
      equipment: { tanks: 0, apc_ifv: 0, artillery: 0, mlrs: 0, aircraft: 0, helicopters: 0, ships: 0, submarines: 0 },
      budget: { usd_billions: 0 },
      countries: [] as Array<{ name: string; stats: MilitaryStats }>
    };
    
    for (const code of countries) {
      const stats = allStats[code.toLowerCase()];
      if (stats) {
        agg.personnel.active += stats.personnel?.active || 0;
        agg.personnel.reserve += stats.personnel?.reserve || 0;
        agg.personnel.paramilitary += stats.personnel?.paramilitary || 0;
        agg.equipment.tanks += stats.equipment?.tanks || 0;
        agg.equipment.apc_ifv += stats.equipment?.apc_ifv || 0;
        agg.equipment.artillery += stats.equipment?.artillery || 0;
        agg.equipment.mlrs += stats.equipment?.mlrs || 0;
        agg.equipment.aircraft += stats.equipment?.aircraft || 0;
        agg.equipment.helicopters += stats.equipment?.helicopters || 0;
        agg.equipment.ships += stats.equipment?.ships || 0;
        agg.equipment.submarines += stats.equipment?.submarines || 0;
        agg.budget.usd_billions += stats.budget?.usd_billions || 0;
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
  
  const result: ForceBalanceSummary = {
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
  logger.info(`Generated and cached force balance: ${cacheId}`);
  
  return result;
}

/**
 * Pre-defined regional matchups for quick synthesis
 */
export const REGIONAL_MATCHUPS: Record<string, { sideA: { name: string; countries: string[] }; sideB: { name: string; countries: string[] } }> = {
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
export async function queryMilitaryBalance(
  query: string,
  options: {
    limit?: number;
    country?: string;
    region?: string;
    minSimilarity?: number;
  } = {}
): Promise<Array<{ chunk: MilitaryBalanceChunk; similarity: number }>> {
  const { limit = 5, country, region, minSimilarity = 0.7 } = options;
  
  const firestore = getFirestore();
  
  // Generate query embedding
  const queryEmbedding = await embedText(query);
  
  // Build query
  let collectionQuery: FirebaseFirestore.Query = firestore.collection('militaryBalanceChunks');
  
  if (country) {
    collectionQuery = collectionQuery.where('metadata.country', '==', country.toLowerCase());
  }
  if (region) {
    collectionQuery = collectionQuery.where('metadata.region', '==', region.toLowerCase());
  }
  
  // Fetch all matching chunks (for small corpus like Military Balance, this is fine)
  // For larger corpora, use Pinecone or Firestore vector search extension
  const snapshot = await collectionQuery.get();
  
  const results: Array<{ chunk: MilitaryBalanceChunk; similarity: number }> = [];
  
  snapshot.forEach(doc => {
    const chunk = doc.data() as MilitaryBalanceChunk;
    const similarity = cosineSimilarity(queryEmbedding, chunk.embedding);
    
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
export async function getMilitaryContext(
  region: string,
  question: string
): Promise<{
  structuredData: Record<string, MilitaryStats>;
  relevantChunks: string[];
  summary: string;
}> {
  // Map regions to relevant countries
  const regionCountryMap: Record<string, string[]> = {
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
      summary += `${stats.country}: ${stats.personnel.active?.toLocaleString() || '?'} active personnel, `;
      summary += `${stats.equipment?.tanks?.toLocaleString() || '?'} tanks, `;
      summary += `$${stats.budget?.usd_billions || '?'}B defense budget\n`;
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
export async function ingestMilitaryBalancePDF(
  pdfText: string,
  year: number,
  options: {
    chunkSize?: number;
    chunkOverlap?: number;
  } = {}
): Promise<{ chunksCreated: number; countriesExtracted: number }> {
  const { chunkSize = 1500, chunkOverlap = 200 } = options;
  const firestore = getFirestore();
  
  logger.info(`Ingesting Military Balance ${year}, text length: ${pdfText.length}`);
  
  // Split into chunks with overlap
  const chunks = chunkText(pdfText, chunkSize, chunkOverlap);
  logger.info(`Created ${chunks.length} chunks`);
  
  // Process chunks in batches to avoid rate limits
  const BATCH_SIZE = 10;
  let chunksCreated = 0;
  
  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    
    // Generate embeddings for batch
    const embedPromises = batch.map(chunk => embedText(chunk.text));
    const embeddings = await Promise.all(embedPromises);
    
    // Store in Firestore
    const writeBatch = firestore.batch();
    
    batch.forEach((chunk, idx) => {
      const chunkId = `mb-${year}-${i + idx}`;
      const docRef = firestore.collection('militaryBalanceChunks').doc(chunkId);
      
      const chunkDoc: MilitaryBalanceChunk = {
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
    logger.info(`Processed chunks ${i} to ${i + batch.length}`);
    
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
function chunkText(
  text: string,
  chunkSize: number,
  overlap: number
): Array<{ text: string; detectedCountry?: string; detectedSection?: string; detectedRegion?: string }> {
  const chunks: Array<{ text: string; detectedCountry?: string; detectedSection?: string; detectedRegion?: string }> = [];
  
  // Country detection patterns
  const countryPatterns: Record<string, RegExp> = {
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
  const sectionPatterns: Record<string, RegExp> = {
    'ground_forces': /\b(ground forces|army|tanks|artillery|infantry|armoured)\b/i,
    'air_force': /\b(air force|aircraft|aviation|fighters|bombers|helicopters)\b/i,
    'navy': /\b(navy|naval|ships|submarines|fleet|maritime)\b/i,
    'strategic': /\b(strategic|nuclear|ballistic|ICBM|deterrent)\b/i,
    'defense_economics': /\b(defense budget|military spending|procurement|GDP)\b/i,
  };
  
  // Region detection
  const regionPatterns: Record<string, RegExp> = {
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
    let detectedCountry: string | undefined;
    let detectedSection: string | undefined;
    let detectedRegion: string | undefined;
    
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
async function extractStructuredCountryData(text: string, year: number): Promise<number> {
  // This is a simplified extractor - for production, you'd want more sophisticated parsing
  // or manual data entry for accuracy
  
  const firestore = getFirestore();
  let extracted = 0;
  
  // Pattern for personnel figures (simplified)
  const personnelPattern = /(\w+(?:\s+\w+)?)\s*(?:armed forces|military)?\s*(?:personnel|troops|strength)[:\s]+(?:approximately\s+)?(\d[\d,]+)/gi;
  
  // This is intentionally basic - Military Balance tables are complex
  // Recommend manual structured data entry for accuracy
  
  logger.info(`Structured extraction attempted for year ${year} - recommend manual entry for accuracy`);
  
  return extracted;
}

// ============================================================================
// HTTP ENDPOINTS
// ============================================================================

/**
 * Upload and process Military Balance PDF
 */
export const uploadMilitaryBalance = onRequest({
  cors: true,
  memory: '2GiB',
  timeoutSeconds: 540,
  secrets: [OPENAI_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    
    const { text, year } = req.body;
    
    if (!text || !year) {
      res.status(400).json({ ok: false, error: 'Missing text or year' });
      return;
    }
    
    logger.info(`Processing Military Balance ${year} upload`);
    
    const result = await ingestMilitaryBalancePDF(text, parseInt(year));
    
    res.json({
      ok: true,
      ...result,
      message: `Ingested ${result.chunksCreated} chunks from Military Balance ${year}`
    });
    
  } catch (error: any) {
    logger.error('uploadMilitaryBalance error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Manually set structured military data for a country
 */
export const setMilitaryData = onRequest({
  cors: true,
  secrets: [OPENAI_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const user = await requireAdminUser(req);
    if (!user) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    
    const data: MilitaryStats = req.body;
    
    if (!data.countryCode) {
      res.status(400).json({ ok: false, error: 'Missing countryCode' });
      return;
    }
    
    const firestore = getFirestore();
    
    await firestore.collection('militaryData').doc(data.countryCode.toLowerCase()).set({
      ...data,
      updatedAt: Date.now()
    });
    
    logger.info(`Set military data for ${data.countryCode}`);
    
    res.json({ ok: true, countryCode: data.countryCode });
    
  } catch (error: any) {
    logger.error('setMilitaryData error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Query Military Balance (for testing/debugging)
 */
export const queryMilitaryBalanceEndpoint = onRequest({
  cors: true,
  secrets: [OPENAI_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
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
    
    const results = await queryMilitaryBalance(query as string, {
      country: country as string,
      region: region as string,
      limit: parseInt(limit as string) || 5
    });
    
    res.json({
      ok: true,
      results: results.map(r => ({
        text: r.chunk.text.substring(0, 300) + '...',
        similarity: r.similarity.toFixed(3),
        metadata: r.chunk.metadata
      }))
    });
    
  } catch (error: any) {
    logger.error('queryMilitaryBalance error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Get military stats for a country
 */
export const getMilitaryStatsEndpoint = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    const { country, countries } = req.query;
    
    if (countries) {
      // Multiple countries
      const codes = (countries as string).split(',');
      const stats = await getMultipleMilitaryStats(codes);
      res.json({ ok: true, stats });
    } else if (country) {
      // Single country
      const stats = await getMilitaryStats(country as string);
      if (!stats) {
        res.status(404).json({ ok: false, error: 'Country not found' });
        return;
      }
      res.json({ ok: true, stats });
    } else {
      res.status(400).json({ ok: false, error: 'Missing country or countries parameter' });
    }
    
  } catch (error: any) {
    logger.error('getMilitaryStats error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Get force ratio comparison
 */
export const getForceRatioEndpoint = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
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
    
    const result = await calculateForceRatio(
      country1 as string,
      country2 as string,
      (metric as 'tanks' | 'aircraft' | 'personnel' | 'budget') || 'tanks'
    );
    
    if (!result) {
      res.status(404).json({ ok: false, error: 'Could not calculate ratio - missing data' });
      return;
    }
    
    res.json({ ok: true, ...result });
    
  } catch (error: any) {
    logger.error('getForceRatio error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * Synthesize qualitative force balance assessment
 * GET: ?region=ukraine (uses predefined matchup)
 * POST: { region, sideA: { name, countries }, sideB: { name, countries } }
 */
export const synthesizeForceBalanceEndpoint = onRequest({
  cors: true,
  timeoutSeconds: 60,
  secrets: [OPENAI_API_KEY]
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  try {
    let region: string;
    let sideA: { name: string; countries: string[] };
    let sideB: { name: string; countries: string[] };
    
    if (req.method === 'GET') {
      // Use predefined matchup
      region = req.query.region as string;
      
      if (!region) {
        res.status(400).json({ 
          ok: false, 
          error: 'Missing region parameter',
          availableRegions: Object.keys(REGIONAL_MATCHUPS)
        });
        return;
      }
      
      const matchup = REGIONAL_MATCHUPS[region.toLowerCase()];
      if (!matchup) {
        res.status(400).json({ 
          ok: false, 
          error: `Unknown region: ${region}`,
          availableRegions: Object.keys(REGIONAL_MATCHUPS)
        });
        return;
      }
      
      sideA = matchup.sideA;
      sideB = matchup.sideB;
    } else {
      // Custom matchup from POST body
      const body = req.body;
      region = body.region;
      sideA = body.sideA;
      sideB = body.sideB;
      
      if (!region || !sideA?.countries?.length || !sideB?.countries?.length) {
        res.status(400).json({ 
          ok: false, 
          error: 'POST requires: region, sideA: { name, countries[] }, sideB: { name, countries[] }'
        });
        return;
      }
    }
    
    const result = await synthesizeForceBalance(region, sideA, sideB);
    
    res.json({ ok: true, synthesis: result });
    
  } catch (error: any) {
    logger.error('synthesizeForceBalance error:', error);
    res.status(500).json({ ok: false, error: error.message });
  }
});

/**
 * List available regional matchups
 */
export const getRegionalMatchupsEndpoint = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }
  
  res.json({ 
    ok: true, 
    matchups: Object.entries(REGIONAL_MATCHUPS).map(([key, val]) => ({
      region: key,
      sideA: val.sideA.name,
      sideB: val.sideB.name,
      countriesA: val.sideA.countries,
      countriesB: val.sideB.countries
    }))
  });
});

// Internal functions are already exported via their declarations above