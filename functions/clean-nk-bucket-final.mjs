/**
 * Final cleanup of north_korea bucket - move all non-NK packets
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

function detectPrimaryRegion(text) {
  const textLower = text.toLowerCase();

  // Check if actually about NK
  if (textLower.includes('dprk') || textLower.includes('kim jong') ||
      textLower.includes('кндр') || textLower.includes('ким чен') ||
      textLower.includes('pyongyang') || textLower.includes('пхеньян')) {
    return 'north_korea'; // Keep in NK
  }

  // Check other regions
  if (textLower.includes('marinera') || textLower.includes('маринера')) return 'russia';
  if (textLower.includes('venezuela') || textLower.includes('венесуэл')) return 'venezuela';
  if (textLower.includes('ukraine') || textLower.includes('украин')) return 'ukraine';
  if (textLower.includes('china') || textLower.includes('китай') || textLower.includes('greenland') || textLower.includes('гренланд')) return 'china';
  if (textLower.includes('los angeles') || textLower.includes('california')) return 'global';
  if (textLower.includes('russia') || textLower.includes('российск') || textLower.includes('россии')) return 'russia';

  return 'russia'; // Default
}

async function finalCleanup() {
  console.log('🧹 Final cleanup of north_korea bucket...\n');

  const nkRef = db.ref('osint_packets/north_korea');
  const snapshot = await nkRef.once('value');
  const nkData = snapshot.val();

  if (!nkData) {
    console.log('north_korea bucket is empty');
    return;
  }

  const toMove = [];
  const toKeep = [];

  for (const [groupId, group] of Object.entries(nkData)) {
    if (typeof group !== 'object') continue;

    for (const [packetId, packet] of Object.entries(group)) {
      if (typeof packet !== 'object') continue;

      const text = [
        packet.text || '',
        packet.fullReport || '',
        packet.full_text || '',
        packet.title || ''
      ].join(' ');

      const targetBucket = detectPrimaryRegion(text);

      if (targetBucket === 'north_korea') {
        toKeep.push({ packetId, preview: text.slice(0, 100) });
      } else {
        toMove.push({
          groupId,
          packetId,
          packet,
          targetBucket,
          preview: text.slice(0, 100)
        });
      }
    }
  }

  console.log(`To keep in north_korea: ${toKeep.length}`);
  console.log(`To move out: ${toMove.length}\n`);

  if (toKeep.length > 0) {
    console.log('=== KEEPING (actually about NK) ===');
    toKeep.forEach(p => {
      console.log(`✓ ${p.packetId.slice(0, 50)}`);
      console.log(`  ${p.preview}...`);
    });
    console.log();
  }

  if (toMove.length === 0) {
    console.log('Nothing to move!');
    await admin.app().delete();
    return;
  }

  console.log('=== MOVING OUT ===\n');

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

    // Update region field
    const updatedPacket = {
      ...move.packet,
      region: move.targetBucket
    };

    await toRef.set(updatedPacket);
    await fromRef.remove();

    moved++;
    console.log(`✓ ${move.packetId.slice(0, 50)} → ${move.targetBucket}`);
  }

  console.log(`\n✅ Moved ${moved} packets`);
  console.log(`✅ Kept ${toKeep.length} legitimate NK packets`);

  await admin.app().delete();
}

finalCleanup()
  .then(() => {
    console.log('\n✅ Done! north_korea bucket is now clean.');
    process.exit(0);
  })
  .catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
