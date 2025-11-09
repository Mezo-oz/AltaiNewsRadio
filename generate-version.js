// generate-version.js
import fs from "fs";

let version = "Unlabeled Build";

try {
  // Read VERSION.txt from project root
  version = fs.readFileSync("./VERSION.txt", "utf8").trim() || version;
} catch {
  console.warn("⚠️  VERSION.txt not found — using default label.");
}

const data = { version };
fs.writeFileSync("./public/version.json", JSON.stringify(data, null, 2));

console.log(`✅ version.json updated: ${version}`);

