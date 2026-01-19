/**
 * Test RAG with deep assessment endpoint
 */
const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const db = admin.database();

async function test() {
  console.log('Finding API key...');

  // Get first API key with assessments scope
  const apiKeysSnap = await db.ref('apiKeys').once('value');
  const apiKeys = apiKeysSnap.val();

  let testApiKey = null;
  for (const [userId, userKeys] of Object.entries(apiKeys || {})) {
    for (const [keyId, keyData] of Object.entries(userKeys || {})) {
      if (keyData && keyData.key && keyData.scopes && keyData.scopes.assessments) {
        testApiKey = keyData.key;
        console.log('Found API key:', keyId);
        break;
      }
    }
    if (testApiKey) break;
  }

  if (!testApiKey) {
    console.log('No API key found');
    process.exit(1);
  }

  console.log('\nCalling deepAssessV4 endpoint (this tests RAG)...\n');

  // Call deep assessment endpoint
  const response = await fetch('https://deepassessv4-etjmdexmpq-uc.a.run.app', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + testApiKey
    },
    body: JSON.stringify({
      region: 'ukraine',
      marketId: 'will-ukraine-recapture-more-territory'
    })
  });

  if (!response.ok) {
    const text = await response.text();
    console.log('Error:', response.status, text);
    process.exit(1);
  }

  const result = await response.json();

  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('  DEEP ASSESSMENT RESULT (RAG TEST)');
  console.log('═══════════════════════════════════════════════════════════════════');
  console.log('');
  console.log('New Probability:', result.newProbability);
  console.log('Confidence:', result.confidence);
  console.log('');
  console.log('Check Firebase logs for [V4-RAG] messages to confirm RAG ran.');
  console.log('═══════════════════════════════════════════════════════════════════');

  process.exit(0);
}

test().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
