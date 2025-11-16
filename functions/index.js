const { onRequest } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const admin = require("firebase-admin");

admin.initializeApp();
const storage = admin.storage();

function isDeletableImage(filename) {
  const lower = filename.toLowerCase();
  return (
    lower.endsWith(".png") ||
    lower.endsWith(".jpg") ||
    lower.endsWith(".jpeg") ||
    lower.endsWith(".webp")
  );
}

// ------------------------------------------------------------
// Weekly cleanup (Runs every Monday at 00:00 UTC)
// ------------------------------------------------------------
exports.cleanupOldMedia = onSchedule("every monday 00:00", async (event) => {
  console.log("Starting weekly media cleanup…");

  const bucket = storage.bucket();
  const [files] = await bucket.getFiles({ prefix: "media/" });

  const now = Date.now();
  const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 1 week

  let deleteCount = 0;

  for (const file of files) {
    const name = file.name;

    if (name.endsWith("/")) continue;
    if (name.toLowerCase().endsWith(".mp4")) continue;
    if (name.split("/").length > 2) continue;
    if (!isDeletableImage(name)) continue;

    try {
      const [metadata] = await file.getMetadata();
      const updated = new Date(metadata.updated).getTime();

      if (now - updated > MAX_AGE_MS) {
        await file.delete();
        deleteCount++;
        console.log(`Deleted old media: ${name}`);
      }
    } catch (err) {
      console.error(`Error checking ${name}:`, err);
    }
  }

  console.log(`Cleanup complete. Deleted ${deleteCount} file(s).`);
});

// ------------------------------------------------------------
// Manual cleanup endpoint for testing
// ------------------------------------------------------------
exports.cleanupOldMedia_manual = onRequest(async (req, res) => {
  console.log("Manual cleanup trigger received…");

  const bucket = storage.bucket();
  const [files] = await bucket.getFiles({ prefix: "media/" });

  const now = Date.now();
  const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

  let deleteCount = 0;

  for (const file of files) {
    const name = file.name;

    if (name.endsWith("/")) continue;
    if (name.toLowerCase().endsWith(".mp4")) continue;
    if (name.split("/").length > 2) continue;
    if (!isDeletableImage(name)) continue;

    try {
      const [metadata] = await file.getMetadata();
      const updated = new Date(metadata.updated).getTime();

      if (now - updated > MAX_AGE_MS) {
        await file.delete();
        deleteCount++;
        console.log(`Deleted old media: ${name}`);
      }
    } catch (err) {
      console.error(`Error checking ${name}:`, err);
    }
  }

  const message = `Manual cleanup complete. Deleted ${deleteCount} file(s).`;
  console.log(message);
  res.status(200).send(message);
});


