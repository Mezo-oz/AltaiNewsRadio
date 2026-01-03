#!/usr/bin/env npx ts-node
"use strict";
/**
 * OSINT SOURCE NORMALIZATION BACKFILL
 *
 * ONE-TIME DATA HYGIENE - Last 14 days only
 *
 * This script normalizes packet.source fields that currently resolve to "unknown"
 * by applying the canonical source resolver.
 *
 * CONSTRAINTS (NON-NEGOTIABLE):
 * - Only touches packets from last 14 days
 * - Only updates packets where source === "unknown"
 * - Does NOT change credibility scores
 * - Does NOT modify packet text or timestamps
 * - Does NOT touch resolved/terminal markets
 *
 * USAGE:
 *   # Dry run (see what would change)
 *   npx ts-node src/scripts/backfill-osint-sources.ts --dry-run
 *
 *   # Execute backfill
 *   npx ts-node src/scripts/backfill-osint-sources.ts
 *
 *   # Specific region only
 *   npx ts-node src/scripts/backfill-osint-sources.ts --region ukraine
 *
 *   # Custom window (7 days instead of 14)
 *   npx ts-node src/scripts/backfill-osint-sources.ts --days 7
 *
 * @version 1.0.0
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
const app_1 = require("firebase-admin/app");
const database_1 = require("firebase-admin/database");
const path = __importStar(require("path"));
// ============================================================
// CONFIGURATION
// ============================================================
/** Maximum backfill window (days) - HARD LIMIT */
const MAX_BACKFILL_DAYS = 14;
/** Default backfill window */
const DEFAULT_BACKFILL_DAYS = 14;
/** All regions to process */
const ALL_REGIONS = [
    'ukraine', 'russia', 'eastern_europe', 'nato', 'europe',
    'israel', 'gaza', 'iran', 'middle_east', 'lebanon', 'syria',
    'china', 'taiwan', 'asia', 'indo_pacific',
    'yemen', 'red_sea', 'saudi_arabia',
    'venezuela', 'latin_america', 'south_america',
    'global'
];
/** Batch size for Firebase updates */
const BATCH_SIZE = 100;
// ============================================================
// SOURCE REGISTRY (CANONICAL - DO NOT MODIFY)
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
    'operativnozsu': 'operativnozsu',
    'truaboronaua': 'truaboronaua',
    'intelslava': 'intelslava',
    'intel slava': 'intelslava',
    'oslogroup': 'oslogroup',
    'oslo group': 'oslogroup',
    'altainewsradio': 'altainewsradio',
    'altai_relay': 'altai_relay',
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
// SOURCE RESOLVER (CANONICAL - DO NOT MODIFY)
// ============================================================
function resolvePacketSource(packet) {
    // Resolution priority: sourceId > publisher > channelId > channel > source
    const rawSource = (packet.sourceId ||
        packet.publisher ||
        packet.channelId ||
        packet.channel ||
        packet.source ||
        '').trim();
    if (!rawSource || rawSource === 'unknown') {
        // Try to infer from URL as last resort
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
            if (url.includes('t.me') || url.includes('telegram')) {
                const match = url.match(/t\.me\/([a-zA-Z0-9_]+)/);
                if (match)
                    return `telegram_${match[1].toLowerCase()}`;
            }
        }
        return 'unknown';
    }
    // Normalize for registry lookup
    const normalized = rawSource.toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    // Check registry
    const canonical = SOURCE_REGISTRY[normalized];
    if (canonical)
        return canonical;
    // Not in registry - return cleaned version
    return rawSource.toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_|_$/g, '') || 'unknown';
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
            // Fall back to default credentials (Cloud Functions)
            (0, app_1.initializeApp)();
        }
    }
    return (0, database_1.getDatabase)();
}
async function runBackfill(options) {
    const { dryRun, days, region } = options;
    // Enforce hard limit
    const effectiveDays = Math.min(days, MAX_BACKFILL_DAYS);
    console.log('\n╔════════════════════════════════════════════════════════════════╗');
    console.log('║           OSINT SOURCE NORMALIZATION BACKFILL                  ║');
    console.log('╠════════════════════════════════════════════════════════════════╣');
    console.log(`║  Mode:        ${dryRun ? 'DRY RUN (no writes)' : 'LIVE (will write)'}`);
    console.log(`║  Window:      Last ${effectiveDays} days`);
    console.log(`║  Regions:     ${region || 'ALL'}`);
    console.log('╚════════════════════════════════════════════════════════════════╝\n');
    const db = await initFirebase();
    const now = Date.now();
    const cutoff = now - effectiveDays * 24 * 60 * 60 * 1000;
    const stats = {
        backfillWindowDays: effectiveDays,
        packetsScanned: 0,
        packetsUpdated: 0,
        packetsSkipped: 0,
        packetsStillUnknown: 0,
        sourceDistribution: {},
        regionStats: {}
    };
    const regionsToProcess = region ? [region] : ALL_REGIONS;
    for (const r of regionsToProcess) {
        console.log(`\n[${r}] Processing...`);
        let regionScanned = 0;
        let regionUpdated = 0;
        // Query both flat and nested paths (dual-path during migration)
        const paths = [
            `osint_packets/${r}`,
            `osint_packets/${r}/packets`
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
                let batchCount = 0;
                for (const [packetId, packet] of Object.entries(packets)) {
                    // Skip nested 'packets' key
                    if (packetId === 'packets')
                        continue;
                    const p = packet;
                    regionScanned++;
                    stats.packetsScanned++;
                    const currentSource = p.source || 'unknown';
                    // CONSTRAINT: Only process packets where source === "unknown"
                    if (currentSource !== 'unknown') {
                        stats.packetsSkipped++;
                        stats.sourceDistribution[currentSource] = (stats.sourceDistribution[currentSource] || 0) + 1;
                        continue;
                    }
                    // Resolve source
                    const resolvedSource = resolvePacketSource(p);
                    // Track distribution
                    stats.sourceDistribution[resolvedSource] = (stats.sourceDistribution[resolvedSource] || 0) + 1;
                    // If still unknown, skip
                    if (resolvedSource === 'unknown') {
                        stats.packetsStillUnknown++;
                        continue;
                    }
                    // Prepare update
                    if (!dryRun) {
                        updates[`${packetId}/source`] = resolvedSource;
                        updates[`${packetId}/_sourceHygiene`] = {
                            previousSource: currentSource,
                            resolvedAt: new Date().toISOString(),
                            resolvedFrom: p.sourceId ? 'sourceId' :
                                p.publisher ? 'publisher' :
                                    p.channelId ? 'channelId' :
                                        p.channel ? 'channel' :
                                            p.url ? 'url_inference' : 'registry'
                        };
                        batchCount++;
                    }
                    regionUpdated++;
                    stats.packetsUpdated++;
                    // Batch write
                    if (batchCount >= BATCH_SIZE) {
                        await db.ref(basePath).update(updates);
                        console.log(`  [${basePath}] Batch write: ${batchCount} packets`);
                        Object.keys(updates).forEach(k => delete updates[k]);
                        batchCount = 0;
                    }
                }
                // Final batch
                if (!dryRun && Object.keys(updates).length > 0) {
                    await db.ref(basePath).update(updates);
                    console.log(`  [${basePath}] Final batch: ${Object.keys(updates).length / 2} packets`);
                }
            }
            catch (error) {
                console.error(`  [${basePath}] Error: ${error.message}`);
            }
        }
        stats.regionStats[r] = { scanned: regionScanned, updated: regionUpdated };
        console.log(`[${r}] Scanned: ${regionScanned}, Updated: ${regionUpdated}`);
    }
    return stats;
}
// ============================================================
// MAIN
// ============================================================
async function main() {
    // Parse args
    const args = process.argv.slice(2);
    const dryRun = args.includes('--dry-run');
    let days = DEFAULT_BACKFILL_DAYS;
    const daysIdx = args.indexOf('--days');
    if (daysIdx !== -1 && args[daysIdx + 1]) {
        days = parseInt(args[daysIdx + 1], 10);
    }
    let region;
    const regionIdx = args.indexOf('--region');
    if (regionIdx !== -1 && args[regionIdx + 1]) {
        region = args[regionIdx + 1];
    }
    try {
        const stats = await runBackfill({ dryRun, days, region });
        // Print summary
        console.log('\n╔════════════════════════════════════════════════════════════════╗');
        console.log('║                    BACKFILL COMPLETE                           ║');
        console.log('╠════════════════════════════════════════════════════════════════╣');
        console.log(`║  Backfill Window:     ${stats.backfillWindowDays} days`);
        console.log(`║  Packets Scanned:     ${stats.packetsScanned}`);
        console.log(`║  Packets Updated:     ${stats.packetsUpdated}`);
        console.log(`║  Packets Skipped:     ${stats.packetsSkipped} (already had source)`);
        console.log(`║  Still Unknown:       ${stats.packetsStillUnknown}`);
        console.log('╚════════════════════════════════════════════════════════════════╝');
        // Top sources
        console.log('\n=== Source Distribution (Top 15) ===');
        const sortedSources = Object.entries(stats.sourceDistribution)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 15);
        for (const [source, count] of sortedSources) {
            const bar = '█'.repeat(Math.min(30, Math.ceil(count / stats.packetsScanned * 100)));
            console.log(`  ${source.padEnd(20)} ${count.toString().padStart(5)} ${bar}`);
        }
        // Region breakdown
        console.log('\n=== Region Breakdown ===');
        for (const [r, s] of Object.entries(stats.regionStats)) {
            if (s.scanned > 0) {
                console.log(`  ${r.padEnd(20)} Scanned: ${s.scanned.toString().padStart(5)}, Updated: ${s.updated.toString().padStart(5)}`);
            }
        }
        // Log JSON for automation
        console.log('\n=== JSON Summary ===');
        console.log(JSON.stringify({
            backfillWindowDays: stats.backfillWindowDays,
            packetsScanned: stats.packetsScanned,
            packetsUpdated: stats.packetsUpdated,
            packetsStillUnknown: stats.packetsStillUnknown
        }, null, 2));
        if (dryRun) {
            console.log('\n⚠️  DRY RUN - No changes were written. Run without --dry-run to apply.');
        }
        else {
            console.log('\n✅ Backfill complete. Run diagPrecursorTier to verify.');
        }
        process.exit(0);
    }
    catch (error) {
        console.error('\n❌ Backfill failed:', error.message);
        process.exit(1);
    }
}
main();
//# sourceMappingURL=backfill-osint-sources.js.map