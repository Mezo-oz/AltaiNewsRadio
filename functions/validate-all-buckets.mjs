/**
 * Validate all buckets - check if packets are correctly classified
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

function getPrimaryRegion(detectedRegions) {
  if (detectedRegions.length === 0) return null;
  if (detectedRegions.length === 1) return detectedRegions[0];

  // Priority order for multi-region content
  const priority = ['ukraine', 'russia', 'israel', 'iran', 'china', 'north_korea',
                    'syria', 'venezuela', 'yemen', 'taiwan', 'south_korea'];

  for (const region of priority) {
    if (detectedRegions.includes(region)) return region;
  }

  return detectedRegions[0];
}

async function validateAllBuckets() {
  console.log('🔍 Validating all buckets for misclassified packets...\n');

  const ref = db.ref('osint_packets');
  const snapshot = await ref.once('value');
  const allBuckets = snapshot.val();

  if (!allBuckets) {
    console.log('No osint_packets found');
    await admin.app().delete();
    return;
  }

  const bucketNames = Object.keys(allBuckets).sort();
  const results = {};
  let totalPackets = 0;
  let totalMisclassified = 0;

  console.log(`Found ${bucketNames.length} buckets to validate\n`);

  for (const bucketName of bucketNames) {
    const bucket = allBuckets[bucketName];
    if (typeof bucket !== 'object') continue;

    const bucketStats = {
      total: 0,
      correct: 0,
      misclassified: [],
      noKeywords: []
    };

    for (const [groupId, group] of Object.entries(bucket)) {
      if (typeof group !== 'object') continue;

      for (const [packetId, packet] of Object.entries(group)) {
        if (typeof packet !== 'object') continue;

        bucketStats.total++;
        totalPackets++;

        const text = [
          packet.text || '',
          packet.fullReport || '',
          packet.full_text || '',
          packet.title || ''
        ].join(' ');

        const detectedRegions = detectRegions(text);
        const primaryRegion = getPrimaryRegion(detectedRegions);

        // Normalize bucket name (handle underscores and hyphens)
        const normalizedBucket = bucketName.replace(/-/g, '_');

        if (detectedRegions.length === 0) {
          // No keywords detected - might be valid "global" content or needs investigation
          bucketStats.noKeywords.push({
            packetId: packetId.slice(0, 60),
            preview: text.slice(0, 150)
          });
        } else if (primaryRegion && primaryRegion !== normalizedBucket &&
                   !detectedRegions.includes(normalizedBucket)) {
          // Misclassified - primary region doesn't match and bucket region not detected
          bucketStats.misclassified.push({
            packetId: packetId.slice(0, 60),
            detectedRegions,
            primaryRegion,
            preview: text.slice(0, 150)
          });
          totalMisclassified++;
        } else {
          bucketStats.correct++;
        }
      }
    }

    results[bucketName] = bucketStats;
  }

  // Print summary
  console.log('=== VALIDATION SUMMARY ===\n');
  console.log(`Total packets scanned: ${totalPackets}`);
  console.log(`Total misclassified: ${totalMisclassified}`);
  console.log(`Accuracy: ${((totalPackets - totalMisclassified) / totalPackets * 100).toFixed(1)}%\n`);

  // Print buckets with issues
  console.log('=== BUCKETS WITH MISCLASSIFIED PACKETS ===\n');

  const bucketsWithIssues = Object.entries(results)
    .filter(([_, stats]) => stats.misclassified.length > 0)
    .sort((a, b) => b[1].misclassified.length - a[1].misclassified.length);

  if (bucketsWithIssues.length === 0) {
    console.log('✅ No misclassified packets found! All buckets are clean.\n');
  } else {
    for (const [bucketName, stats] of bucketsWithIssues) {
      console.log(`${bucketName}:`);
      console.log(`  Total: ${stats.total} packets`);
      console.log(`  Correct: ${stats.correct}`);
      console.log(`  Misclassified: ${stats.misclassified.length}`);
      console.log(`  Accuracy: ${(stats.correct / stats.total * 100).toFixed(1)}%`);

      if (stats.misclassified.length > 0 && stats.misclassified.length <= 5) {
        console.log(`  Issues:`);
        stats.misclassified.forEach(m => {
          console.log(`    - ${m.packetId}`);
          console.log(`      Detected: ${m.detectedRegions.join(', ')}`);
          console.log(`      Should be: ${m.primaryRegion}`);
          console.log(`      Preview: ${m.preview}...`);
        });
      } else if (stats.misclassified.length > 5) {
        console.log(`  Sample issues (showing 5 of ${stats.misclassified.length}):`);
        stats.misclassified.slice(0, 5).forEach(m => {
          console.log(`    - ${m.packetId} → should be ${m.primaryRegion}`);
          console.log(`      ${m.preview}...`);
        });
      }
      console.log();
    }
  }

  // Print buckets with many "no keywords" packets (might need investigation)
  console.log('=== BUCKETS WITH MANY PACKETS WITHOUT KEYWORDS ===\n');

  const bucketsWithNoKeywords = Object.entries(results)
    .filter(([_, stats]) => stats.noKeywords.length > 10)
    .sort((a, b) => b[1].noKeywords.length - a[1].noKeywords.length);

  if (bucketsWithNoKeywords.length === 0) {
    console.log('All buckets have packets with clear regional keywords.\n');
  } else {
    for (const [bucketName, stats] of bucketsWithNoKeywords) {
      console.log(`${bucketName}: ${stats.noKeywords.length} packets without keywords (${(stats.noKeywords.length / stats.total * 100).toFixed(1)}%)`);
    }
    console.log();
  }

  // Save detailed results
  fs.writeFileSync(
    '../bucket-validation-results.json',
    JSON.stringify(results, null, 2)
  );
  console.log('✅ Full validation results saved to bucket-validation-results.json\n');

  await admin.app().delete();
}

validateAllBuckets()
  .then(() => {
    console.log('✅ Validation complete!');
    process.exit(0);
  })
  .catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
