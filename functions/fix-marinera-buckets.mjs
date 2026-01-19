/**
 * Fix Marinera ship packets - move from north_korea to correct buckets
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
  russia: ['russia', 'russian', 'moscow', 'kremlin', 'putin', 'российск'],
  venezuela: ['venezuela', 'venezuelan', 'maduro', 'венесуэл'],
  iran: ['iran', 'iranian', 'tehran', 'иран'],
  ukraine: ['ukraine', 'ukrainian', 'украин']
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

async function fixMarineraPackets() {
  console.log('🔧 Fixing Marinera packets in north_korea bucket...\n');

  const nkRef = db.ref('osint_packets/north_korea');
  const snapshot = await nkRef.once('value');
  const nkData = snapshot.val();

  if (!nkData) {
    console.log('north_korea bucket is empty');
    return;
  }

  const toMove = [];

  for (const [groupId, group] of Object.entries(nkData)) {
    if (typeof group !== 'object') continue;

    for (const [packetId, packet] of Object.entries(group)) {
      if (typeof packet !== 'object') continue;

      const text = [
        packet.text || '',
        packet.fullReport || '',
        packet.full_text || '',
        packet.title || ''
      ].join(' ').toLowerCase();

      if (text.includes('marinera')) {
        const detectedRegions = detectRegions(text);

        // Determine target bucket
        let targetBucket = 'russia'; // Default since it's a Russian tanker

        if (detectedRegions.includes('venezuela')) {
          targetBucket = 'venezuela';
        } else if (detectedRegions.includes('russia') && detectedRegions.includes('venezuela')) {
          targetBucket = 'russia'; // Russia-Venezuela, keep in russia
        }

        toMove.push({
          groupId,
          packetId,
          packet,
          targetBucket,
          detectedRegions,
          preview: text.slice(0, 150)
        });
      }
    }
  }

  console.log(`Found ${toMove.length} Marinera packets to move\n`);

  if (toMove.length === 0) {
    console.log('No Marinera packets found in north_korea bucket');
    await admin.app().delete();
    return;
  }

  // Show what will be moved
  console.log('=== MOVES ===\n');
  const byTarget = {};
  toMove.forEach(m => {
    if (!byTarget[m.targetBucket]) byTarget[m.targetBucket] = [];
    byTarget[m.targetBucket].push(m);
  });

  for (const [target, packets] of Object.entries(byTarget)) {
    console.log(`To ${target}: ${packets.length} packet(s)`);
  }

  console.log('\n🚀 Executing moves...\n');

  let moved = 0;
  for (const move of toMove) {
    const fromRef = db.ref(`osint_packets/north_korea/${move.groupId}/${move.packetId}`);
    const toRef = db.ref(`osint_packets/${move.targetBucket}/${move.groupId}/${move.packetId}`);

    // Update region field in packet
    const updatedPacket = {
      ...move.packet,
      region: move.targetBucket
    };

    await toRef.set(updatedPacket);
    await fromRef.remove();

    moved++;
    console.log(`✓ Moved ${move.packetId.slice(0, 50)} → ${move.targetBucket}`);
  }

  console.log(`\n✅ Moved ${moved} packets`);

  // Check if north_korea bucket is now empty
  const afterSnapshot = await nkRef.once('value');
  const afterData = afterSnapshot.val();

  if (!afterData || Object.keys(afterData).length === 0) {
    console.log('✅ north_korea bucket now empty - ready for deletion');
  } else {
    const remaining = Object.values(afterData).reduce((sum, group) =>
      sum + (typeof group === 'object' ? Object.keys(group).length : 0), 0
    );
    console.log(`ℹ️  ${remaining} packet(s) remain in north_korea bucket`);
  }

  await admin.app().delete();
}

fixMarineraPackets()
  .then(() => {
    console.log('\n✅ Done!');
    process.exit(0);
  })
  .catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
