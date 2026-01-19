/**
 * Check remaining packets in north_korea bucket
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

async function checkRemainingNK() {
  console.log('Checking remaining packets in north_korea bucket...\n');

  const nkRef = db.ref('osint_packets/north_korea');
  const snapshot = await nkRef.once('value');
  const nkData = snapshot.val();

  if (!nkData) {
    console.log('north_korea bucket is empty');
    return;
  }

  const packets = [];
  const keywords = {
    north_korea: 0,
    dprk: 0,
    pyongyang: 0,
    kim_jong: 0,
    russia: 0,
    ukraine: 0,
    china: 0
  };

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

      const textLower = text.toLowerCase();

      // Count keywords
      if (textLower.includes('north korea') || textLower.includes('north-korea') || textLower.includes('северной корее') || textLower.includes('северная корея')) keywords.north_korea++;
      if (textLower.includes('dprk') || textLower.includes('кндр')) keywords.dprk++;
      if (textLower.includes('pyongyang') || textLower.includes('пхеньян')) keywords.pyongyang++;
      if (textLower.includes('kim jong') || textLower.includes('ким чен')) keywords.kim_jong++;
      if (textLower.includes('russia') || textLower.includes('российск')) keywords.russia++;
      if (textLower.includes('ukraine') || textLower.includes('украин')) keywords.ukraine++;
      if (textLower.includes('china') || textLower.includes('китай')) keywords.china++;

      packets.push({
        packetId,
        source: packet.source_channel || packet.source_id || 'unknown',
        region: packet.region,
        hasNK: textLower.includes('north korea') || textLower.includes('dprk') || textLower.includes('kim jong') ||
               textLower.includes('кндр') || textLower.includes('ким чен') || textLower.includes('пхеньян'),
        preview: text.slice(0, 200)
      });
    }
  }

  console.log(`Total packets in north_korea: ${packets.length}\n`);

  console.log('=== KEYWORD ANALYSIS ===');
  console.log(`North Korea mentions: ${keywords.north_korea}`);
  console.log(`DPRK mentions: ${keywords.dprk}`);
  console.log(`Pyongyang mentions: ${keywords.pyongyang}`);
  console.log(`Kim Jong mentions: ${keywords.kim_jong}`);
  console.log(`Russia mentions: ${keywords.russia}`);
  console.log(`Ukraine mentions: ${keywords.ukraine}`);
  console.log(`China mentions: ${keywords.china}`);

  console.log('\n=== PACKETS ===\n');

  packets.forEach((p, idx) => {
    console.log(`${idx + 1}. ${p.packetId.slice(0, 50)}`);
    console.log(`   Source: ${p.source}`);
    console.log(`   Has NK content: ${p.hasNK ? '✓ YES' : '✗ NO'}`);
    console.log(`   Preview: ${p.preview}...`);
    console.log();
  });

  const correctPackets = packets.filter(p => p.hasNK).length;
  const wrongPackets = packets.filter(p => !p.hasNK).length;

  console.log(`\n=== SUMMARY ===`);
  console.log(`Correctly placed (about NK): ${correctPackets}`);
  console.log(`Misplaced (not about NK): ${wrongPackets}`);

  await admin.app().delete();
}

checkRemainingNK().catch(console.error);
