const { onRequest } = require("firebase-functions/v2/https");
const axios = require("axios");

exports.autoProxyImages = onRequest(async (req, res) => {
  try {
    const imageUrl = req.query.url;
    if (!imageUrl) {
      return res.status(400).send("Missing ?url parameter");
    }

    console.log(`Proxying image: ${imageUrl}`);

    const response = await axios.get(imageUrl, {
      responseType: "arraybuffer",
      headers: {
        // Pretend to be a normal browser to bypass Google's bot restrictions
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
        "Accept":
          "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": "https://www.google.com/",
      },
    });

    res.set("Content-Type", response.headers["content-type"] || "image/jpeg");
    res.set("Cache-Control", "public, max-age=3600");
    res.status(200).send(Buffer.from(response.data, "binary"));
  } catch (err) {
    console.error("Image proxy failed:", err.message);
    res.status(err.response?.status || 500).send("Proxy failed");
  }
});








