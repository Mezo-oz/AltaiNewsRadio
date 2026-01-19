/**
 * Fetch recent OSINT packets from Firebase for Jupyter analysis
 *
 * Usage: node fetch-osint-packets.mjs
 */

import admin from 'firebase-admin';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin
const serviceAccount = JSON.parse(
  fs.readFileSync('./serviceAccountKey.json', 'utf8')
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const db = admin.database();

async function fetchUkraineOsintPackets() {
  console.log('Fetching Ukraine OSINT packets from Firebase...');

  const ref = db.ref('osint_packets');

  try {
    // Get all packets
    const snapshot = await ref.once('value');
    const allPackets = snapshot.val();

    if (!allPackets) {
      console.log('No OSINT packets found');
      return;
    }

    console.log(`Total packets in database: ${Object.keys(allPackets).length}`);

    // Filter for Ukraine packets and convert to array with IDs
    const ukrainePackets = [];

    for (const [id, packet] of Object.entries(allPackets)) {
      if (packet && packet.region && packet.region.toLowerCase().includes('ukraine')) {
        ukrainePackets.push({
          id,
          ...packet
        });
      }
    }

    console.log(`Ukraine packets found: ${ukrainePackets.length}`);

    // Sort by timestamp (most recent first)
    ukrainePackets.sort((a, b) => {
      const timeA = new Date(a.timestamp || a.fetchedAt || 0).getTime();
      const timeB = new Date(b.timestamp || b.fetchedAt || 0).getTime();
      return timeB - timeA;
    });

    // Take top 200
    const recentPackets = ukrainePackets.slice(0, 200);

    console.log(`Selected ${recentPackets.length} most recent packets`);

    // Create output directory
    const outputDir = path.join(__dirname, 'osint_packets_ukraine');
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Save individual JSON files
    console.log('Saving individual JSON files...');
    recentPackets.forEach((packet, index) => {
      const filename = `packet_${String(index + 1).padStart(3, '0')}_${packet.id}.json`;
      const filepath = path.join(outputDir, filename);
      fs.writeFileSync(filepath, JSON.stringify(packet, null, 2));
    });

    // Save combined JSON file
    const combinedPath = path.join(outputDir, 'all_packets.json');
    fs.writeFileSync(combinedPath, JSON.stringify(recentPackets, null, 2));

    // Save summary
    const summary = {
      total_packets: recentPackets.length,
      date_range: {
        earliest: recentPackets[recentPackets.length - 1]?.timestamp || recentPackets[recentPackets.length - 1]?.fetchedAt,
        latest: recentPackets[0]?.timestamp || recentPackets[0]?.fetchedAt
      },
      source_types: [...new Set(recentPackets.map(p => p.sourceType))],
      sources: [...new Set(recentPackets.map(p => p.source))].slice(0, 20),
      output_directory: outputDir,
      files: {
        individual: `packet_001_*.json through packet_${String(recentPackets.length).padStart(3, '0')}_*.json`,
        combined: 'all_packets.json',
        summary: 'summary.json'
      }
    };

    const summaryPath = path.join(outputDir, 'summary.json');
    fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));

    console.log('\n✅ SUCCESS!');
    console.log(`\nOutput directory: ${outputDir}`);
    console.log(`Individual files: ${recentPackets.length} packets`);
    console.log(`Combined file: all_packets.json`);
    console.log(`Summary file: summary.json`);
    console.log(`\nDate range: ${summary.date_range.earliest} to ${summary.date_range.latest}`);
    console.log(`Source types: ${summary.source_types.join(', ')}`);

  } catch (error) {
    console.error('Error fetching packets:', error);
    throw error;
  } finally {
    // Close Firebase connection
    await admin.app().delete();
  }
}

// Run
fetchUkraineOsintPackets()
  .then(() => {
    console.log('\nDone!');
    process.exit(0);
  })
  .catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
