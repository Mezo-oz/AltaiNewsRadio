import { hashApiKey } from "../src/api/keys/keyUtils";
import { getApiKeysDb } from "../src/api/firestore/getApiKeysDb";

async function main() {
  const plaintextKey = "anr_assessments_final_" + crypto.randomUUID();

  const keyHash = hashApiKey(plaintextKey);
  const db = getApiKeysDb();

  await db.collection("api_keys").add({
    keyHash,
    status: "active",
    plan: "internal",
    userId: "mezooz",
    scopes: {
      assessments: true
    },
    createdAt: new Date().toISOString()
  });

  console.log("PLAINTEXT API KEY (SAVE THIS NOW):");
  console.log(plaintextKey);
}

main().catch(console.error);
