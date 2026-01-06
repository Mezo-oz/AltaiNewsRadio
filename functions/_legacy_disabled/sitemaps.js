// functions/sitemaps.js - SEO Sitemap generation functions
// Generates news, events, and images sitemaps for search engines

const { onRequest } = require("firebase-functions/v2/https");
const { db } = require('./utils');

// ═══════════════════════════════════════════════════════════════
// NEWS SITEMAP - Recent events for Google News
// ═══════════════════════════════════════════════════════════════
exports.sitemapNews = onRequest(async (req, res) => {
  try {
    const now = Date.now();
    const cutoff = now - 48 * 60 * 60 * 1000; // Last 48 hours

    const snap = await db.ref("features").once("value");
    const features = snap.val() || {};

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<news:newsmap xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
              xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n`;

    Object.entries(features).forEach(([id, feat]) => {
      const p = feat.properties || {};
      if (!p.createdAt || p.createdAt < cutoff) return;

      const iso = new Date(p.createdAt).toISOString();
      xml += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <news:news>
      <news:publication>
        <news:name>Altai News Radio</news:name>
        <news:language>en</news:language>
      </news:publication>
      <news:publication_date>${iso}</news:publication_date>
      <news:title>${escapeXml(p.title || "Event")}</news:title>
    </news:news>
  </url>`;
    });

    xml += `\n</news:newsmap>`;
    res.set("Content-Type", "application/xml").status(200).send(xml);

  } catch (err) {
    console.error(err);
    res.status(500).send("News sitemap failed.");
  }
});

// ═══════════════════════════════════════════════════════════════
// EVENTS SITEMAP - All events for general search indexing
// ═══════════════════════════════════════════════════════════════
exports.sitemapEvents = onRequest(async (req, res) => {
  try {
    const snap = await db.ref("features").once("value");
    const features = snap.val() || {};

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;

    Object.entries(features).forEach(([id, feat]) => {
      const p = feat.properties || {};
      const iso = new Date(p.createdAt || Date.now()).toISOString();

      xml += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <lastmod>${iso}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`;
    });

    xml += `\n</urlset>`;
    res.set("Content-Type", "application/xml").status(200).send(xml);

  } catch (err) {
    console.error(err);
    res.status(500).send("Events sitemap failed.");
  }
});

// ═══════════════════════════════════════════════════════════════
// IMAGES SITEMAP - All event images for image search
// ═══════════════════════════════════════════════════════════════
exports.sitemapImages = onRequest(async (req, res) => {
  try {
    const snap = await db.ref("features").once("value");
    const features = snap.val() || {};

    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n`;

    Object.entries(features).forEach(([id, feat]) => {
      const p = feat.properties || {};
      if (!p.image) return;

      xml += `
  <url>
    <loc>https://altainewsrad.io/event/${id}</loc>
    <image:image>
      <image:loc>${escapeXml(p.image)}</image:loc>
      <image:title>${escapeXml(p.title || "Event Image")}</image:title>
    </image:image>
  </url>`;
    });

    xml += `\n</urlset>`;
    res.set("Content-Type", "application/xml").status(200).send(xml);

  } catch (err) {
    console.error("ERROR in sitemapImages:", err);
    res.status(500).send("Image sitemap generation failed");
  }
});

// ═══════════════════════════════════════════════════════════════
// HELPER - Escape XML special characters
// ═══════════════════════════════════════════════════════════════
function escapeXml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
