"use strict";
/**
 * OSINT SOURCE HYGIENE BACKFILL SCRIPT
 *
 * Backfills source resolution on recent OSINT packets that currently
 * have missing or "unknown" source attribution.
 *
 * This is DATA HYGIENE ONLY - does NOT change model logic or credibility scores.
 *
 * Usage:
 *   npx ts-node src/scripts/hygiene-osint-sources.ts
 *
 * Or deploy as a one-time Cloud Function:
 *   firebase deploy --only functions:hygieneOsintSources
 *
 * @version 1.0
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
exports.hygieneOsintSources = hygieneOsintSources;
const app_1 = require("firebase-admin/app");
const database_1 = require("firebase-admin/database");
const path = __importStar(require("path"));
// ============================================================
// CONFIGURATION
// ============================================================
/** How many days back to backfill (CPA only looks at 7 days) */
const BACKFILL_DAYS = 14;
/** Regions to process */
const REGIONS_TO_PROCESS = [
    'ukraine', 'russia', 'eastern_europe', 'nato', 'europe',
    'israel', 'gaza', 'iran', 'middle_east',
    'china', 'taiwan',
    'yemen',
    'venezuela', 'latin_america'
];
/** Batch size for updates */
const BATCH_SIZE = 100;
// ============================================================
// SOURCE REGISTRY (mirrors types.ts)
// ============================================================
const SOURCE_REGISTRY = {
    // Wire Services
    'isw': 'isw',
    'institute for the study of war': 'isw',
    'instituteforthestudyofwar': 'isw',
    'reuters': 'reuters',
    'reuters news': 'reuters',
    'ap': 'ap',
    'associated press': 'ap',
    'apnews': 'ap',
    'afp': 'afp',
    'agence france-presse': 'afp',
    'agence france presse': 'afp',
    // Major News
    'bbc': 'bbc',
    'bbc news': 'bbc',
    'bbc world': 'bbc',
    'aljazeera': 'aljazeera',
    'al jazeera': 'aljazeera',
    'al-jazeera': 'aljazeera',
    'cnn': 'cnn',
    'cnn news': 'cnn',
    'nyt': 'nyt',
    'new york times': 'nyt',
    'nytimes': 'nyt',
    'wapo': 'wapo',
    'washington post': 'wapo',
    'washingtonpost': 'wapo',
    'guardian': 'guardian',
    'the guardian': 'guardian',
    'ft': 'ft',
    'financial times': 'ft',
    // Regional/Specialty
    'kyiv independent': 'kyiv_independent',
    'kyivindependent': 'kyiv_independent',
    'ukrainska pravda': 'ukrainska_pravda',
    'pravda': 'ukrainska_pravda',
    'meduza': 'meduza',
    'rferl': 'rferl',
    'radio free europe': 'rferl',
    // Government/Official
    'us state department': 'state_dept',
    'state department': 'state_dept',
    'state_dept': 'state_dept',
    'pentagon': 'pentagon',
    'dod': 'pentagon',
    'mfa ukraine': 'mfa_ukraine',
    'ukraine mfa': 'mfa_ukraine',
    // Telegram Channels (with various formats)
    'deepstatemap': 'deepstatemap',
    'deepstate': 'deepstatemap',
    'telegram deepstatemap': 'deepstatemap',
    'telegram deepstate': 'deepstatemap',
    'militaryland': 'militaryland',
    'telegram militaryland': 'militaryland',
    'liveuamap': 'liveuamap',
    'telegram liveuamap': 'liveuamap',
    'warmonitor': 'warmonitor',
    'war monitor': 'warmonitor',
    'telegram warmonitor': 'warmonitor',
    'nexta': 'nexta',
    'nexta live': 'nexta',
    'telegram nexta': 'nexta',
    'ukraineworld': 'ukraineworld',
    'ukraine world': 'ukraineworld',
    'telegram ukraineworld': 'ukraineworld',
    'operativnozsu': 'operativnozsu',
    'telegram operativnozsu': 'operativnozsu',
    'truaboronaua': 'truaboronaua',
    'telegram truaboronaua': 'truaboronaua',
    'intelslava': 'intelslava',
    'intel slava': 'intelslava',
    'telegram intelslava': 'intelslava',
    'oslogroup': 'oslogroup',
    'oslo group': 'oslogroup',
    'altainewsradio': 'altainewsradio',
    'altai_relay': 'altai_relay',
    'telegram altainewsradio': 'altainewsradio',
    'telegram altai relay': 'altai_relay',
    // Additional common sources
    'politico': 'politico',
    'axios': 'axios',
    'the hill': 'the_hill',
    'foreign policy': 'foreign_policy',
    'foreign affairs': 'foreign_affairs',
    'times of israel': 'times_of_israel',
    'haaretz': 'haaretz',
    'jerusalem post': 'jerusalem_post',
    'scmp': 'scmp',
    'south china morning post': 'scmp',
};
// ============================================================
// RESOLUTION FUNCTION
// ============================================================
function resolvePacketSource(packet) {
    // Get raw source from first available field
    const rawSource = (packet.sourceId ||
        packet.publisher ||
        packet.channelId ||
        packet.channel ||
        packet.source ||
        '').trim();
    if (!rawSource || rawSource === 'unknown') {
        // Try to infer from URL
        if (packet.url) {
            const url = packet.url.toLowerCase();
            if (url.includes('understandingwar.org') || url.includes('isw'))
                return 'isw';
            if (url.includes('reuters.com'))
                return 'reuters';
            if (url.includes('apnews.com'))
                return 'ap';
            if (url.includes('bbc.com') || url.includes('bbc.co.uk'))
                return 'bbc';
            if (url.includes('aljazeera.com'))
                return 'aljazeera';
            if (url.includes('cnn.com'))
                return 'cnn';
            if (url.includes('nytimes.com'))
                return 'nyt';
            if (url.includes('washingtonpost.com'))
                return 'wapo';
            if (url.includes('theguardian.com'))
                return 'guardian';
            if (url.includes('kyivindependent.com'))
                return 'kyiv_independent';
            if (url.includes('pravda.com.ua'))
                return 'ukrainska_pravda';
            if (url.includes('meduza.io'))
                return 'meduza';
            if (url.includes('rferl.org'))
                return 'rferl';
            if (url.includes('t.me') || url.includes('telegram'))
                return extractTelegramChannel(url);
        }
        return 'unknown';
    }
    // Normalize to lowercase for registry lookup
    const normalized = rawSource.toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    // Check registry for canonical name
    const canonical = SOURCE_REGISTRY[normalized];
    if (canonical) {
        return canonical;
    }
    // Not in registry - return cleaned version
    return rawSource.toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '') || 'unknown';
}
function extractTelegramChannel(url) {
    // Try to extract channel name from Telegram URL
    const match = url.match(/t\.me\/([a-zA-Z0-9_]+)/);
    if (match) {
        return `telegram_${match[1].toLowerCase()}`;
    }
    return 'telegram_unknown';
}
// ============================================================
// FIREBASE INIT
// ============================================================
async function initFirebase() {
    if ((0, app_1.getApps)().length === 0) {
        const serviceAccountPath = path.join(__dirname, '../../service-account-key.json');
        try {
            const serviceAccount = require(serviceAccountPath);
            (0, app_1.initializeApp)({
                credential: (0, app_1.cert)(serviceAccount),
                databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://altai-prod-default-rtdb.firebaseio.com'
            });
        }
        catch (e) {
            (0, app_1.initializeApp)();
        }
    }
    return (0, database_1.getDatabase)();
}
// ============================================================
// MAIN SCRIPT
// ============================================================
async function hygieneOsintSources() {
    console.log('=== OSINT SOURCE HYGIENE BACKFILL ===\n');
    console.log(`Backfill window: ${BACKFILL_DAYS} days`);
    console.log(`Regions: ${REGIONS_TO_PROCESS.join(', ')}\n`);
    const db = await initFirebase();
    const now = Date.now();
    const cutoff = now - BACKFILL_DAYS * 24 * 60 * 60 * 1000;
    let totalProcessed = 0;
    let totalUpdated = 0;
    let totalSkipped = 0;
    let totalUnknown = 0;
    const sourceStats = {};
    for (const region of REGIONS_TO_PROCESS) {
        console.log(`\n--- Region: ${region} ---`);
        let regionProcessed = 0;
        let regionUpdated = 0;
        // Query both paths (flat and nested)
        const paths = [
            `osint_packets/${region}`,
            `osint_packets/${region}/packets`
        ];
        for (const basePath of paths) {
            try {
                const snap = await db.ref(basePath)
                    .orderByChild('timestamp')
                    .startAt(cutoff)
                    .once('value');
                if (!snap.exists())
                    continue;
                const packets = snap.val();
                const updates = {};
                for (const [packetId, packet] of Object.entries(packets)) {
                    // Skip if it's the nested 'packets' key
                    if (packetId === 'packets')
                        continue;
                    const p = packet;
                    regionProcessed++;
                    totalProcessed++;
                    const currentSource = p.source || 'unknown';
                    const resolvedSource = resolvePacketSource(p);
                    // Track source stats
                    sourceStats[resolvedSource] = (sourceStats[resolvedSource] || 0) + 1;
                    // Skip if source is already good and matches resolution
                    if (currentSource !== 'unknown' && currentSource === resolvedSource) {
                        totalSkipped++;
                        continue;
                    }
                    // Skip if we couldn't resolve to anything better
                    if (resolvedSource === 'unknown') {
                        if (currentSource === 'unknown') {
                            totalUnknown++;
                        }
                        continue;
                    }
                    // Update needed
                    updates[`${basePath}/${packetId}/source`] = resolvedSource;
                    updates[`${basePath}/${packetId}/_sourceHygiene`] = {
                        previousSource: currentSource,
                        resolvedAt: new Date().toISOString(),
                        resolvedFrom: p.sourceId ? 'sourceId' :
                            p.publisher ? 'publisher' :
                                p.channelId ? 'channelId' :
                                    p.channel ? 'channel' :
                                        p.url ? 'url_inference' : 'unknown'
                    };
                    regionUpdated++;
                    totalUpdated++;
                    // Batch updates
                    if (Object.keys(updates).length >= BATCH_SIZE * 2) {
                        await db.ref().update(updates);
                        console.log(`  Batch updated ${Object.keys(updates).length / 2} packets`);
                        Object.keys(updates).forEach(k => delete updates[k]);
                    }
                }
                // Final batch
                if (Object.keys(updates).length > 0) {
                    await db.ref().update(updates);
                }
            }
            catch (error) {
                console.log(`  Error on ${basePath}: ${error.message}`);
            }
        }
        console.log(`  Processed: ${regionProcessed}, Updated: ${regionUpdated}`);
    }
    console.log('\n\n=== SUMMARY ===');
    console.log(`Total processed: ${totalProcessed}`);
    console.log(`Total updated: ${totalUpdated}`);
    console.log(`Total skipped (already good): ${totalSkipped}`);
    console.log(`Total still unknown: ${totalUnknown}`);
    console.log('\n=== SOURCE DISTRIBUTION ===');
    const sortedSources = Object.entries(sourceStats)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20);
    for (const [source, count] of sortedSources) {
        console.log(`  ${source}: ${count}`);
    }
    console.log('\nSource hygiene backfill complete.');
}
// Run if executed directly
if (require.main === module) {
    hygieneOsintSources()
        .then(() => process.exit(0))
        .catch(err => {
        console.error('Error:', err);
        process.exit(1);
    });
}
//# sourceMappingURL=hygiene-osint-sources.js.map