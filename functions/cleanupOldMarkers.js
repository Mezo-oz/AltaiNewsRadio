const functions = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");

if (!admin.apps.length) admin.initializeApp();
const db = admin.database();

// 🕒 Runs every 24 hours to remove markers older than 7 days
exports.cleanupOldMarkers = functions.onSchedule("every 24 hours", async (event) => {
  const now = Date.now();
  const EXPIRATION_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
  const cutoff = now - EXPIRATION_MS;

  console.log(`🧹 Cleaning markers older than ${new Date(cutoff).toISOString()}`);

  const ref = db.ref("/features");
  const snapshot = await ref.once("value");
  if (!snapshot.exists()) {
    console.log("✅ No markers to clean.");
    return null;
  }

  const updates = {};
  snapshot.forEach((child) => {
    const item = child.val();
    if (item.properties?.createdAt && item.properties.createdAt < cutoff) {
      updates[child.key] = null; // delete this entry
    }
  });

  if (Object.keys(updates).length > 0) {
    await ref.update(updates);
    console.log(`🗑️ Deleted ${Object.keys(updates).length} expired markers`);
  } else {
    console.log("✅ No expired markers found.");
  }

  return null;
});

