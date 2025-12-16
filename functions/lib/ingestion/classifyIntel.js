"use strict";
/**
 * Intel Classifier Module
 *
 * Transforms raw scraped articles into structured IntelPackets
 * with automatic classification using GPT-4o-mini.
 *
 * Flow:
 * 1. Raw article comes in from scraper
 * 2. Classifier determines type, tags, entities, confidence
 * 3. IntelPacket is stored to Firestore with full metadata
 * 4. Optionally embedded to Pinecone for RAG retrieval
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.classifyArticle = classifyArticle;
exports.createIntelPacket = createIntelPacket;
exports.storeIntelPacket = storeIntelPacket;
exports.storeIntelPacketsBatch = storeIntelPacketsBatch;
exports.getRecentIntel = getRecentIntel;
exports.getIntelByEntity = getIntelByEntity;
exports.getUrgentIntel = getUrgentIntel;
exports.cleanupExpiredIntel = cleanupExpiredIntel;
exports.getIntelSummaryForRegion = getIntelSummaryForRegion;
const firebase_functions_1 = require("firebase-functions");
const sourceRegistry_1 = require("./sourceRegistry");
// ============================================================================
// CLASSIFIER
// ============================================================================
/**
 * Classify a raw article using GPT-4o-mini
 */
async function classifyArticle(raw) {
    var _a, _b, _c;
    const OpenAI = require('openai');
    const openai = new OpenAI();
    // Truncate text to save tokens
    const truncatedText = raw.text.slice(0, 2000);
    const prompt = `Classify this article for a geopolitical intelligence system.

REGION: ${raw.region}
SOURCE: ${raw.sourceId}
TITLE: ${raw.title}
DATE: ${raw.date}

TEXT:
${truncatedText}

TASK: Analyze and classify this article.

Return ONLY valid JSON:
{
  "type": "analysis|event|economic|military|political|humanitarian|security|unknown",
  "tags": ["up to 6 short descriptive tags like 'ceasefire', 'election', 'sanctions', 'airstrike'"],
  "entities": {
    "countries": ["country names mentioned"],
    "organizations": ["org names like NATO, Hamas, Wagner"],
    "persons": ["key persons mentioned"]
  },
  "confidence": 0.0-1.0,
  "summary": "1-2 sentence summary of key intel value",
  "sentiment": "positive|negative|neutral|mixed",
  "urgency": "low|medium|high|critical"
}`;
    try {
        const completion = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            response_format: { type: 'json_object' },
            messages: [
                {
                    role: 'system',
                    content: 'You are a precise intelligence classifier. Output only valid JSON. Be specific with tags and entities. Assess urgency based on time-sensitivity and impact.'
                },
                { role: 'user', content: prompt }
            ],
            temperature: 0.3,
            max_tokens: 500
        });
        const parsed = JSON.parse(completion.choices[0].message.content);
        return {
            type: parsed.type || 'unknown',
            tags: parsed.tags || [],
            entities: {
                countries: ((_a = parsed.entities) === null || _a === void 0 ? void 0 : _a.countries) || [],
                organizations: ((_b = parsed.entities) === null || _b === void 0 ? void 0 : _b.organizations) || [],
                persons: ((_c = parsed.entities) === null || _c === void 0 ? void 0 : _c.persons) || []
            },
            confidence: parsed.confidence || 0.5,
            summary: parsed.summary || '',
            sentiment: parsed.sentiment || 'neutral',
            urgency: parsed.urgency || 'low'
        };
    }
    catch (error) {
        firebase_functions_1.logger.error('Classification error:', error);
        // Return default classification on error
        return {
            type: 'unknown',
            tags: [],
            entities: { countries: [], organizations: [], persons: [] },
            confidence: 0.1,
            summary: '',
            sentiment: 'neutral',
            urgency: 'low'
        };
    }
}
/**
 * Calculate expiration time based on source tier
 */
function calculateExpiration(tier) {
    const maxAgeHours = {
        1: 168, // 1 week
        2: 72, // 3 days
        3: 336, // 2 weeks
        4: 24 // 1 day
    };
    const hours = maxAgeHours[tier] || 168;
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
    return expiresAt.toISOString();
}
/**
 * Transform raw article into classified IntelPacket
 */
async function createIntelPacket(raw) {
    // Get source info
    const source = (0, sourceRegistry_1.getSourceById)(raw.sourceId);
    const tier = (source === null || source === void 0 ? void 0 : source.tier) || 2;
    const reliability = (0, sourceRegistry_1.getTierReliability)(tier);
    // Classify the article
    const classification = await classifyArticle(raw);
    // Build the packet
    const packet = {
        id: raw.id,
        region: raw.region,
        sourceId: raw.sourceId,
        sourceName: (source === null || source === void 0 ? void 0 : source.name) || raw.sourceId,
        sourceUrl: raw.url,
        tier,
        reliability,
        title: raw.title,
        text: raw.text,
        date: raw.date,
        type: classification.type,
        tags: classification.tags,
        entities: classification.entities,
        confidence: classification.confidence,
        scrapedAt: raw.scrapedAt,
        classifiedAt: new Date().toISOString(),
        expiresAt: calculateExpiration(tier),
        summary: classification.summary,
        sentiment: classification.sentiment,
        urgency: classification.urgency
    };
    return packet;
}
// ============================================================================
// STORAGE
// ============================================================================
/**
 * Store IntelPacket to Firestore
 */
async function storeIntelPacket(packet, db) {
    // Store in region-specific subcollection
    await db
        .collection('intel')
        .doc(packet.region)
        .collection('packets')
        .doc(packet.id)
        .set(packet);
    firebase_functions_1.logger.info(`Stored intel packet: ${packet.id} (${packet.type}) for ${packet.region}`);
}
/**
 * Batch store multiple packets
 */
async function storeIntelPacketsBatch(packets, db) {
    let success = 0;
    let failed = 0;
    // Firestore batch limit is 500
    const batchSize = 400;
    for (let i = 0; i < packets.length; i += batchSize) {
        const batch = db.batch();
        const chunk = packets.slice(i, i + batchSize);
        for (const packet of chunk) {
            const ref = db
                .collection('intel')
                .doc(packet.region)
                .collection('packets')
                .doc(packet.id);
            batch.set(ref, packet);
        }
        try {
            await batch.commit();
            success += chunk.length;
        }
        catch (error) {
            firebase_functions_1.logger.error('Batch store error:', error);
            failed += chunk.length;
        }
    }
    return { success, failed };
}
// ============================================================================
// RETRIEVAL
// ============================================================================
/**
 * Get recent intel packets for a region
 */
async function getRecentIntel(region, db, options = {}) {
    const { limit = 20, type, minTier, since, tags } = options;
    let query = db
        .collection('intel')
        .doc(region)
        .collection('packets')
        .orderBy('date', 'desc');
    if (type) {
        query = query.where('type', '==', type);
    }
    if (minTier) {
        query = query.where('tier', '<=', minTier);
    }
    if (since) {
        query = query.where('date', '>=', since);
    }
    query = query.limit(limit);
    const snapshot = await query.get();
    const packets = [];
    snapshot.forEach(doc => {
        const packet = doc.data();
        // Filter by tags if specified (Firestore can't do array-contains-any with other filters easily)
        if (tags && tags.length > 0) {
            const hasTag = tags.some(t => packet.tags.includes(t));
            if (!hasTag)
                return;
        }
        packets.push(packet);
    });
    return packets;
}
/**
 * Get intel packets by entity (country/org/person)
 */
async function getIntelByEntity(region, entityType, entityName, db, limit = 20) {
    const snapshot = await db
        .collection('intel')
        .doc(region)
        .collection('packets')
        .where(`entities.${entityType}`, 'array-contains', entityName)
        .orderBy('date', 'desc')
        .limit(limit)
        .get();
    const packets = [];
    snapshot.forEach(doc => packets.push(doc.data()));
    return packets;
}
/**
 * Get high-urgency intel across all regions
 */
async function getUrgentIntel(db, regions, minUrgency = 'high') {
    const urgencyLevels = ['low', 'medium', 'high', 'critical'];
    const minIndex = urgencyLevels.indexOf(minUrgency);
    const validUrgencies = urgencyLevels.slice(minIndex);
    const allPackets = [];
    for (const region of regions) {
        const snapshot = await db
            .collection('intel')
            .doc(region)
            .collection('packets')
            .where('urgency', 'in', validUrgencies)
            .orderBy('date', 'desc')
            .limit(50)
            .get();
        snapshot.forEach(doc => allPackets.push(doc.data()));
    }
    // Sort by date and return
    return allPackets.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}
/**
 * Cleanup expired intel packets
 */
async function cleanupExpiredIntel(db, region) {
    const now = new Date().toISOString();
    const snapshot = await db
        .collection('intel')
        .doc(region)
        .collection('packets')
        .where('expiresAt', '<', now)
        .limit(500)
        .get();
    if (snapshot.empty)
        return 0;
    const batch = db.batch();
    snapshot.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    firebase_functions_1.logger.info(`Cleaned up ${snapshot.size} expired packets from ${region}`);
    return snapshot.size;
}
// ============================================================================
// AGGREGATION HELPERS
// ============================================================================
/**
 * Get intel summary for assessment generation
 */
async function getIntelSummaryForRegion(region, db, daysBack = 7) {
    const since = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();
    const snapshot = await db
        .collection('intel')
        .doc(region)
        .collection('packets')
        .where('date', '>=', since)
        .get();
    const packets = [];
    snapshot.forEach(doc => packets.push(doc.data()));
    // Aggregate stats
    const byType = {};
    const byUrgency = {};
    const tagCounts = {};
    const countryCounts = {};
    const orgCounts = {};
    for (const p of packets) {
        byType[p.type] = (byType[p.type] || 0) + 1;
        byUrgency[p.urgency || 'low'] = (byUrgency[p.urgency || 'low'] || 0) + 1;
        for (const tag of p.tags) {
            tagCounts[tag] = (tagCounts[tag] || 0) + 1;
        }
        for (const country of p.entities.countries) {
            countryCounts[country] = (countryCounts[country] || 0) + 1;
        }
        for (const org of p.entities.organizations) {
            orgCounts[org] = (orgCounts[org] || 0) + 1;
        }
    }
    // Sort and pick top
    const topTags = Object.entries(tagCounts)
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    const topCountries = Object.entries(countryCounts)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    const topOrgs = Object.entries(orgCounts)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    // Get high priority recent
    const recentHighPriority = packets
        .filter(p => p.urgency === 'high' || p.urgency === 'critical' || p.tier === 1)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 5);
    return {
        totalPackets: packets.length,
        byType: byType,
        byUrgency,
        recentHighPriority,
        topTags,
        topEntities: {
            countries: topCountries,
            organizations: topOrgs
        }
    };
}
//# sourceMappingURL=classifyIntel.js.map