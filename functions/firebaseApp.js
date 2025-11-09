// functions/firebaseApp.js
const admin = require("firebase-admin");

// Only initialize once, even if multiple functions import this file
if (!admin.apps.length) {
  admin.initializeApp();
}

module.exports = admin;

