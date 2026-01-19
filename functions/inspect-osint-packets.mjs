/**
 * Inspect OSINT packets structure
 */

import admin from 'firebase-admin';
import fs from 'fs';

// Initialize Firebase Admin
const serviceAccount = JSON.parse(
  fs.readFileSync('./serviceAccountKey.json', 'utf8')
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const db = admin.database();

async function inspectPackets() {
  const ref = db.ref('osint_packets');
  const snapshot = await ref.once('value');
  const allPackets = snapshot.val();

  console.log(`Total packets: ${Object.keys(allPackets).length}`);

  // Show first 5 packets with full structure
  const packets = Object.entries(allPackets).slice(0, 5);

  packets.forEach(([id, packet], index) => {
    console.log(`\n=== Packet ${index + 1} (ID: ${id}) ===`);
    console.log(JSON.stringify(packet, null, 2));
  });

  // Show all unique region values
  const regions = new Set();
  for (const packet of Object.values(allPackets)) {
    if (packet.region) regions.add(packet.region);
    if (packet.regions) packet.regions.forEach(r => regions.add(r));
  }

  console.log('\n=== All unique regions ===');
  console.log([...regions]);

  await admin.app().delete();
}

inspectPackets().catch(console.error);
