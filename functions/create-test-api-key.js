/**
 * Create a test API key for drift monitoring tests
 */
const admin = require('firebase-admin');
const { getFirestore } = require('firebase-admin/firestore');
const crypto = require('crypto');
const serviceAccount = require('./serviceAccountKey.json');

const app = admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const apiKeysDb = getFirestore(app, 'anrai');
const rtdb = admin.database();

const TEST_USER_ID = 'test-drift-user';

function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

async function createTestKey() {
  // Generate a test API key
  const rawKey = `anr_test_${crypto.randomUUID()}`;
  const keyHash = hashApiKey(rawKey);

  console.log('Creating test API key...');
  console.log('Raw key:', rawKey);
  console.log('Hash:', keyHash);

  // Create the key document in Firestore
  const keyDoc = await apiKeysDb.collection('api_keys').add({
    keyHash,
    userId: TEST_USER_ID,
    plan: 'pro',
    status: 'active',
    scopes: {
      assessments: true,
      read: true,
    },
    createdAt: new Date().toISOString(),
    note: 'Test key for drift monitoring verification',
  });

  console.log('Key created with ID:', keyDoc.id);

  // Create a subscription record in RTDB for the test user
  console.log('\nCreating subscription record for test user...');
  await rtdb.ref(`users/${TEST_USER_ID}/subscription`).set({
    status: 'active',
    plan: 'manual',
    note: 'Test subscription for drift monitoring',
    createdAt: new Date().toISOString(),
  });
  console.log('Subscription created for user:', TEST_USER_ID);

  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('To run drift monitoring test:');
  console.log(`API_KEY=${rawKey} node test-drift-monitoring.js`);
  console.log('═══════════════════════════════════════════════════════════════');

  process.exit(0);
}

createTestKey().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
