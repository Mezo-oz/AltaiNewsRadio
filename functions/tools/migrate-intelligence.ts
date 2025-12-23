#!/usr/bin/env npx ts-node
/**
 * Canonical Intelligence Migration Script
 * 
 * Migrates legacy OSINT packets to a canonical, readable storage format.
 * 
 * IMPORTANT:
 * - This script ONLY creates a canonical projection
 * - It does NOT delete or modify legacy data
 * - Safe to run multiple times (idempotent writes)
 * 
 * Target format:
 *   intelligence/{region}/{YYYY-MM-DD}/{packetId}
 * 
 * Usage:
 *   npx ts-node migrate-intelligence.ts --dry-run          # Preview only
 *   npx ts-node migrate-intelligence.ts                    # Execute migration
 *   npx ts-node migrate-intelligence.ts --source telegram  # Migrate specific source
 *   npx ts-node migrate-intelligence.ts --after 2024-01-01 # Migrate after date
 */

import * as admin from 'firebase-admin';
import fetch from 'node-fetch';

// ============================================================
// Configuration
// ============================================================

interface MigrationConfig {
  /** If true, log what would happen but don't write */
  dryRun: boolean;
  /** Only migrate packets from this source type */
  sourceFilter: string | null;
  /** Only migrate packets after this date (YYYY-MM-DD) */
  afterDate: string | null;
  /** Only migrate packets before this date (YYYY-MM-DD) */
  beforeDate: string | null;
  /** Batch size for writes */
  batchSize: number;
  /** Maximum packets to migrate (safety limit for first runs) */
  maxPackets: number | null;
  /** Legacy paths to read from */
  legacyPaths: string[];
}

const DEFAULT_CONFIG: MigrationConfig = {
  dryRun: false,
  sourceFilter: null,
  afterDate: null,
  beforeDate: null,
  batchSize: 250, // Conservative for RTDB
  maxPackets: null,
  legacyPaths: [
    'osint_packets',
    'telegram',
    'rss',
    'isw',
    'manual_reports',
  ],
};

// ============================================================
// Types
// ============================================================

/** Canonical output format */
interface CanonicalIntelPacket {
  id: string;
  region: 'ukraine' | 'russia';
  date: string;              // YYYY-MM-DD
  timestamp: string;         // ISO 8601
  source: {
    type: 'telegram' | 'isw' | 'rss' | 'manual';
    id: string;
    name: string;
  };
  content: {
    title: string;
    text: string;
    url?: string;
  };
  metadata?: {
    reliabilityTier?: number;
    usefulness?: number;
    tags?: string[];
  };
  _migration: {
    legacyPath: string;
    legacyKey: string;
    migratedAt: string;
    scriptVersion: string;
  };
}

/** Generic legacy packet (various shapes exist) */
interface LegacyPacket {
  // Common fields (may or may not exist)
  id?: string;
  packetId?: string;
  _key?: string;
  
  // Region (various naming conventions)
  region?: string;
  regionCode?: string;
  target?: string;
  
  // Timestamps (various formats)
  timestamp?: number | string;
  ts?: number;
  createdAt?: number | string;
  date?: string;
  publishedAt?: number | string;
  
  // Source info
  source?: string | { type?: string; id?: string; name?: string };
  sourceType?: string;
  sourceName?: string;
  sourceId?: string;
  channel?: string;
  channelName?: string;
  
  // Content
  title?: string;
  text?: string;
  content?: string;
  body?: string;
  message?: string;
  url?: string;
  link?: string;
  
  // Metadata
  reliability?: number;
  reliabilityTier?: number;
  usefulness?: number;
  usefulnessScore?: number;
  tags?: string[];
  categories?: string[];
  
  // Allow other fields
  [key: string]: unknown;
}

// ============================================================
// Region Normalization
// ============================================================

/**
 * Known region aliases mapped to canonical names
 * Some packets are tagged "russia-ukraine" and should be written to BOTH
 */
const REGION_ALIASES: Record<string, ('ukraine' | 'russia')[]> = {
  // Ukraine aliases
  'ukraine': ['ukraine'],
  'ua': ['ukraine'],
  'ukr': ['ukraine'],
  'UKR': ['ukraine'],
  'Ukraine': ['ukraine'],
  'UKRAINE': ['ukraine'],
  'ukrainian': ['ukraine'],
  
  // Russia aliases
  'russia': ['russia'],
  'ru': ['russia'],
  'rus': ['russia'],
  'RUS': ['russia'],
  'Russia': ['russia'],
  'RUSSIA': ['russia'],
  'russian': ['russia'],
  'rf': ['russia'],
  
  // Combined / conflict-related (write to both)
  'russia-ukraine': ['ukraine', 'russia'],
  'ukraine-russia': ['ukraine', 'russia'],
  'conflict': ['ukraine', 'russia'],
  'war': ['ukraine', 'russia'],
  'eastern-front': ['ukraine'],
  'southern-front': ['ukraine'],
};

/**
 * Normalize region string to canonical region(s)
 * Returns array because some packets apply to multiple regions
 * Returns EMPTY array for unknown regions (packet will be skipped)
 */
function normalizeRegion(raw: string | undefined | null): ('ukraine' | 'russia')[] {
  if (!raw) {
    // No region specified - skip packet to preserve integrity
    return [];
  }
  
  const normalized = raw.toLowerCase().trim();
  
  if (normalized in REGION_ALIASES) {
    return REGION_ALIASES[normalized];
  }
  
  // Fuzzy matching for unexpected values
  if (normalized.includes('ukr')) return ['ukraine'];
  if (normalized.includes('rus')) return ['russia'];
  
  // Unknown region - skip packet rather than guess
  console.warn(`[WARN] Unknown region "${raw}", skipping packet`);
  return [];
}

// ============================================================
// Timestamp Normalization
// ============================================================

/**
 * Convert various timestamp formats to ISO 8601 string
 */
function normalizeTimestamp(raw: number | string | undefined | null): string {
  if (!raw) {
    // No timestamp - use current time with warning
    console.warn('[WARN] Packet missing timestamp, using current time');
    return new Date().toISOString();
  }
  
  // Unix milliseconds (number)
  if (typeof raw === 'number') {
    // Detect seconds vs milliseconds
    // If < 10^12, it's probably seconds
    const ms = raw < 1e12 ? raw * 1000 : raw;
    return new Date(ms).toISOString();
  }
  
  // String formats
  if (typeof raw === 'string') {
    // Already ISO 8601
    if (raw.includes('T') && raw.includes('Z')) {
      return raw;
    }
    
    // Try parsing
    const parsed = Date.parse(raw);
    if (!isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
    
    // Unix timestamp as string
    const asNumber = parseInt(raw, 10);
    if (!isNaN(asNumber)) {
      const ms = asNumber < 1e12 ? asNumber * 1000 : asNumber;
      return new Date(ms).toISOString();
    }
  }
  
  console.warn(`[WARN] Unparseable timestamp "${raw}", using current time`);
  return new Date().toISOString();
}

/**
 * Extract YYYY-MM-DD from ISO timestamp (UTC)
 */
function extractDateFolder(isoTimestamp: string): string {
  return isoTimestamp.slice(0, 10); // "2024-01-15T12:00:00.000Z" → "2024-01-15"
}

// ============================================================
// Source Type Normalization
// ============================================================

type SourceType = 'telegram' | 'isw' | 'rss' | 'manual';

/**
 * Normalize source type to canonical values
 * Priority:
 * 1. Explicit source.type
 * 2. Explicit sourceType field
 * 3. Infer from channel name (telegram channels)
 * 4. LAST RESORT: Infer from legacy path
 */
function normalizeSourceType(legacy: LegacyPacket, legacyPath: string): SourceType {
  // 1. Check explicit source.type
  if (typeof legacy.source === 'object' && legacy.source?.type) {
    const explicit = legacy.source.type.toLowerCase().trim();
    if (explicit === 'telegram' || explicit === 'tg') return 'telegram';
    if (explicit === 'isw') return 'isw';
    if (explicit === 'rss' || explicit === 'feed') return 'rss';
    if (explicit === 'manual' || explicit === 'analyst') return 'manual';
  }
  
  // 2. Check explicit sourceType field
  if (legacy.sourceType) {
    const explicit = legacy.sourceType.toLowerCase().trim();
    if (explicit === 'telegram' || explicit === 'tg') return 'telegram';
    if (explicit === 'isw') return 'isw';
    if (explicit === 'rss' || explicit === 'feed') return 'rss';
    if (explicit === 'manual' || explicit === 'analyst') return 'manual';
  }
  
  // 3. Check if source string is a type
  if (typeof legacy.source === 'string') {
    const explicit = legacy.source.toLowerCase().trim();
    if (explicit === 'telegram' || explicit === 'tg') return 'telegram';
    if (explicit === 'isw') return 'isw';
    if (explicit === 'rss' || explicit === 'feed') return 'rss';
    if (explicit === 'manual' || explicit === 'analyst') return 'manual';
  }
  
  // 4. Infer from channel field (likely telegram)
  if (legacy.channel || legacy.channelName) {
    return 'telegram';
  }
  
  // 5. LAST RESORT: Infer from legacy path (with warning)
  // This is less reliable as paths may be indexes, not true sources
  if (legacyPath.includes('telegram')) {
    console.warn(`[WARN] Inferring source=telegram from path "${legacyPath}" (no explicit type)`);
    return 'telegram';
  }
  if (legacyPath.includes('isw')) {
    console.warn(`[WARN] Inferring source=isw from path "${legacyPath}" (no explicit type)`);
    return 'isw';
  }
  if (legacyPath.includes('rss')) {
    console.warn(`[WARN] Inferring source=rss from path "${legacyPath}" (no explicit type)`);
    return 'rss';
  }
  
  // Default to manual (safest assumption for unknown sources)
  return 'manual';
}

// ============================================================
// Packet Transformation
// ============================================================

/**
 * Generate stable packet ID
 * Prefers existing ID, falls back to content hash
 */
function generatePacketId(legacy: LegacyPacket, legacyKey: string): string {
  // Prefer existing stable IDs
  if (legacy.id && typeof legacy.id === 'string') return legacy.id;
  if (legacy.packetId && typeof legacy.packetId === 'string') return legacy.packetId;
  if (legacy._key && typeof legacy._key === 'string') return legacy._key;
  
  // Use the Firebase key if it looks stable (not a push ID starting with -)
  if (legacyKey && !legacyKey.startsWith('-')) return legacyKey;
  
  // Generate hash from content for deduplication
  const content = [
    legacy.title || '',
    legacy.text || legacy.content || legacy.body || legacy.message || '',
    legacy.url || legacy.link || '',
    String(legacy.timestamp || legacy.ts || legacy.createdAt || ''),
  ].join('|');
  
  return hashString(content);
}

/**
 * Simple string hash for ID generation
 */
function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  // Convert to base36 for shorter IDs, prefix with 'h' to ensure valid key
  return 'h' + Math.abs(hash).toString(36);
}

/**
 * Extract source information from legacy packet
 */
function extractSource(legacy: LegacyPacket, legacyPath: string): CanonicalIntelPacket['source'] {
  const sourceType = normalizeSourceType(legacy, legacyPath);
  
  let sourceId = '';
  let sourceName = '';
  
  if (typeof legacy.source === 'object' && legacy.source) {
    sourceId = legacy.source.id || '';
    sourceName = legacy.source.name || '';
  }
  
  // Fallback extractions
  sourceId = sourceId || legacy.sourceId || legacy.channel || '';
  sourceName = sourceName || legacy.sourceName || legacy.channelName || sourceId || 'Unknown';
  
  return {
    type: sourceType,
    id: sourceId || sourceType,
    name: sourceName || sourceType.toUpperCase(),
  };
}

/**
 * Extract content from legacy packet
 */
function extractContent(
  legacy: LegacyPacket
): CanonicalIntelPacket['content'] {
  const text =
    legacy.text ||
    legacy.content ||
    legacy.body ||
    legacy.message ||
    // ISW longform reports
    (typeof (legacy as any).fullReport === 'string'
      ? (legacy as any).fullReport
      : '') ||
    // Some ISW mirrors
    (typeof (legacy as any).report === 'string'
      ? (legacy as any).report
      : '') ||
    (typeof (legacy as any).analysis === 'string'
      ? (legacy as any).analysis
      : '');

  return {
    title: legacy.title || legacy.sourceName || '',
    text,
    ...(legacy.url || legacy.link ? { url: legacy.url || legacy.link } : {}),
  };
}

/**
 * Extract metadata from legacy packet
 */
function extractMetadata(legacy: LegacyPacket): CanonicalIntelPacket['metadata'] | undefined {
  const reliability = legacy.reliability ?? legacy.reliabilityTier;
  const usefulness = legacy.usefulness ?? legacy.usefulnessScore;
  const tags = legacy.tags || legacy.categories;
  
  // Only include if there's actual metadata
  if (reliability === undefined && usefulness === undefined && !tags?.length) {
    return undefined;
  }
  
  return {
    ...(reliability !== undefined ? { reliabilityTier: reliability } : {}),
    ...(usefulness !== undefined ? { usefulness } : {}),
    ...(tags?.length ? { tags } : {}),
  };
}

/**
 * Transform a legacy packet to canonical format
 * Returns array because one legacy packet may produce multiple canonical packets (multi-region)
 * Returns NULL if packet cannot be transformed (e.g., unknown region)
 */
function transformPacket(
  legacy: LegacyPacket,
  legacyPath: string,
  legacyKey: string
): CanonicalIntelPacket[] | null {
  // Get region(s) first - if none, skip this packet
  const regions = normalizeRegion(
    legacy.region || legacy.regionCode || legacy.target
  );
  
  if (regions.length === 0) {
    // No valid region - skip packet to preserve data integrity
    return null;
  }
  
  // Normalize timestamp (needed for date folder)
  const timestamp = normalizeTimestamp(
    legacy.timestamp || legacy.ts || legacy.createdAt || legacy.publishedAt
  );
  const date = extractDateFolder(timestamp);
  
  // Generate stable ID
  const id = generatePacketId(legacy, legacyKey);
  
  // Extract other fields
  const source = extractSource(legacy, legacyPath);
  const content = extractContent(legacy);
  const metadata = extractMetadata(legacy);
  
  // Create one canonical packet per region
  return regions.map(region => ({
    id,
    region,
    date,
    timestamp,
    source,
    content,
    ...(metadata ? { metadata } : {}),
    _migration: {
      legacyPath,
      legacyKey,
      migratedAt: new Date().toISOString(),
      scriptVersion: '1.0.0',
    },
  }));
}

// ============================================================
// Migration Statistics
// ============================================================

interface MigrationStats {
  packetsRead: number;
  packetsTransformed: number;
  packetsWritten: number;
  packetsSkipped: number;
  packetsNoRegion: number;
  errors: number;
  byRegion: Record<string, number>;
  bySource: Record<string, number>;
  byDate: Record<string, number>;
}

function createStats(): MigrationStats {
  return {
    packetsRead: 0,
    packetsTransformed: 0,
    packetsWritten: 0,
    packetsSkipped: 0,
    packetsNoRegion: 0,
    errors: 0,
    byRegion: {},
    bySource: {},
    byDate: {},
  };
}

function logStats(stats: MigrationStats, config: MigrationConfig): void {
  console.log('\n' + '='.repeat(60));
  console.log('MIGRATION SUMMARY');
  console.log('='.repeat(60));
  console.log(`Mode:               ${config.dryRun ? 'DRY RUN (no writes)' : 'LIVE'}`);
  console.log(`Packets read:       ${stats.packetsRead}`);
  console.log(`Packets transformed:${stats.packetsTransformed}`);
  console.log(`Packets written:    ${stats.packetsWritten}`);
  console.log(`Packets skipped:    ${stats.packetsSkipped} (filtered)`);
  console.log(`Packets no region:  ${stats.packetsNoRegion} (skipped)`);
  console.log(`Errors:             ${stats.errors}`);
  console.log('');
  console.log('By Region:');
  for (const [region, count] of Object.entries(stats.byRegion)) {
    console.log(`  ${region}: ${count}`);
  }
  console.log('');
  console.log('By Source Type:');
  for (const [source, count] of Object.entries(stats.bySource)) {
    console.log(`  ${source}: ${count}`);
  }
  console.log('');
  console.log('By Date (top 10):');
  const sortedDates = Object.entries(stats.byDate)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  for (const [date, count] of sortedDates) {
    console.log(`  ${date}: ${count}`);
  }
  console.log('='.repeat(60));
}

async function listBucketsShallow(
  databaseURL: string,
  rootPath: string
): Promise<string[]> {
  const secret = process.env.FIREBASE_DB_SECRET;
  if (!secret) {
    throw new Error('FIREBASE_DB_SECRET not set');
  }

  const url =
    `${databaseURL}/${rootPath}.json` +
    `?shallow=true&auth=${secret}`;

  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(
      `Shallow fetch failed for ${rootPath}: ${res.status} ${res.statusText}`
    );
  }

  const data = await res.json();
  if (!data) return [];

  return Object.keys(data);
}


// ============================================================
// Migration Execution
// ============================================================

/**
 * Check if packet should be migrated based on filters
 */
function shouldMigrate(
  packet: CanonicalIntelPacket,
  config: MigrationConfig
): boolean {
  // Source filter
  if (config.sourceFilter && packet.source.type !== config.sourceFilter) {
    return false;
  }
  
  // Date filters
  if (config.afterDate && packet.date < config.afterDate) {
    return false;
  }
  if (config.beforeDate && packet.date > config.beforeDate) {
    return false;
  }
  
  return true;
}

/**
 * Generate canonical path for a packet
 */
function getCanonicalPath(packet: CanonicalIntelPacket): string {
  return `intelligence/${packet.region}/${packet.date}/${packet.id}`;
}


/**
 * Write canonical packets in batches
 */
async function writeCanonicalPackets(
  db: admin.database.Database,
  packets: CanonicalIntelPacket[],
  config: MigrationConfig,
  stats: MigrationStats
): Promise<void> {
  if (config.dryRun) {
    console.log(`[DRY RUN] Would write ${packets.length} packets`);
    for (const packet of packets) {
      console.log(`  → ${getCanonicalPath(packet)}`);
    }
    stats.packetsWritten += packets.length;
    return;
  }
  
  // Batch writes for efficiency
  const batches: CanonicalIntelPacket[][] = [];
  for (let i = 0; i < packets.length; i += config.batchSize) {
    batches.push(packets.slice(i, i + config.batchSize));
  }
  
  for (const batch of batches) {
    const updates: Record<string, CanonicalIntelPacket> = {};
    
    for (const packet of batch) {
      updates[getCanonicalPath(packet)] = packet;
    }
    
    await db.ref().update(updates);
    stats.packetsWritten += batch.length;
    
    console.log(`[INFO] Wrote batch of ${batch.length} packets`);
  }
}

async function listBuckets(
  db: admin.database.Database,
  rootPath: string,
  pageSize = 100
): Promise<string[]> {
  const buckets: string[] = [];
  let lastKey: string | null = null;

  while (true) {
    let query = db.ref(rootPath).orderByKey().limitToFirst(pageSize);
    if (lastKey) {
      query = query.startAfter(lastKey);
    }

    const snap = await query.once('value');
    if (!snap.exists()) break;

    const keys = Object.keys(snap.val());
    if (keys.length === 0) break;

    for (const key of keys) {
      buckets.push(key);
      lastKey = key;
    }

    if (keys.length < pageSize) break;
  }

  return buckets;
}


/**
 * Main migration function
 */
async function migrate(config: MigrationConfig): Promise<void> {
  console.log('='.repeat(60));
  console.log('CANONICAL INTELLIGENCE MIGRATION');
  console.log('='.repeat(60));
  console.log(`Mode: ${config.dryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Legacy roots: ${config.legacyPaths.join(', ')}`);
  if (config.sourceFilter) console.log(`Source filter: ${config.sourceFilter}`);
  if (config.afterDate) console.log(`After date: ${config.afterDate}`);
  if (config.beforeDate) console.log(`Before date: ${config.beforeDate}`);
  if (config.maxPackets) console.log(`Max packets: ${config.maxPackets}`);
  console.log('='.repeat(60));
  console.log('');

  // Initialize Firebase (explicit DB URL required for local scripts)
  if (!admin.apps.length) {
    admin.initializeApp({
      databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com',
    });
  }
  const db = admin.database();

  const stats = createStats();
  const toWrite: CanonicalIntelPacket[] = [];

  let limitReached = false;

  // ============================================================
  // STREAM legacy roots bucket-by-bucket
  // ============================================================

  for (const legacyRoot of config.legacyPaths) {
    if (limitReached) break;

    console.log(`[INFO] Scanning legacy root: ${legacyRoot}`);

console.log(`[INFO] Scanning legacy root: ${legacyRoot}`);

let buckets: string[];
try {
  buckets = await listBucketsShallow(
    'https://anrtestmap-default-rtdb.firebaseio.com',
    legacyRoot
  );
} catch (err) {
  stats.errors++;
  console.error(`[ERROR] Failed to list buckets under ${legacyRoot}:`, err);
  continue;
}

if (buckets.length === 0) {
  console.log(`[INFO] Root ${legacyRoot} is empty`);
  continue;
}

console.log(`[INFO] Found ${buckets.length} buckets under ${legacyRoot}`);

    for (const bucket of buckets) {
      if (limitReached) break;

      const bucketPath = `${legacyRoot}/${bucket}`;
      console.log(`[INFO] → Bucket ${bucketPath}`);

      let bucketSnap;
      try {
        bucketSnap = await db.ref(bucketPath).once('value');
      } catch (err) {
        stats.errors++;
        console.error(`[ERROR] Failed to read bucket ${bucketPath}:`, err);
        continue;
      }

      if (!bucketSnap.exists()) continue;

      bucketSnap.forEach((child) => {
        if (limitReached) return;

        const key = child.key!;
        const data = child.val() as LegacyPacket;
        stats.packetsRead++;

        try {
          const canonicalPackets = transformPacket(data, bucketPath, key);

          // Skip packets with no valid region
          if (canonicalPackets === null) {
            stats.packetsNoRegion++;
            return;
          }

          stats.packetsTransformed += canonicalPackets.length;

          for (const packet of canonicalPackets) {
            if (config.maxPackets && toWrite.length >= config.maxPackets) {
              console.log(
                `[INFO] Reached max packet limit (${config.maxPackets})`
              );
              limitReached = true;
              return;
            }

            if (shouldMigrate(packet, config)) {
              toWrite.push(packet);

              stats.byRegion[packet.region] =
                (stats.byRegion[packet.region] || 0) + 1;

              stats.bySource[packet.source.type] =
                (stats.bySource[packet.source.type] || 0) + 1;

              stats.byDate[packet.date] =
                (stats.byDate[packet.date] || 0) + 1;
            } else {
              stats.packetsSkipped++;
            }
          }
        } catch (err) {
          stats.errors++;
          console.error(
            `[ERROR] Failed to transform ${bucketPath}/${key}:`,
            err
          );
        }
      });
    }
  }

  // ============================================================
  // WRITE canonical projection
  // ============================================================

  console.log(`\n[INFO] Preparing to write ${toWrite.length} packets...`);
  await writeCanonicalPackets(db, toWrite, config, stats);

  // ============================================================
  // FINAL REPORT
  // ============================================================

  logStats(stats, config);
}

// ============================================================
// CLI Parsing
// ============================================================

function parseArgs(): MigrationConfig {
  const config = { ...DEFAULT_CONFIG };
  const args = process.argv.slice(2);
  
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    
    if (arg === '--dry-run' || arg === '-n') {
      config.dryRun = true;
    } else if (arg === '--source' && args[i + 1]) {
      config.sourceFilter = args[++i];
    } else if (arg === '--after' && args[i + 1]) {
      config.afterDate = args[++i];
    } else if (arg === '--before' && args[i + 1]) {
      config.beforeDate = args[++i];
    } else if (arg === '--batch-size' && args[i + 1]) {
      config.batchSize = parseInt(args[++i], 10);
    } else if (arg === '--limit' && args[i + 1]) {
      config.maxPackets = parseInt(args[++i], 10);
    } else if (arg === '--path' && args[i + 1]) {
      // Add additional legacy path
      config.legacyPaths.push(args[++i]);
    } else if (arg === '--help' || arg === '-h') {
      console.log(`
Canonical Intelligence Migration Script

Usage:
  npx ts-node migrate-intelligence.ts [options]

Options:
  --dry-run, -n     Preview changes without writing
  --source TYPE     Only migrate packets of this source type
  --after DATE      Only migrate packets after this date (YYYY-MM-DD)
  --before DATE     Only migrate packets before this date (YYYY-MM-DD)
  --batch-size N    Number of packets per write batch (default: 250)
  --limit N         Maximum packets to migrate (safety guard for first run)
  --path PATH       Add additional legacy path to read
  --help, -h        Show this help message

Examples:
  # Dry run to preview
  npx ts-node migrate-intelligence.ts --dry-run

  # First live run with safety limit
  npx ts-node migrate-intelligence.ts --limit 100

  # Migrate only telegram sources
  npx ts-node migrate-intelligence.ts --source telegram

  # Migrate packets from 2024
  npx ts-node migrate-intelligence.ts --after 2024-01-01 --before 2024-12-31
      `);
      process.exit(0);
    }
  }
  
  return config;
}

// ============================================================
// Entry Point
// ============================================================

async function main(): Promise<void> {
  const config = parseArgs();
  
  try {
    await migrate(config);
    console.log('\n[SUCCESS] Migration complete');
    process.exit(0);
  } catch (err) {
    console.error('\n[FATAL] Migration failed:', err);
    process.exit(1);
  }
}

main();