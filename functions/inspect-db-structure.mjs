/**
 * Inspect actual osint_packets database structure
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

async function inspectStructure() {
  const ref = db.ref('osint_packets');
  const snapshot = await ref.once('value');
  const data = snapshot.val();

  if (!data) {
    console.log('No osint_packets found');
    return;
  }

  console.log('Top-level keys in osint_packets:');
  console.log(Object.keys(data).sort());
  console.log(`\nTotal top-level groups: ${Object.keys(data).length}`);

  // Check if russia/ukraine/russia-ukraine exist as keys
  const hasRussia = !!data['russia'];
  const hasUkraine = !!data['ukraine'];
  const hasRussiaUkraine = !!data['russia-ukraine'];

  console.log('\nRegion-specific buckets:');
  console.log(`  russia: ${hasRussia ? '✓ EXISTS' : '✗ NOT FOUND'}`);
  console.log(`  ukraine: ${hasUkraine ? '✓ EXISTS' : '✗ NOT FOUND'}`);
  console.log(`  russia-ukraine: ${hasRussiaUkraine ? '✓ EXISTS' : '✗ NOT FOUND'}`);

  if (hasRussia) {
    const russiaCount = Object.keys(data['russia']).length;
    console.log(`    russia has ${russiaCount} subgroups`);
  }

  if (hasUkraine) {
    const ukraineCount = Object.keys(data['ukraine']).length;
    console.log(`    ukraine has ${ukraineCount} subgroups`);
  }

  await admin.app().delete();
}

inspectStructure().catch(console.error);
