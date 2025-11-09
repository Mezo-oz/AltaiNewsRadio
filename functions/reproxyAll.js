// functions/reproxyAll.js
const { onRequest } = require("firebase-functions/v2/https");
const admin = require("./firebaseApp");

exports.reproxyAll = onRequest(async (req, res) => {
  const db = admin.database();
  const ref = db.ref("/features");

  try {
    const snapshot = await ref.once("value");
    const updates = [];
    const data = snapshot.val();

    if (!data) {
      res.status(404).send("No features found in database");
      return;
    }

    for (const [key, feature] of Object.entries(data)) {
      const imgUrl = feature?.properties?.image;
      if (!imgUrl) continue;

      if (imgUrl.includes("imageProxy?url=")) {console.log(`🟢 Already proxied: ${key}`);
		continue;
	  } else {
		  console.log(`🔴 Needs proxy: ${key} → ${imgUrl}`);
	  }

      const proxiedUrl = `https://us-central1-anrtestmap.cloudfunctions.net/imageProxy?url=${encodeURIComponent(imgUrl)}`;
      await ref.child(`${key}/properties/image`).set(proxiedUrl);

      updates.push({ key, old: imgUrl, new: proxiedUrl });
    }

    console.log(`✅ Updated ${updates.length} image URLs`);
    res.status(200).json({
      updated: updates.length,
      details: updates.slice(0, 10),
    });
  } catch (error) {
    console.error("❌ reproxyAll error:", error);
    res.status(500).send("Error reproxying images");
  }
});



