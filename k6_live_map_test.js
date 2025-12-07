import http from "k6/http";
import { sleep, group, check } from "k6";

export const options = {
  stages: [
    { duration: "30s", target: 100 },   // ramp up to 20 users
    { duration: "1m",  target: 100 },   // steady 50 users for 1 minute
    { duration: "30s", target: 0 },    // ramp down
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],     // <1% request errors
    http_req_duration: ["p(95)<800"],   // 95% of requests <800ms
  },
};

const BASE_URL = "https://anrtestmap.web.app"; // your hosted site
const DB_URL   = "https://anrtestmap-default-rtdb.firebaseio.com/features.json"; // live data

export default function () {
  // --- Simulate visiting homepage ---
  group("Load homepage", function () {
    let res = http.get(BASE_URL);
    check(res, { "status 200": (r) => r.status === 200 });
  });

  // --- Simulate loading markers from Firebase ---
  group("Fetch map features", function () {
    let res = http.get(DB_URL);
    check(res, {
      "fetched features": (r) => r.status === 200,
      "has marker data": (r) => r.body && r.body.length > 10,
    });
  });

  // --- Simulate user opening 1–3 random markers ---
  group("Open marker info windows", function () {
    const markerIds = ["test_number_3", "paraguay_strikes_africa", "another_test"];
    const randomMarker = markerIds[Math.floor(Math.random() * markerIds.length)];
    const markerUrl = `https://anrtestmap-default-rtdb.firebaseio.com/features/${randomMarker}.json`;

    let res = http.get(markerUrl);
    check(res, { "opened marker successfully": (r) => r.status === 200 });
  });

  // --- Simulate user waiting before next interaction ---
  sleep(Math.random() * 3 + 1); // 1–4 seconds pause
}

