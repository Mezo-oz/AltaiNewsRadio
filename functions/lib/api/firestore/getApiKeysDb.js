"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.API_KEYS_FIRESTORE_DB_ID = void 0;
exports.getApiKeysDb = getApiKeysDb;
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const params_1 = require("firebase-functions/params");
exports.API_KEYS_FIRESTORE_DB_ID = (0, params_1.defineSecret)("API_KEYS_FIRESTORE_DB_ID");
let apiKeysDb = null;
function getApiKeysDb() {
    if (apiKeysDb)
        return apiKeysDb;
    let app;
    if (!(0, app_1.getApps)().length) {
        app = (0, app_1.initializeApp)();
    }
    else {
        app = (0, app_1.getApps)()[0];
    }
    const dbId = exports.API_KEYS_FIRESTORE_DB_ID.value();
    if (!dbId) {
        throw new Error("API_KEYS_FIRESTORE_DB_ID not available");
    }
    apiKeysDb = (0, firestore_1.getFirestore)(app, dbId);
    return apiKeysDb;
}
//# sourceMappingURL=getApiKeysDb.js.map