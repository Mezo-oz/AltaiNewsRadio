/**
 * Reorganize OSINT packets buckets
 * - Scan russia, russia-ukraine, ukraine buckets
 * - Move misplaced packets to correct regions
 * - Consolidate russia-ukraine into russia and ukraine
 * - Duplicate packets if relevant to both regions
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

// Region detection keywords
const REGION_KEYWORDS = {
  ukraine: ['ukraine', 'ukrainian', 'kyiv', 'kiev', 'kharkiv', 'odesa', 'lviv',
            'donbas', 'donetsk', 'luhansk', 'crimea', 'zelensky', 'zelenskyy',
            'dnipro', 'zaporizhzhia', 'kherson', 'mariupol'],
  russia: ['russia', 'russian', 'moscow', 'kremlin', 'putin', 'lavrov',
           'medvedev', 'shoigu', 'wagner', 'prigozhin', 'kadyrov'],
  china: ['china', 'chinese', 'beijing', 'xi jinping', 'taiwan', 'taipei',
          'tsmc', 'strait', 'pla', 'peoples liberation army'],
  iran: ['iran', 'iranian', 'tehran', 'ayatollah', 'irgc', 'hezbollah'],
  northkorea: ['north korea', 'dprk', 'pyongyang', 'kim jong'],
  israel: ['israel', 'israeli', 'netanyahu', 'idf', 'gaza', 'hamas', 'tel aviv'],
  syria: ['syria', 'syrian', 'damascus', 'assad', 'idlib', 'aleppo']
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

async function analyzeOsintBuckets() {
  console.log('Analyzing OSINT packet buckets...\n');

  const bucketsToCheck = ['russia', 'russia-ukraine', 'ukraine'];
  const analysis = {};

  for (const bucket of bucketsToCheck) {
    console.log(`\n=== Scanning osint_packets/${bucket} ===`);

    const ref = db.ref(`osint_packets/${bucket}`);
    const snapshot = await ref.once('value');
    const data = snapshot.val();

    if (!data) {
      console.log(`  No data found in ${bucket}`);
      analysis[bucket] = { total: 0, packets: [] };
      continue;
    }

    const packets = [];
    for (const [groupId, group] of Object.entries(data)) {
      if (typeof group !== 'object') continue;

      for (const [packetId, packet] of Object.entries(group)) {
        if (typeof packet !== 'object') continue;

        const text = getPacketText(packet);
        const detectedRegions = detectRegions(text);

        packets.push({
          bucket,
          groupId,
          packetId,
          packet,
          detectedRegions,
          text: text.slice(0, 200)
        });
      }
    }

    analysis[bucket] = {
      total: packets.length,
      packets
    };

    console.log(`  Total packets: ${packets.length}`);
  }

  return analysis;
}

async function generateReorganizationPlan(analysis) {
  console.log('\n\n=== REORGANIZATION PLAN ===\n');

  const plan = {
    toMove: [],
    toDuplicate: [],
    toDelete: [],
    summary: {
      russia_correct: 0,
      ukraine_correct: 0,
      both_regions: 0,
      misplaced: 0,
      russia_ukraine_to_consolidate: 0
    }
  };

  // Analyze each bucket
  for (const [bucket, data] of Object.entries(analysis)) {
    console.log(`\n--- ${bucket.toUpperCase()} ---`);

    for (const item of data.packets) {
      const { detectedRegions, groupId, packetId, text } = item;
      const hasRussia = detectedRegions.includes('russia');
      const hasUkraine = detectedRegions.includes('ukraine');
      const hasOther = detectedRegions.filter(r => !['russia', 'ukraine'].includes(r));

      // Case 1: Misplaced packets (China, Iran, etc.)
      if (hasOther.length > 0 && !hasRussia && !hasUkraine) {
        const targetRegion = hasOther[0];
        plan.toMove.push({
          from: bucket,
          to: targetRegion,
          groupId,
          packetId,
          reason: `Belongs to ${targetRegion}, not Russia/Ukraine`,
          preview: text
        });
        plan.summary.misplaced++;
        console.log(`  ❌ MISPLACED: ${packetId.slice(0, 50)} → should be in ${targetRegion}`);
        continue;
      }

      // Case 2: russia-ukraine bucket packets
      if (bucket === 'russia-ukraine') {
        plan.summary.russia_ukraine_to_consolidate++;

        if (hasRussia && hasUkraine) {
          // Duplicate to both
          plan.toDuplicate.push({
            from: 'russia-ukraine',
            to: ['russia', 'ukraine'],
            groupId,
            packetId,
            reason: 'Relevant to both Russia and Ukraine'
          });
          plan.summary.both_regions++;
          console.log(`  🔄 DUPLICATE: ${packetId.slice(0, 50)} → both russia and ukraine`);
        } else if (hasRussia) {
          // Move to russia only
          plan.toMove.push({
            from: 'russia-ukraine',
            to: 'russia',
            groupId,
            packetId,
            reason: 'Russia-only content'
          });
          console.log(`  ➡️  MOVE: ${packetId.slice(0, 50)} → russia`);
        } else if (hasUkraine) {
          // Move to ukraine only
          plan.toMove.push({
            from: 'russia-ukraine',
            to: 'ukraine',
            groupId,
            packetId,
            reason: 'Ukraine-only content'
          });
          console.log(`  ➡️  MOVE: ${packetId.slice(0, 50)} → ukraine`);
        } else {
          // Unclear, keep in russia-ukraine for manual review
          console.log(`  ⚠️  UNCLEAR: ${packetId.slice(0, 50)} - keeping for review`);
        }

        // Mark russia-ukraine packet for deletion after move
        plan.toDelete.push({
          bucket: 'russia-ukraine',
          groupId,
          packetId
        });
        continue;
      }

      // Case 3: Check if russia or ukraine bucket packets are correct
      if (bucket === 'russia' && hasRussia) {
        plan.summary.russia_correct++;
      } else if (bucket === 'ukraine' && hasUkraine) {
        plan.summary.ukraine_correct++;
      } else if (bucket === 'russia' && !hasRussia && hasUkraine) {
        plan.toMove.push({
          from: 'russia',
          to: 'ukraine',
          groupId,
          packetId,
          reason: 'Ukraine content in Russia bucket'
        });
        plan.summary.misplaced++;
        console.log(`  ❌ MISPLACED: ${packetId.slice(0, 50)} → should be in ukraine`);
      } else if (bucket === 'ukraine' && !hasUkraine && hasRussia) {
        plan.toMove.push({
          from: 'ukraine',
          to: 'russia',
          groupId,
          packetId,
          reason: 'Russia content in Ukraine bucket'
        });
        plan.summary.misplaced++;
        console.log(`  ❌ MISPLACED: ${packetId.slice(0, 50)} → should be in russia`);
      }
    }
  }

  return plan;
}

async function executePlan(plan, dryRun = true) {
  console.log('\n\n=== EXECUTION SUMMARY ===\n');
  console.log(`To Move:      ${plan.toMove.length} packets`);
  console.log(`To Duplicate: ${plan.toDuplicate.length} packets`);
  console.log(`To Delete:    ${plan.toDelete.length} packets (from russia-ukraine)`);
  console.log(`\nCorrect in russia bucket:    ${plan.summary.russia_correct}`);
  console.log(`Correct in ukraine bucket:   ${plan.summary.ukraine_correct}`);
  console.log(`Relevant to both:            ${plan.summary.both_regions}`);
  console.log(`Misplaced:                   ${plan.summary.misplaced}`);
  console.log(`russia-ukraine to process:   ${plan.summary.russia_ukraine_to_consolidate}`);

  if (dryRun) {
    console.log('\n⚠️  DRY RUN MODE - No changes made');
    console.log('Run with --execute flag to apply changes');
    return;
  }

  console.log('\n🚀 EXECUTING CHANGES...\n');

  // 1. Move packets
  for (const move of plan.toMove) {
    console.log(`Moving ${move.packetId.slice(0, 50)} from ${move.from} to ${move.to}...`);

    const fromRef = db.ref(`osint_packets/${move.from}/${move.groupId}/${move.packetId}`);
    const toRef = db.ref(`osint_packets/${move.to}/${move.groupId}/${move.packetId}`);

    const snapshot = await fromRef.once('value');
    const packet = snapshot.val();

    if (packet) {
      await toRef.set(packet);
      await fromRef.remove();
    }
  }

  // 2. Duplicate packets
  for (const dup of plan.toDuplicate) {
    console.log(`Duplicating ${dup.packetId.slice(0, 50)} to ${dup.to.join(', ')}...`);

    const fromRef = db.ref(`osint_packets/${dup.from}/${dup.groupId}/${dup.packetId}`);
    const snapshot = await fromRef.once('value');
    const packet = snapshot.val();

    if (packet) {
      for (const target of dup.to) {
        const toRef = db.ref(`osint_packets/${target}/${dup.groupId}/${dup.packetId}`);
        await toRef.set(packet);
      }
    }
  }

  // 3. Delete from russia-ukraine (only if packets were moved/duplicated)
  for (const del of plan.toDelete) {
    console.log(`Deleting ${del.packetId.slice(0, 50)} from ${del.bucket}...`);
    const ref = db.ref(`osint_packets/${del.bucket}/${del.groupId}/${del.packetId}`);
    await ref.remove();
  }

  // 4. Check if russia-ukraine bucket is empty, if so delete it
  const russiaUkraineRef = db.ref('osint_packets/russia-ukraine');
  const snapshot = await russiaUkraineRef.once('value');
  const remaining = snapshot.val();

  if (!remaining || Object.keys(remaining).length === 0) {
    console.log('\n✅ russia-ukraine bucket empty, removing...');
    await russiaUkraineRef.remove();
  }

  console.log('\n✅ REORGANIZATION COMPLETE!');
}

async function main() {
  const executeMode = process.argv.includes('--execute');

  try {
    console.log('OSINT Packet Reorganization Tool');
    console.log('=================================\n');

    const analysis = await analyzeOsintBuckets();
    const plan = await generateReorganizationPlan(analysis);

    // Save plan to file
    fs.writeFileSync(
      '../osint-reorganization-plan.json',
      JSON.stringify(plan, null, 2)
    );
    console.log('\n📄 Full plan saved to: osint-reorganization-plan.json');

    await executePlan(plan, !executeMode);

  } catch (error) {
    console.error('\n❌ ERROR:', error);
    throw error;
  } finally {
    await admin.app().delete();
  }
}

main()
  .then(() => {
    console.log('\nDone!');
    process.exit(0);
  })
  .catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
