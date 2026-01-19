/**
 * Search for Marinera ship packets across all buckets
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

async function findMarinera() {
  console.log('Searching for Marinera ship packets...\n');

  const ref = db.ref('osint_packets');
  const snapshot = await ref.once('value');
  const allBuckets = snapshot.val();

  const marineraPackets = [];

  for (const [bucketName, bucket] of Object.entries(allBuckets)) {
    if (typeof bucket !== 'object') continue;

    for (const [groupId, group] of Object.entries(bucket)) {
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
          marineraPackets.push({
            bucket: bucketName,
            groupId,
            packetId,
            packet,
            text: text.slice(0, 500)
          });
        }
      }
    }
  }

  console.log(`Found ${marineraPackets.length} Marinera packets\n`);

  if (marineraPackets.length === 0) {
    console.log('No Marinera packets found.');
    await admin.app().delete();
    return;
  }

  // Group by bucket
  const byBucket = {};
  marineraPackets.forEach(p => {
    if (!byBucket[p.bucket]) byBucket[p.bucket] = [];
    byBucket[p.bucket].push(p);
  });

  console.log('=== MARINERA PACKETS BY BUCKET ===\n');
  for (const [bucket, packets] of Object.entries(byBucket)) {
    console.log(`${bucket}: ${packets.length} packet(s)`);
  }

  console.log('\n=== SAMPLE PACKETS ===\n');

  marineraPackets.slice(0, 3).forEach((item, idx) => {
    console.log(`\n--- Packet ${idx + 1} ---`);
    console.log(`Bucket: ${item.bucket}`);
    console.log(`Packet ID: ${item.packetId}`);
    console.log(`Source: ${item.packet.source || item.packet.source_channel || 'unknown'}`);
    console.log(`Region field: ${item.packet.region || 'none'}`);
    console.log(`Text preview: ${item.text.slice(0, 300)}...`);
  });

  // Check specifically north_korea bucket
  console.log('\n\n=== NORTH KOREA BUCKET ANALYSIS ===\n');
  const nkRef = db.ref('osint_packets/north_korea');
  const nkSnapshot = await nkRef.once('value');
  const nkData = nkSnapshot.val();

  if (!nkData) {
    console.log('north_korea bucket is empty');
  } else {
    let nkTotal = 0;
    let nkWithMarinera = 0;
    const keywords = { marinera: 0, north_korea: 0, dprk: 0, pyongyang: 0, kim: 0 };

    for (const [groupId, group] of Object.entries(nkData)) {
      if (typeof group !== 'object') continue;

      for (const [packetId, packet] of Object.entries(group)) {
        if (typeof packet !== 'object') continue;

        nkTotal++;

        const text = [
          packet.text || '',
          packet.fullReport || '',
          packet.full_text || '',
          packet.title || ''
        ].join(' ').toLowerCase();

        if (text.includes('marinera')) nkWithMarinera++;
        if (text.includes('north korea') || text.includes('north-korea')) keywords.north_korea++;
        if (text.includes('dprk')) keywords.dprk++;
        if (text.includes('pyongyang')) keywords.pyongyang++;
        if (text.includes('kim jong')) keywords.kim++;
        if (text.includes('marinera')) keywords.marinera++;
      }
    }

    console.log(`Total packets in north_korea bucket: ${nkTotal}`);
    console.log(`Packets mentioning Marinera: ${nkWithMarinera}`);
    console.log(`\nKeyword frequency:`);
    Object.entries(keywords).forEach(([kw, count]) => {
      console.log(`  ${kw}: ${count}`);
    });
  }

  // Save full details
  fs.writeFileSync(
    '../marinera-packets.json',
    JSON.stringify(marineraPackets, null, 2)
  );
  console.log('\n✅ Full details saved to marinera-packets.json');

  await admin.app().delete();
}

findMarinera().catch(console.error);
