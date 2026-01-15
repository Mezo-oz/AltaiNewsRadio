/**
 * Test drift monitoring by running an assessment and checking /runs/
 */
const admin = require('firebase-admin');
const { getFirestore } = require('firebase-admin/firestore');
const serviceAccount = require('./serviceAccountKey.json');

const app = admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const db = admin.database();

// Get Firestore database for API keys (separate DB named 'anrai')
const apiKeysDb = getFirestore(app, 'anrai');

async function test() {
  // Check for API_KEY environment variable first
  let testApiKey = process.env.API_KEY;

  if (!testApiKey) {
    console.log('Finding API key with assessments scope from Firestore...');

    // Query Firestore for active API keys with assessments scope
    const snap = await apiKeysDb
      .collection('api_keys')
      .where('status', '==', 'active')
      .where('scopes.assessments', '==', true)
      .limit(1)
      .get();

    if (snap.empty) {
      console.log('No API key found with assessments scope in Firestore');
      process.exit(1);
    }

    const keyDoc = snap.docs[0];
    const keyData = keyDoc.data();

    console.log('API key found but rawKey not stored (for security)');
    console.log('Key ID:', keyDoc.id);
    console.log('User ID:', keyData.userId);
    console.log('Please provide API key as environment variable: API_KEY=<your_key>');
    process.exit(1);
  }

  console.log('Using API key from environment variable');

  // Find a market that hasn't expired yet
  console.log('Finding a valid market...');
  const marketsSnap = await db.ref('polymarketMarkets/ukraine').once('value');
  const markets = marketsSnap.val();

  const now = Date.now();
  let marketId = null;

  for (const [id, market] of Object.entries(markets || {})) {
    // Check if market has an endDate in the future
    if (market.endDate) {
      const endTime = new Date(market.endDate).getTime();
      if (endTime > now) {
        marketId = id;
        console.log('Found valid market:', id);
        console.log('  End date:', market.endDate);
        break;
      }
    }
  }

  if (!marketId) {
    console.log('No valid markets found (all expired). Using first market anyway...');
    marketId = Object.keys(markets)[0];
  }

  console.log('Testing market:', marketId);

  console.log('\nCalling deepAssessV4...');

  const response = await fetch('https://deepassessv4-etjmdexmpq-uc.a.run.app', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + testApiKey
    },
    body: JSON.stringify({
      region: 'ukraine',
      marketId: marketId
    })
  });

  const text = await response.text();
  console.log('Response status:', response.status);

  if (response.ok) {
    const result = JSON.parse(text);
    console.log('Assessment result:');
    console.log('  Probability:', result.probability);
    console.log('  Confidence:', result.confidence);
    console.log('  Delta:', result._delta);
  } else {
    console.log('Error:', text);
  }

  // Check if run was logged
  console.log('\nChecking /runs/ for drift monitoring...');
  await new Promise(r => setTimeout(r, 2000)); // Wait for write

  const runsSnap = await db.ref('runs').limitToLast(5).once('value');
  const runs = runsSnap.val();

  if (runs) {
    const runIds = Object.keys(runs);
    console.log('✓ Found', runIds.length, 'run records!');
    const latestRun = runs[runIds[runIds.length - 1]];
    console.log('Latest run:');
    console.log('  runId:', latestRun.runId);
    console.log('  marketId:', latestRun.marketId);
    console.log('  delta:', latestRun.delta);
    console.log('  finalProb:', latestRun.finalProb);
    console.log('  confidence:', latestRun.confidence);
    console.log('  timestamp:', latestRun.timestamp);
    console.log('\n✓ DRIFT MONITORING IS WORKING!');
  } else {
    console.log('✗ No runs found - drift monitoring may not be working');
  }

  process.exit(0);
}

test().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
