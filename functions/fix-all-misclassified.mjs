/**
 * Comprehensive cleanup - fix all 13,692 misclassified packets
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
  russia: ['russia', 'russian', 'moscow', 'kremlin', 'putin', 'российск', 'россии', 'рф', 'москв'],
  ukraine: ['ukraine', 'ukrainian', 'kyiv', 'kiev', 'kharkiv', 'zelensky', 'zelenskyy', 'украин', 'киев', 'київ'],
  china: ['china', 'chinese', 'beijing', 'xi jinping', 'китай', 'пекин', 'greenland', 'гренланд'],
  iran: ['iran', 'iranian', 'tehran', 'иран', 'тегеран'],
  israel: ['israel', 'israeli', 'jerusalem', 'tel aviv', 'netanyahu', 'израил'],
  north_korea: ['north korea', 'north-korea', 'dprk', 'pyongyang', 'kim jong', 'кндр', 'пхеньян', 'ким чен', 'северная корея'],
  syria: ['syria', 'syrian', 'damascus', 'assad', 'сирия'],
  venezuela: ['venezuela', 'venezuelan', 'maduro', 'венесуэл'],
  yemen: ['yemen', 'yemeni', 'houthi', 'йемен'],
  georgia: ['georgia', 'georgian', 'tbilisi', 'грузия'],
  moldova: ['moldova', 'moldovan', 'chisinau', 'молдов'],
  belarus: ['belarus', 'belarusian', 'minsk', 'lukashenko', 'беларус'],
  south_korea: ['south korea', 'south-korea', 'seoul', 'южная корея'],
  taiwan: ['taiwan', 'taiwanese', 'taipei', 'тайвань'],
  turkey: ['turkey', 'turkish', 'ankara', 'erdogan', 'турция'],
  armenia: ['armenia', 'armenian', 'yerevan', 'армения'],
  azerbaijan: ['azerbaijan', 'azerbaijani', 'baku', 'азербайджан'],
  india: ['india', 'indian', 'delhi', 'modi', 'индия'],
  pakistan: ['pakistan', 'pakistani', 'islamabad', 'пакистан'],
  afghanistan: ['afghanistan', 'afghan', 'kabul', 'taliban', 'афганистан'],
  iraq: ['iraq', 'iraqi', 'baghdad', 'ирак'],
  serbia: ['serbia', 'serbian', 'belgrade', 'сербия'],
  lebanon: ['lebanon', 'lebanese', 'beirut', 'ливан'],
  somalia: ['somalia', 'somali', 'mogadishu', 'сомали'],
  ethiopia: ['ethiopia', 'ethiopian', 'addis ababa', 'эфиопия'],
  myanmar: ['myanmar', 'burma', 'yangon', 'мьянма']
};

// European location buckets that should not exist (these are locations, not primary topics)
const LOCATION_BUCKETS = new Set([
  'france', 'germany', 'poland', 'uk', 'italy', 'switzerland',
  'austria', 'spain', 'netherlands', 'sweden', 'belgium'
]);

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

function getPrimaryRegion(detectedRegions, currentBucket) {
  if (detectedRegions.length === 0) {
    // If no regions detected and in location bucket, default to 'global'
    if (LOCATION_BUCKETS.has(currentBucket)) {
      return 'global';
    }
    return null; // Keep in current bucket if no regions detected
  }

  if (detectedRegions.length === 1) return detectedRegions[0];

  // If current bucket is in detected regions and is NOT a location bucket, keep it there
  if (detectedRegions.includes(currentBucket) && !LOCATION_BUCKETS.has(currentBucket)) {
    return currentBucket;
  }

  // Priority order for multi-region content
  const priority = [
    'ukraine', 'russia', 'israel', 'iran', 'china', 'north_korea',
    'syria', 'venezuela', 'yemen', 'taiwan', 'south_korea',
    'belarus', 'georgia', 'armenia', 'turkey', 'afghanistan', 'iraq',
    'lebanon', 'india', 'pakistan'
  ];

  for (const region of priority) {
    if (detectedRegions.includes(region)) return region;
  }

  return detectedRegions[0];
}

function isRussiaUkraineWar(detectedRegions, text) {
  if (!detectedRegions.includes('russia') || !detectedRegions.includes('ukraine')) {
    return false;
  }

  const textLower = text.toLowerCase();

  // Strong war indicators
  const warKeywords = [
    'offensive', 'attack', 'strike', 'combat', 'battlefield',
    'troops', 'military', 'war', 'conflict', 'front',
    'artillery', 'missile', 'drone', 'tank',
    'offensive campaign assessment', 'russian offensive',
    'ukrainian attack', 'ukrainian strike',
    'наступлен', 'атак', 'удар', 'фронт', 'войск', 'боев'
  ];

  return warKeywords.some(keyword => textLower.includes(keyword));
}

async function fixAllMisclassified() {
  console.log('🔧 Starting comprehensive cleanup of all misclassified packets...\n');

  const ref = db.ref('osint_packets');
  const snapshot = await ref.once('value');
  const allBuckets = snapshot.val();

  if (!allBuckets) {
    console.log('No osint_packets found');
    await admin.app().delete();
    return;
  }

  const bucketNames = Object.keys(allBuckets).sort();
  console.log(`Scanning ${bucketNames.length} buckets...\n`);

  const operations = [];
  let scanned = 0;
  let toMove = 0;
  let toKeep = 0;

  for (const bucketName of bucketNames) {
    const bucket = allBuckets[bucketName];
    if (typeof bucket !== 'object') continue;

    for (const [groupId, group] of Object.entries(bucket)) {
      if (typeof group !== 'object') continue;

      for (const [packetId, packet] of Object.entries(group)) {
        if (typeof packet !== 'object') continue;

        scanned++;

        const text = [
          packet.text || '',
          packet.fullReport || '',
          packet.full_text || '',
          packet.title || ''
        ].join(' ');

        const detectedRegions = detectRegions(text);
        const primaryRegion = getPrimaryRegion(detectedRegions, bucketName);

        // Normalize bucket name
        const normalizedBucket = bucketName.replace(/-/g, '_');

        // Check if Russia-Ukraine war content
        const isRUWar = isRussiaUkraineWar(detectedRegions, text);

        if (isRUWar) {
          // Russia-Ukraine war: should be in BOTH russia and ukraine buckets
          if (normalizedBucket !== 'russia' && normalizedBucket !== 'ukraine') {
            // Not in either - copy to both and delete from current
            operations.push({
              action: 'copy',
              from: bucketName,
              to: 'russia',
              groupId,
              packetId,
              packet,
              reason: 'Russia-Ukraine war content'
            });
            operations.push({
              action: 'copy',
              from: bucketName,
              to: 'ukraine',
              groupId,
              packetId,
              packet,
              reason: 'Russia-Ukraine war content'
            });
            operations.push({
              action: 'delete',
              from: bucketName,
              groupId,
              packetId,
              reason: 'Moved to russia + ukraine'
            });
            toMove++;
          } else {
            // In one of them - copy to the other if not already there
            const targetBucket = normalizedBucket === 'russia' ? 'ukraine' : 'russia';

            // Check if already exists in target
            const targetGroup = allBuckets[targetBucket]?.[groupId];
            if (!targetGroup || !targetGroup[packetId]) {
              operations.push({
                action: 'copy',
                from: bucketName,
                to: targetBucket,
                groupId,
                packetId,
                packet,
                reason: 'Russia-Ukraine war - duplicate to both'
              });
              toMove++;
            } else {
              toKeep++;
            }
          }
        } else if (primaryRegion && primaryRegion !== normalizedBucket &&
                   !detectedRegions.includes(normalizedBucket)) {
          // Misclassified - move to primary region
          operations.push({
            action: 'move',
            from: bucketName,
            to: primaryRegion,
            groupId,
            packetId,
            packet,
            reason: `Wrong bucket: detected ${detectedRegions.join(', ')}`
          });
          toMove++;
        } else if (!primaryRegion && LOCATION_BUCKETS.has(bucketName)) {
          // In location bucket with no clear region - move to global
          operations.push({
            action: 'move',
            from: bucketName,
            to: 'global',
            groupId,
            packetId,
            packet,
            reason: 'Location bucket with no regional keywords'
          });
          toMove++;
        } else {
          toKeep++;
        }
      }
    }
  }

  console.log('=== SCAN SUMMARY ===');
  console.log(`Total packets scanned: ${scanned}`);
  console.log(`Packets to keep: ${toKeep}`);
  console.log(`Packets to move/copy: ${toMove}`);
  console.log(`Total operations: ${operations.length}\n`);

  // Group operations by type and target
  const byType = {
    move: {},
    copy: {},
    delete: {}
  };

  operations.forEach(op => {
    if (op.action === 'delete') {
      if (!byType.delete[op.from]) byType.delete[op.from] = 0;
      byType.delete[op.from]++;
    } else {
      if (!byType[op.action][op.to]) byType[op.action][op.to] = 0;
      byType[op.action][op.to]++;
    }
  });

  console.log('=== OPERATIONS BREAKDOWN ===');
  console.log('\nMoves to:');
  Object.entries(byType.move).sort((a, b) => b[1] - a[1]).forEach(([bucket, count]) => {
    console.log(`  ${bucket}: ${count} packets`);
  });

  console.log('\nCopies to:');
  Object.entries(byType.copy).sort((a, b) => b[1] - a[1]).forEach(([bucket, count]) => {
    console.log(`  ${bucket}: ${count} packets`);
  });

  console.log('\nDeletes from:');
  Object.entries(byType.delete).sort((a, b) => b[1] - a[1]).forEach(([bucket, count]) => {
    console.log(`  ${bucket}: ${count} packets`);
  });

  if (operations.length === 0) {
    console.log('\n✅ No operations needed - all packets correctly classified!');
    await admin.app().delete();
    return;
  }

  console.log('\n🚀 Executing operations...\n');

  let completed = 0;
  let errors = 0;
  const errorLog = [];

  for (const op of operations) {
    try {
      if (op.action === 'move') {
        const fromRef = db.ref(`osint_packets/${op.from}/${op.groupId}/${op.packetId}`);
        const toRef = db.ref(`osint_packets/${op.to}/${op.groupId}/${op.packetId}`);

        // Update region field
        const updatedPacket = {
          ...op.packet,
          region: op.to
        };

        await toRef.set(updatedPacket);
        await fromRef.remove();

        completed++;
        if (completed % 100 === 0) {
          console.log(`Progress: ${completed}/${operations.length} (${(completed / operations.length * 100).toFixed(1)}%)`);
        }
      } else if (op.action === 'copy') {
        const toRef = db.ref(`osint_packets/${op.to}/${op.groupId}/${op.packetId}`);

        // Check if already exists
        const existingSnapshot = await toRef.once('value');
        if (!existingSnapshot.exists()) {
          const updatedPacket = {
            ...op.packet,
            region: op.to
          };
          await toRef.set(updatedPacket);
        }

        completed++;
        if (completed % 100 === 0) {
          console.log(`Progress: ${completed}/${operations.length} (${(completed / operations.length * 100).toFixed(1)}%)`);
        }
      } else if (op.action === 'delete') {
        const fromRef = db.ref(`osint_packets/${op.from}/${op.groupId}/${op.packetId}`);
        await fromRef.remove();

        completed++;
        if (completed % 100 === 0) {
          console.log(`Progress: ${completed}/${operations.length} (${(completed / operations.length * 100).toFixed(1)}%)`);
        }
      }
    } catch (error) {
      errors++;
      errorLog.push({
        operation: op,
        error: error.message
      });
      console.error(`❌ Error: ${op.action} ${op.packetId} → ${op.to || 'delete'}: ${error.message}`);
    }
  }

  console.log(`\n=== COMPLETION SUMMARY ===`);
  console.log(`✅ Successfully completed: ${completed}/${operations.length}`);
  console.log(`❌ Errors: ${errors}`);

  if (errors > 0) {
    fs.writeFileSync(
      '../cleanup-errors.json',
      JSON.stringify(errorLog, null, 2)
    );
    console.log('Error log saved to cleanup-errors.json');
  }

  // Save operations log
  fs.writeFileSync(
    '../cleanup-operations.json',
    JSON.stringify({
      scanned,
      toKeep,
      toMove,
      operations: operations.map(op => ({
        action: op.action,
        from: op.from,
        to: op.to,
        packetId: op.packetId.slice(0, 60),
        reason: op.reason
      }))
    }, null, 2)
  );
  console.log('✅ Operations log saved to cleanup-operations.json\n');

  await admin.app().delete();
}

fixAllMisclassified()
  .then(() => {
    console.log('✅ Comprehensive cleanup complete!');
    process.exit(0);
  })
  .catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
