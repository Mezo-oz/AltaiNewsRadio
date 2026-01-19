/**
 * Export 200 most recent Russia packets to desktop
 */

import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const serviceAccount = JSON.parse(
  fs.readFileSync('./serviceAccountKey.json', 'utf8')
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const db = admin.database();

async function exportRussiaPackets() {
  console.log('Fetching Russia OSINT packets...\n');

  const ref = db.ref('osint_packets/russia');
  const snapshot = await ref.once('value');
  const data = snapshot.val();

  const packets = [];

  for (const [groupId, group] of Object.entries(data)) {
    if (typeof group !== 'object') continue;

    for (const [packetId, packet] of Object.entries(group)) {
      if (typeof packet !== 'object') continue;

      packets.push({
        group_id: groupId,
        packet_id: packetId,
        ...packet
      });
    }
  }

  console.log(`Total packets: ${packets.length}`);

  // Sort by timestamp (most recent first)
  packets.sort((a, b) => {
    const timeA = new Date(a.timestamp || a.ingested_at || a.ingestedAt || a.fetchedAt || 0).getTime();
    const timeB = new Date(b.timestamp || b.ingested_at || b.ingestedAt || b.fetchedAt || 0).getTime();
    return timeB - timeA;
  });

  // Take top 200
  const recentPackets = packets.slice(0, 200);

  console.log(`Selected ${recentPackets.length} most recent packets\n`);

  // Create output directory on desktop
  const outputDir = path.join(__dirname, '..', '..', 'Desktop', 'osint_packets_russia');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Save individual JSON files
  console.log('Saving individual JSON files...');
  recentPackets.forEach((packet, index) => {
    const sanitizedId = (packet.packet_id || 'unknown').replace(/[^a-zA-Z0-9-_]/g, '_');
    const filename = `packet_${String(index + 1).padStart(3, '0')}_${sanitizedId.slice(0, 50)}.json`;
    const filepath = path.join(outputDir, filename);
    fs.writeFileSync(filepath, JSON.stringify(packet, null, 2));
  });

  // Save combined JSON file
  const combinedPath = path.join(outputDir, 'all_packets.json');
  fs.writeFileSync(combinedPath, JSON.stringify(recentPackets, null, 2));

  // Analyze sources
  const sourceTypes = {};
  const sources = {};
  recentPackets.forEach(p => {
    const type = p.source_type || p.sourceType || 'unknown';
    const source = p.source_id || p.source_channel || p.source || 'unknown';
    sourceTypes[type] = (sourceTypes[type] || 0) + 1;
    sources[source] = (sources[source] || 0) + 1;
  });

  // Save summary
  const summary = {
    total_packets: recentPackets.length,
    date_range: {
      earliest: recentPackets[recentPackets.length - 1]?.timestamp ||
                recentPackets[recentPackets.length - 1]?.ingested_at ||
                recentPackets[recentPackets.length - 1]?.ingestedAt ||
                recentPackets[recentPackets.length - 1]?.fetchedAt,
      latest: recentPackets[0]?.timestamp ||
              recentPackets[0]?.ingested_at ||
              recentPackets[0]?.ingestedAt ||
              recentPackets[0]?.fetchedAt
    },
    source_types: sourceTypes,
    top_sources: Object.entries(sources)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([source, count]) => ({ source, count })),
    output_directory: outputDir,
    files: {
      individual: `packet_001_*.json through packet_${String(recentPackets.length).padStart(3, '0')}_*.json`,
      combined: 'all_packets.json',
      summary: 'summary.json'
    },
    sample_packet: recentPackets[0] ? {
      id: recentPackets[0].packet_id,
      timestamp: recentPackets[0].timestamp || recentPackets[0].ingested_at || recentPackets[0].ingestedAt,
      source: recentPackets[0].source_id || recentPackets[0].source_channel || recentPackets[0].source,
      text_preview: (recentPackets[0].text || recentPackets[0].fullReport || recentPackets[0].full_text || '').slice(0, 200)
    } : null
  };

  const summaryPath = path.join(outputDir, 'summary.json');
  fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));

  console.log('\n✅ SUCCESS!');
  console.log(`\nOutput directory: ${outputDir}`);
  console.log(`Individual files: ${recentPackets.length} packets`);
  console.log(`Combined file: all_packets.json`);
  console.log(`Summary file: summary.json`);
  console.log(`\nDate range:`);
  console.log(`  Earliest: ${summary.date_range.earliest}`);
  console.log(`  Latest: ${summary.date_range.latest}`);
  console.log(`\nSource types:`);
  Object.entries(sourceTypes).forEach(([type, count]) => {
    console.log(`  ${type}: ${count}`);
  });

  await admin.app().delete();
}

exportRussiaPackets()
  .then(() => {
    console.log('\n✅ Done!');
    process.exit(0);
  })
  .catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
