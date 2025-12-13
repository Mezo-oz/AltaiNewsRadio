// /public/js/firebase-config.js
// Single source of truth for Firebase configuration
// Import this in all admin tools to avoid API key issues

export const firebaseConfig = {
  apiKey: "AIzaSyDssMwBJrKTb5NbSomWaEu2xvh8SIn0XWw",
  authDomain: "anrtestmap.firebaseapp.com",
  databaseURL: "https://anrtestmap-default-rtdb.firebaseio.com",
  projectId: "anrtestmap",
  storageBucket: "anrtestmap.firebasestorage.app",
  messagingSenderId: "550110308968",
  appId: "1:550110308968:web:740afd126d9cc07b2ca9dd"
};

// Also export for compat SDK usage
export default firebaseConfig;