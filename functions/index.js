const { onSchedule } = require("firebase-functions/v2/scheduler");
const { logger } = require("firebase-functions");
const admin = require("firebase-admin");

admin.initializeApp();

exports.deleteOldMarkers = onSchedule("every 1 hours", async (event) => {
  const db = admin.database();
  const featuresRef = db.ref("features");
  const now = Date.now();
  const cutoff = now - 48 * 60 * 60 * 1000; // 48 hours

  try {
    const snapshot = await featuresRef.once("value");
    const updates = {};

    snapshot.forEach((child) => {
      const marker = child.val();
      // ✅ check inside 'properties'
      if (
        marker.properties &&
        marker.properties.createdAt &&
        marker.properties.createdAt < cutoff
      ) {
        updates[child.key] = null; // delete this feature
      }
    });

    if (Object.keys(updates).length > 0) {
      await featuresRef.update(updates);
      logger.info(`🧹 Deleted ${Object.keys(updates).length} old markers`);
    } else {
      logger.info("✅ No old markers to delete");
    }
  } catch (error) {
    logger.error("❌ Error during cleanup:", error);
  }
});




