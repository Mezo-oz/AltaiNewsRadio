// Shared Firebase Auth Configuration
// Include this script on ALL pages before any other Firebase code

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDssMwBJrKTb5NbSomWaEu2xvh8SIn0XWw",
  authDomain: "anrtestmap.firebaseapp.com",
  projectId: "anrtestmap"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();

// Set persistence to LOCAL (persists across browser sessions)
auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
  .catch((error) => {
    console.error("Error setting persistence:", error);
  });

// Global auth state variable
let currentUser = null;

// Listen for auth state changes
auth.onAuthStateChanged((user) => {
  currentUser = user;
  
  // Dispatch custom event that other scripts can listen to
  window.dispatchEvent(new CustomEvent('authStateChanged', { 
    detail: { user: user } 
  }));
  
  console.log('Auth state:', user ? `Logged in as ${user.email}` : 'Not logged in');
});

// Helper function to check if user is logged in
function isUserLoggedIn() {
  return currentUser !== null;
}

// Helper function to get current user
function getCurrentUser() {
  return currentUser;
}

// Helper function to require auth (redirect if not logged in)
function requireAuth(redirectUrl = '/dashboard.html') {
  if (!currentUser) {
    console.log('Not authenticated, redirecting...');
    window.location.href = redirectUrl;
  }
}