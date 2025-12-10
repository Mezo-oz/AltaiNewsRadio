/**
 * Upload World Model to Firestore
 * 
 * Run with: npx ts-node scripts/uploadWorldModel.ts ukraine
 */

import * as admin from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';

// Initialize Firebase Admin
const serviceAccount = require('../serviceAccountKey.json');
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: 'https://anrtestmap-default-rtdb.firebaseio.com'
});

const firestore = admin.firestore();

async function uploadWorldModel(region: string) {
  const worldModelPath = path.join(__dirname, '..', 'worldModels', region);
  
  if (!fs.existsSync(worldModelPath)) {
    console.error(`World model directory not found: ${worldModelPath}`);
    process.exit(1);
  }

  const files = ['actors', 'indicators', 'scenarios', 'timeline'];
  
  console.log(`Uploading world model for region: ${region}`);
  
  for (const file of files) {
    const filePath = path.join(worldModelPath, `${file}.json`);
    
    if (!fs.existsSync(filePath)) {
      console.log(`  Skipping ${file}.json (not found)`);
      continue;
    }
    
    try {
      const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      
      // Add metadata
      data._uploadedAt = Date.now();
      data._file = file;
      data._region = region;
      
      // Upload to Firestore
      await firestore
        .collection('worldModels')
        .doc(region)
        .collection('files')
        .doc(file)
        .set(data);
      
      console.log(`  ✅ Uploaded ${file}.json`);
    } catch (error: any) {
      console.error(`  ❌ Failed to upload ${file}.json:`, error.message);
    }
  }
  
  // Update region metadata
  await firestore.collection('worldModels').doc(region).set({
    region,
    files: files.filter(f => fs.existsSync(path.join(worldModelPath, `${f}.json`))),
    lastUpdated: Date.now(),
    version: 1
  }, { merge: true });
  
  console.log(`\n✅ World model for ${region} uploaded successfully`);
}

// Run
const region = process.argv[2];
if (!region) {
  console.error('Usage: npx ts-node scripts/uploadWorldModel.ts <region>');
  console.error('Example: npx ts-node scripts/uploadWorldModel.ts ukraine');
  process.exit(1);
}

uploadWorldModel(region)
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });