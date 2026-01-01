import { getApps, initializeApp, App } from "firebase-admin/app";
import { getFirestore, Firestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";

export const API_KEYS_FIRESTORE_DB_ID = defineSecret("API_KEYS_FIRESTORE_DB_ID");

let apiKeysDb: Firestore | null = null;

export function getApiKeysDb(): Firestore {
  if (apiKeysDb) return apiKeysDb;

  let app: App;
  if (!getApps().length) {
    app = initializeApp();
  } else {
    app = getApps()[0];
  }

  const dbId = API_KEYS_FIRESTORE_DB_ID.value();

  if (!dbId) {
    throw new Error("API_KEYS_FIRESTORE_DB_ID not available");
  }

  apiKeysDb = getFirestore(app, dbId);
  return apiKeysDb;
}
