// Altai News Radio — SAFE SERVICE WORKER
// Prevents breaking external CDN (fonts, Firebase, MapLibre, FontAwesome)

// Install event — precache only your OWN local assets (optional)
self.addEventListener("install", event => {
  self.skipWaiting();
});

// Activate event
self.addEventListener("activate", event => {
  event.waitUntil(clients.claim());
});

// VERY IMPORTANT:
// Only intercept top-level navigation requests (HTML page loads)
// Let ALL other requests (CDN, fonts, Firebase, MapLibre) pass through
self.addEventListener("fetch", event => {
  const req = event.request;

  // Only handle navigation (document) requests
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => {
        // Optional: return an offline fallback page
        return caches.match("/offline.html");
      })
    );
    return;
  }

  // For all other requests (scripts, modules, fonts, CSS, images):
  // ➜ DO NOT INTERCEPT
  // ➜ Let them go directly to network
  return; // no respondWith() — no interception
});
