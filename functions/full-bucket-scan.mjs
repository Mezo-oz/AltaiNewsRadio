/**
 * Scan ALL osint_packets buckets and categorize by actual content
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
  ukraine: ['ukraine', 'ukrainian', 'kyiv', 'kiev', 'kharkiv', 'zelensky'],
  russia: ['russia', 'russian', 'moscow', 'kremlin', 'putin'],
  china: ['china', 'chinese', 'beijing', 'xi jinping', 'taiwan', 'taipei'],
  iran: ['iran', 'iranian', 'tehran'],
  israel: ['israel', 'israeli', 'gaza', 'hamas', 'netanyahu'],
  syria: ['syria', 'syrian', 'damascus', 'assad']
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

async function scanAllBuckets() {
  console.log('Scanning ALL osint_packets buckets...\n');

  const ref = db.ref('osint_packets');
  const snapshot = await ref.once('value');
  const allBuckets = snapshot.val();

  const analysis = {};
  const ukrainePackets = [];
  const russiaPackets = [];
  const wrongBucket = [];

  for (const [bucketName, bucket] of Object.entries(allBuckets)) {
    if (typeof bucket !== 'object') continue;

    let packetCount = 0;
    const regions = { ukraine: 0, russia: 0, china: 0, iran: 0, israel: 0, other: 0 };

    for (const [groupId, group] of Object.entries(bucket)) {
      if (typeof group !== 'object') continue;

      for (const [packetId, packet] of Object.entries(group)) {
        if (typeof packet !== 'object') continue;

        packetCount++;
        const text = getPacketText(packet);
        const detected = detectRegions(text);

        detected.forEach(r => {
          if (regions[r] !== undefined) regions[r]++;
          else regions.other++;
        });

        // Track misplaced packets
        if (detected.includes('ukraine') && bucketName !== 'ukraine' && bucketName !== 'russia-ukraine') {
          ukrainePackets.push({ bucketName, groupId, packetId, detected });
        }
        if (detected.includes('russia') && bucketName !== 'russia' && bucketName !== 'russia-ukraine') {
          russiaPackets.push({ bucketName, groupId, packetId, detected });
        }

        // China in ukraine bucket, etc
        if (bucketName === 'ukraine' && detected.includes('china') && !detected.includes('ukraine')) {
          wrongBucket.push({ bucketName, packetId, detected, reason: 'China packet in Ukraine bucket' });
        }
        if (bucketName === 'russia' && detected.includes('china') && !detected.includes('russia')) {
          wrongBucket.push({ bucketName, packetId, detected, reason: 'China packet in Russia bucket' });
        }
      }
    }

    analysis[bucketName] = { packetCount, regions };
  }

  // Sort and display
  console.log('=== BUCKET ANALYSIS ===\n');
  console.log('Format: Bucket Name [Total Packets] (Ukraine: X, Russia: Y, China: Z, ...)\n');

  const sortedBuckets = Object.entries(analysis).sort((a, b) => b[1].packetCount - a[1].packetCount);

  for (const [bucket, data] of sortedBuckets) {
    const regionStr = Object.entries(data.regions)
      .filter(([_, count]) => count > 0)
      .map(([region, count]) => `${region}: ${count}`)
      .join(', ');

    console.log(`${bucket.padEnd(20)} [${data.packetCount.toString().padStart(4)}]  ${regionStr || 'none detected'}`);
  }

  console.log(`\n=== MISPLACED PACKETS ===\n`);
  console.log(`Ukraine packets outside ukraine/russia-ukraine bucket: ${ukrainePackets.length}`);
  console.log(`Russia packets outside russia/russia-ukraine bucket: ${russiaPackets.length}`);
  console.log(`Wrong bucket (e.g. China in Ukraine): ${wrongBucket.length}`);

  // Show top buckets with Ukraine content not in ukraine bucket
  const ukraineByBucket = {};
  ukrainePackets.forEach(p => {
    ukraineByBucket[p.bucketName] = (ukraineByBucket[p.bucketName] || 0) + 1;
  });

  console.log(`\nTop buckets with Ukraine content (should move to ukraine bucket):`);
  Object.entries(ukraineByBucket)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .forEach(([bucket, count]) => {
      console.log(`  ${bucket}: ${count} packets`);
    });

  const russiaByBucket = {};
  russiaPackets.forEach(p => {
    russiaByBucket[p.bucketName] = (russiaByBucket[p.bucketName] || 0) + 1;
  });

  console.log(`\nTop buckets with Russia content (should move to russia bucket):`);
  Object.entries(russiaByBucket)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .forEach(([bucket, count]) => {
      console.log(`  ${bucket}: ${count} packets`);
    });

  if (wrongBucket.length > 0) {
    console.log(`\nWrong bucket examples:`);
    wrongBucket.slice(0, 5).forEach(p => {
      console.log(`  ${p.reason}: ${p.packetId.slice(0, 60)}`);
    });
  }

  await admin.app().delete();
}

scanAllBuckets().catch(console.error);
