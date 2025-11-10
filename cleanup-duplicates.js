/**
 * cleanup-duplicates.js
 * Safely remove duplicate keys from Firebase Realtime Database (case-insensitive)
 * Logs activity to cleanup-log.txt
 */

const fs = require("fs");
const admin = require("firebase-admin");

// Load credentials
const serviceAccount = require("./serviceAccountKey.json");

// Initialize Firebase Admin SDK
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: "https://anrtestmap-default-rtdb.firebaseio.com"
});

const db = admin.database();
const logFile = "cleanup-log.txt";

function log(message) {
  const timestamp = new Date().toISOString().replace("T", " ").split(".")[0];
  const entry = `[${timestamp}] ${message}\n`;
  fs.appendFileSync(logFile, entry);
  console.log(entry.trim());
}

async function cleanup() {
  try {
    log("Starting cleanup job...");
    const ref = db.ref("features");
    const snapshot = await ref.once("value");
    const data = snapshot.val();

    if (!data) {
      log("❌ No data found in /features.");
      return;
    }

    fs.writeFileSync("features-backup.json", JSON.stringify(data, null, 2));
    log("✅ Backup saved as features-backup.json");

    const normalized = {};
    const duplicates = [];

    for (const key in data) {
      const lowerKey = key.toLowerCase();
      if (!normalized[lowerKey]) {
        normalized[lowerKey] = data[key];
      } else {
        duplicates.push({ duplicate: key, kept: lowerKey });
      }
    }

    if (duplicates.length) {
      log(`🔎 Found ${duplicates.length} duplicates.`);
    } else {
      log("No duplicates found.");
    }

    await ref.set(normalized);
    log("✅ Cleanup complete!");
  } catch (err) {
    log(`❌ Error: ${err.message}`);
  }
}

cleanup();

