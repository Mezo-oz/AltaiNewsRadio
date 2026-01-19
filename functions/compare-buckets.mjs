/**
 * Compare ukraine vs russia buckets for volume and recency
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

async function compareBuckets() {
  console.log('Comparing ukraine vs russia buckets...\n');

  const buckets = ['ukraine', 'russia'];
  const analysis = {};

  for (const bucketName of buckets) {
    const ref = db.ref(`osint_packets/${bucketName}`);
    const snapshot = await ref.once('value');
    const data = snapshot.val();

    const packets = [];
    const timestamps = [];

    for (const [groupId, group] of Object.entries(data)) {
      if (typeof group !== 'object') continue;

      for (const [packetId, packet] of Object.entries(group)) {
        if (typeof packet !== 'object') continue;

        packets.push({ groupId, packetId, packet });

        // Extract timestamp
        const ts = packet.timestamp || packet.ingested_at || packet.ingestedAt || packet.fetchedAt;
        if (ts) {
          timestamps.push(new Date(ts).getTime());
        }
      }
    }

    timestamps.sort((a, b) => b - a); // Most recent first

    analysis[bucketName] = {
      totalPackets: packets.length,
      oldestTimestamp: timestamps.length > 0 ? new Date(timestamps[timestamps.length - 1]) : null,
      newestTimestamp: timestamps.length > 0 ? new Date(timestamps[0]) : null,
      packetsLast7Days: timestamps.filter(t => Date.now() - t < 7 * 24 * 60 * 60 * 1000).length,
      packetsLast30Days: timestamps.filter(t => Date.now() - t < 30 * 24 * 60 * 60 * 1000).length,
      packets
    };
  }

  // Display comparison
  console.log('=== BUCKET COMPARISON ===\n');

  for (const [bucket, data] of Object.entries(analysis)) {
    console.log(`${bucket.toUpperCase()}:`);
    console.log(`  Total packets: ${data.totalPackets}`);
    console.log(`  Oldest: ${data.oldestTimestamp?.toISOString() || 'N/A'}`);
    console.log(`  Newest: ${data.newestTimestamp?.toISOString() || 'N/A'}`);
    console.log(`  Last 7 days: ${data.packetsLast7Days}`);
    console.log(`  Last 30 days: ${data.packetsLast30Days}`);
    console.log();
  }

  // Determine winner
  const ukraineScore = analysis.ukraine.totalPackets + (analysis.ukraine.packetsLast7Days * 10);
  const russiaScore = analysis.russia.totalPackets + (analysis.russia.packetsLast7Days * 10);

  const winner = ukraineScore >= russiaScore ? 'ukraine' : 'russia';

  console.log('=== WINNER ===\n');
  console.log(`${winner.toUpperCase()} has highest volume + recency`);
  console.log(`  Score: ${winner === 'ukraine' ? ukraineScore : russiaScore}`);
  console.log(`  (Total packets + 10x recent packets)`);

  await admin.app().delete();

  return { winner, analysis };
}

compareBuckets()
  .then(({ winner, analysis }) => {
    fs.writeFileSync(
      '../bucket-comparison.json',
      JSON.stringify({ winner, analysis }, null, 2)
    );
    console.log(`\n✅ Winner: ${winner}`);
    console.log('Comparison saved to bucket-comparison.json');
    process.exit(0);
  })
  .catch(error => {
    console.error('Error:', error);
    process.exit(1);
  });
