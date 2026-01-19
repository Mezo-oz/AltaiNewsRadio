/**
 * Execute OSINT bucket reorganization
 *
 * Actions:
 * 1. Remove misplaced packets from russia/ukraine buckets
 * 2. Consolidate Ukraine/Russia content from other buckets
 * 3. Keep Russia-Ukraine war content in both buckets
 * 4. Delete empty russia-ukraine bucket
 */

import admin from 'firebase-admin';
import fs from 'fs';

const serviceAccount = JSON.parse(
  fs.readFileSync('./serviceAccountKey.json', 'utf8')
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const db = admin.database();

const REGION_KEYWORDS = {
  ukraine: ['ukraine', 'ukrainian', 'kyiv', 'kiev', 'kharkiv', 'zelensky', 'zelenskyy'],
  russia: ['russia', 'russian', 'moscow', 'kremlin', 'putin', 'lavrov'],
  china: ['china', 'chinese', 'beijing', 'xi jinping', 'pla'],
  iran: ['iran', 'iranian', 'tehran', 'irgc', 'hezbollah'],
  israel: ['israel', 'israeli', 'gaza', 'hamas', 'netanyahu', 'idf'],
  syria: ['syria', 'syrian', 'damascus', 'assad'],
  iraq: ['iraq', 'iraqi', 'baghdad'],
  afghanistan: ['afghanistan', 'afghan', 'kabul', 'taliban'],
  yemen: ['yemen', 'yemeni', 'sanaa', 'houthi'],
  lebanon: ['lebanon', 'lebanese', 'beirut']
};

function detectRegions(text) {
  if (!text) return [];
  const textLower = text.toLowerCase();
  const regions = new Set();

  for (const [region, keywords] of Object.entries(REGION_KEYWORDS)) {
    if (keywords.some(keyword => textLower.includes(keyword))) {
      regions.add(region);
    }
  }

  return Array.from(regions);
}

function getPacketText(packet) {
  return [
    packet.text || '',
    packet.fullReport || '',
    packet.full_text || '',
    packet.title || '',
    packet.region || ''
  ].join(' ');
}

function getPrimaryRegion(detectedRegions, currentBucket) {
  // If only one region, that's primary
  if (detectedRegions.length === 1) return detectedRegions[0];

  // If multiple regions and one is current bucket, keep it there
  if (detectedRegions.includes(currentBucket)) return currentBucket;

  // Priority order for multi-region content
  const priority = ['ukraine', 'russia', 'israel', 'iran', 'china', 'syria'];
  for (const region of priority) {
    if (detectedRegions.includes(region)) return region;
  }

  return detectedRegions[0];
}

async function reorganizeBuckets() {
  console.log('🚀 Starting OSINT bucket reorganization...\n');

  const ref = db.ref('osint_packets');
  const snapshot = await ref.once('value');
  const allBuckets = snapshot.val();

  const moves = [];
  const stats = {
    scanned: 0,
    toMove: 0,
    kept: 0,
    errors: 0
  };

  console.log('Phase 1: Scanning all packets...\n');

  // Scan all buckets
  for (const [bucketName, bucket] of Object.entries(allBuckets)) {
    if (typeof bucket !== 'object') continue;

    for (const [groupId, group] of Object.entries(bucket)) {
      if (typeof group !== 'object') continue;

      for (const [packetId, packet] of Object.entries(group)) {
        if (typeof packet !== 'object') continue;

        stats.scanned++;

        const text = getPacketText(packet);
        const detectedRegions = detectRegions(text);

        // Determine if packet is in correct bucket
        const primaryRegion = getPrimaryRegion(detectedRegions, bucketName);

        // Special handling for russia/ukraine - keep war coverage in both
        const hasRussia = detectedRegions.includes('russia');
        const hasUkraine = detectedRegions.includes('ukraine');
        const isRussiaUkraineWar = hasRussia && hasUkraine;

        if (isRussiaUkraineWar) {
          // Keep in current bucket if it's russia or ukraine
          if (bucketName === 'russia' || bucketName === 'ukraine') {
            stats.kept++;
            continue;
          }
          // If in other bucket, duplicate to both russia and ukraine
          if (bucketName !== 'russia') {
            moves.push({
              action: 'copy',
              from: { bucket: bucketName, group: groupId, packet: packetId },
              to: 'russia',
              packet: packet,
              reason: 'Russia-Ukraine war coverage'
            });
          }
          if (bucketName !== 'ukraine') {
            moves.push({
              action: 'copy',
              from: { bucket: bucketName, group: groupId, packet: packetId },
              to: 'ukraine',
              packet: packet,
              reason: 'Russia-Ukraine war coverage'
            });
          }
          // Delete from original bucket after copying
          moves.push({
            action: 'delete',
            from: { bucket: bucketName, group: groupId, packet: packetId },
            reason: 'Moved to russia/ukraine buckets'
          });
          stats.toMove++;
          continue;
        }

        // Normal case: move if in wrong bucket
        if (primaryRegion && primaryRegion !== bucketName) {
          moves.push({
            action: 'move',
            from: { bucket: bucketName, group: groupId, packet: packetId },
            to: primaryRegion,
            packet: packet,
            reason: `Primary region is ${primaryRegion}, currently in ${bucketName}`
          });
          stats.toMove++;
        } else {
          stats.kept++;
        }

        if (stats.scanned % 1000 === 0) {
          process.stdout.write(`\r  Scanned: ${stats.scanned} packets...`);
        }
      }
    }
  }

  console.log(`\r  Scanned: ${stats.scanned} packets - Complete!`);
  console.log(`\n  To move: ${stats.toMove}`);
  console.log(`  Keeping in place: ${stats.kept}\n`);

  console.log('Phase 2: Executing moves...\n');

  let completed = 0;
  for (const move of moves) {
    try {
      if (move.action === 'move') {
        // Move packet
        const fromRef = db.ref(`osint_packets/${move.from.bucket}/${move.from.group}/${move.from.packet}`);
        const toRef = db.ref(`osint_packets/${move.to}/${move.from.group}/${move.from.packet}`);

        await toRef.set(move.packet);
        await fromRef.remove();

      } else if (move.action === 'copy') {
        // Copy packet (for russia-ukraine war content)
        const toRef = db.ref(`osint_packets/${move.to}/${move.from.group}/${move.from.packet}`);
        await toRef.set(move.packet);

      } else if (move.action === 'delete') {
        // Delete packet after copying
        const fromRef = db.ref(`osint_packets/${move.from.bucket}/${move.from.group}/${move.from.packet}`);
        await fromRef.remove();
      }

      completed++;
      if (completed % 50 === 0) {
        process.stdout.write(`\r  Progress: ${completed}/${moves.length} moves...`);
      }

    } catch (error) {
      stats.errors++;
      console.error(`\n  Error moving ${move.from.packet}: ${error.message}`);
    }
  }

  console.log(`\r  Progress: ${completed}/${moves.length} moves - Complete!`);

  console.log('\nPhase 3: Cleaning up empty groups...\n');

  // Clean up empty groups
  const allBucketsAfter = (await ref.once('value')).val();
  let cleanedGroups = 0;

  for (const [bucketName, bucket] of Object.entries(allBucketsAfter)) {
    if (typeof bucket !== 'object') continue;

    for (const [groupId, group] of Object.entries(bucket)) {
      if (!group || typeof group !== 'object' || Object.keys(group).length === 0) {
        await db.ref(`osint_packets/${bucketName}/${groupId}`).remove();
        cleanedGroups++;
      }
    }
  }

  console.log(`  Removed ${cleanedGroups} empty groups`);

  console.log('\nPhase 4: Deleting empty buckets...\n');

  // Delete empty buckets
  const finalBuckets = (await ref.once('value')).val();
  let deletedBuckets = 0;

  for (const [bucketName, bucket] of Object.entries(finalBuckets)) {
    if (!bucket || typeof bucket !== 'object' || Object.keys(bucket).length === 0) {
      console.log(`  Deleting empty bucket: ${bucketName}`);
      await db.ref(`osint_packets/${bucketName}`).remove();
      deletedBuckets++;
    }
  }

  console.log(`  Deleted ${deletedBuckets} empty buckets`);

  console.log('\n✅ REORGANIZATION COMPLETE!\n');
  console.log('Summary:');
  console.log(`  Packets scanned: ${stats.scanned}`);
  console.log(`  Packets moved: ${completed}`);
  console.log(`  Packets kept in place: ${stats.kept}`);
  console.log(`  Empty groups removed: ${cleanedGroups}`);
  console.log(`  Empty buckets deleted: ${deletedBuckets}`);
  console.log(`  Errors: ${stats.errors}`);

  await admin.app().delete();
}

reorganizeBuckets()
  .then(() => {
    console.log('\n✅ Done!');
    process.exit(0);
  })
  .catch(error => {
    console.error('\n❌ Fatal error:', error);
    process.exit(1);
  });
