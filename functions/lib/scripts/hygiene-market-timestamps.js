"use strict";
/**
 * MARKET TIMESTAMP HYGIENE SCRIPT
 *
 * Sets canonical endDate for long-horizon structural markets that are
 * currently missing resolution timestamps.
 *
 * This is DATA HYGIENE ONLY - does NOT change model logic.
 *
 * Usage:
 *   npx ts-node src/scripts/hygiene-market-timestamps.ts
 *
 * Or deploy as a one-time Cloud Function:
 *   firebase deploy --only functions:hygieneMarketTimestamps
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
exports.hygieneMarketTimestamps = hygieneMarketTimestamps;
const app_1 = require("firebase-admin/app");
const database_1 = require("firebase-admin/database");
const path = __importStar(require("path"));
// ============================================================
// CONFIGURATION
// ============================================================
/**
 * Markets that need endDate populated.
 *
 * FORMAT: { region: { marketId: endDateISO } }
 *
 * RULES:
 * - endDate must be valid ISO-8601
 * - Do NOT parse from question text
 * - Use actual market close date from Polymarket
 */
const MARKET_TIMESTAMPS = {
    ukraine: {
        'russia-x-ukraine-ceasefire-before-2027': '2027-01-01T00:00:00Z',
        'russia-ukraine-ceasefire-before-2026': '2026-01-01T00:00:00Z',
        'russia-ukraine-peace-deal-before-2027': '2027-01-01T00:00:00Z',
        'russia-ukraine-war-end-before-2027': '2027-01-01T00:00:00Z',
    },
    russia: {
        'putin-out-of-power-before-2027': '2027-01-01T00:00:00Z',
        'putin-leaves-power-before-2026': '2026-01-01T00:00:00Z',
        'regime-change-russia-before-2027': '2027-01-01T00:00:00Z',
    },
    israel: {
        'israel-hamas-ceasefire-before-2026': '2026-01-01T00:00:00Z',
        'gaza-ceasefire-before-2026': '2026-01-01T00:00:00Z',
        'israel-hezbollah-ceasefire-before-2026': '2026-01-01T00:00:00Z',
    },
    iran: {
        'iran-nuclear-deal-before-2027': '2027-01-01T00:00:00Z',
    },
    china: {
        'china-taiwan-invasion-before-2027': '2027-01-01T00:00:00Z',
        'taiwan-conflict-before-2030': '2030-01-01T00:00:00Z',
    },
};
/**
 * Market classes that require endDate for CPA eligibility.
 */
const CPA_ELIGIBLE_CLASSES = [
    'ceasefire',
    'peace_process',
    'negotiated_settlement',
    'leadership_change',
];
/**
 * Keywords to identify market class from question.
 */
const CLASS_KEYWORDS = {
    ceasefire: ['ceasefire', 'truce', 'armistice', 'peace deal', 'peace agreement'],
    peace_process: ['peace', 'negotiate', 'talks', 'agreement', 'treaty'],
    negotiated_settlement: ['settlement', 'deal', 'accord'],
    leadership_change: ['regime change', 'out of power', 'leaves power', 'resign', 'overthrow'],
};
// ============================================================
// SCRIPT
// ============================================================
async function initFirebase() {
    if ((0, app_1.getApps)().length === 0) {
        // Try to load service account
        const serviceAccountPath = path.join(__dirname, '../../service-account-key.json');
        try {
            const serviceAccount = require(serviceAccountPath);
            (0, app_1.initializeApp)({
                credential: (0, app_1.cert)(serviceAccount),
                databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://altai-prod-default-rtdb.firebaseio.com'
            });
        }
        catch (e) {
            // Fall back to default credentials (works in Cloud Functions)
            (0, app_1.initializeApp)();
        }
    }
    return (0, database_1.getDatabase)();
}
function inferMarketClass(question) {
    const q = question.toLowerCase();
    for (const [cls, keywords] of Object.entries(CLASS_KEYWORDS)) {
        for (const keyword of keywords) {
            if (q.includes(keyword)) {
                return cls;
            }
        }
    }
    return 'other';
}
async function hygieneMarketTimestamps() {
    console.log('=== MARKET TIMESTAMP HYGIENE ===\n');
    const db = await initFirebase();
    let updated = 0;
    let skipped = 0;
    let notFound = 0;
    // Process configured markets
    for (const [region, markets] of Object.entries(MARKET_TIMESTAMPS)) {
        console.log(`\nRegion: ${region}`);
        for (const [marketId, endDate] of Object.entries(markets)) {
            const marketRef = db.ref(`polymarketMarkets/${region}/${marketId}`);
            const snap = await marketRef.once('value');
            if (!snap.exists()) {
                console.log(`  ❌ ${marketId}: NOT FOUND`);
                notFound++;
                continue;
            }
            const market = snap.val();
            // Check if already has endDate
            if (market.endDate) {
                console.log(`  ⏭️  ${marketId}: already has endDate (${market.endDate})`);
                skipped++;
                continue;
            }
            // Set endDate
            await marketRef.update({
                endDate,
                _timestampHygiene: {
                    setAt: new Date().toISOString(),
                    source: 'hygiene-market-timestamps',
                    previousEndDate: market.endDate || null,
                    previousDeadline: market.deadline || null,
                }
            });
            console.log(`  ✅ ${marketId}: set endDate = ${endDate}`);
            updated++;
        }
    }
    // Scan for other markets missing endDate
    console.log('\n\n=== SCANNING FOR OTHER MISSING TIMESTAMPS ===\n');
    const allRegions = ['ukraine', 'russia', 'israel', 'gaza', 'iran', 'china', 'taiwan', 'yemen', 'venezuela'];
    for (const region of allRegions) {
        const regionRef = db.ref(`polymarketMarkets/${region}`);
        const snap = await regionRef.once('value');
        if (!snap.exists())
            continue;
        const markets = snap.val();
        for (const [marketId, market] of Object.entries(markets)) {
            const m = market;
            // Skip if already has endDate or deadline
            if (m.endDate || m.deadline)
                continue;
            // Check if market class suggests it needs CPA
            const question = m.question || m.title || '';
            const marketClass = inferMarketClass(question);
            if (CPA_ELIGIBLE_CLASSES.includes(marketClass)) {
                // Try to extract year from question
                const yearMatch = question.match(/before[- ](\d{4})/i) || question.match(/by[- ](\d{4})/i);
                if (yearMatch) {
                    const year = parseInt(yearMatch[1]);
                    const suggestedDate = `${year}-01-01T00:00:00Z`;
                    console.log(`⚠️  ${region}/${marketId}`);
                    console.log(`   Question: "${question.substring(0, 80)}..."`);
                    console.log(`   Class: ${marketClass}`);
                    console.log(`   Suggested endDate: ${suggestedDate}`);
                    console.log('');
                }
            }
        }
    }
    console.log('\n=== SUMMARY ===');
    console.log(`Updated: ${updated}`);
    console.log(`Skipped (already set): ${skipped}`);
    console.log(`Not found: ${notFound}`);
    console.log('\nTimestamp hygiene complete.');
}
// Run if executed directly
if (require.main === module) {
    hygieneMarketTimestamps()
        .then(() => process.exit(0))
        .catch(err => {
        console.error('Error:', err);
        process.exit(1);
    });
}
//# sourceMappingURL=hygiene-market-timestamps.js.map