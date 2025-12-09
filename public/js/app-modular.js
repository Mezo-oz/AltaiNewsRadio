/**
 * Main Application
 * Initializes and coordinates all modules
 */

// Import modules
import { firebaseConfig, regionCoords, API_BASE } from './modules/config.js';
import { 
  db, ref, get, onValue, 
  auth, onAuthChange, signInWithGoogle, signInWithEmail, signUpWithEmail, handleSignOut,
  isPremiumUser, resolveFlagUrl
} from './modules/firebase-init.js';
import { formatReasoningWithCitations, showCitationPopup, closeCitationPopup } from './modules/citations.js';
import { drawSparkline, drawMiniBar, drawComparisonChart, drawGauge, drawTrendIndicator } from './modules/charts.js';
import { initMap, getMap, flyToRegion, jumpToMapLocation, renderMarkers, updateLegend, updateTicker } from './modules/map.js';
import { 
  loadRegionMarkets, getCurrentRegion, setCurrentRegion, getSelectedMarket, setSelectedMarket,
  selectMarket, openMarketManagement, closeMarketManagement
} from './modules/markets.js';
import { 
  initSidebar, initLiveSync, startSyncAnimation, stopSyncAnimation,
  checkForNewUpdates, openPaywall, closePaywall, openAccountModal, closeAccountModal,
  showLoginForm, showSignUpForm, showAccountView, closeDeepModal
} from './modules/ui.js';
import { 
  loadRegionForecast, loadMarketForecast, openDeepAnalysis, requestDeepAssessment,
  showVerificationModal, createBlockchainBadgeHTML
} from './modules/forecast.js';

// ============================================================
// GLOBAL STATE
// ============================================================

let currentRegionId = 'ukraine';
let userVotes = {};

// Load saved votes
try {
  userVotes = JSON.parse(localStorage.getItem('userVotes') || '{}');
} catch {
  userVotes = {};
}

function saveVotes() {
  localStorage.setItem('userVotes', JSON.stringify(userVotes));
}

// ============================================================
// REGION SWITCHING
// ============================================================

function loadRegionData(regionId) {
  currentRegionId = regionId;
  setCurrentRegion(regionId);
  
  // Fly map to region
  flyToRegion(regionId);
  
  // Load markets
  loadRegionMarkets(regionId);
  
  // Load forecast
  loadRegionForecast(regionId);
  
  // Update active region in UI
  document.querySelectorAll('.region-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.region === regionId);
  });
}

// ============================================================
// SEARCH FUNCTIONALITY
// ============================================================

let searchTimeout = null;

function initSearch() {
  const searchInput = document.getElementById('topSearchInput');
  const searchResults = document.getElementById('topSearchResults');
  
  if (!searchInput) return;
  
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    
    const q = searchInput.value.trim();
    if (q.length < 2) {
      if (searchResults) searchResults.style.display = 'none';
      return;
    }
    
    searchTimeout = setTimeout(async () => {
      try {
        // Geocoding search via MapTiler
        const response = await fetch(
          `https://api.maptiler.com/geocoding/${encodeURIComponent(q)}.json?key=${regionCoords.MAPTILER_KEY || 'tfPab5Yj3w7DadMPDfAj'}`
        );
        const data = await response.json();
        
        if (data.features && data.features.length > 0 && searchResults) {
          searchResults.innerHTML = data.features.slice(0, 5).map(f => `
            <div class="search-result" onclick="window.jumpToLocation(${f.center[1]}, ${f.center[0]}, '${f.place_name.replace(/'/g, "\\'")}')">
              <span class="result-name">${f.place_name}</span>
            </div>
          `).join('');
          searchResults.style.display = 'block';
        }
      } catch (err) {
        console.warn('Search error:', err);
      }
    }, 300);
  });
  
  // Close results on click outside
  document.addEventListener('click', (e) => {
    if (!searchInput.contains(e.target) && !searchResults?.contains(e.target)) {
      if (searchResults) searchResults.style.display = 'none';
    }
  });
}

// ============================================================
// AUTH EVENT HANDLERS
// ============================================================

function initAuth() {
  // Listen for auth state changes
  onAuthChange((user, subscription) => {
    const accountBtn = document.getElementById('accountBtn');
    const accountBtnText = accountBtn?.querySelector('.account-text');
    
    if (user) {
      if (accountBtnText) accountBtnText.textContent = user.displayName?.split(' ')[0] || 'Account';
      showAccountView(user, subscription);
    } else {
      if (accountBtnText) accountBtnText.textContent = 'Sign In';
      showLoginForm();
    }
  });
  
  // Google sign in button
  window.signInWithGoogle = async () => {
    try {
      await signInWithGoogle();
      closeAccountModal();
    } catch (err) {
      const errorEl = document.getElementById('authError');
      if (errorEl) errorEl.textContent = err.message;
    }
  };
  
  // Email sign in
  window.signInWithEmail = async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail')?.value;
    const password = document.getElementById('loginPassword')?.value;
    
    try {
      await signInWithEmail(email, password);
      closeAccountModal();
    } catch (err) {
      const errorEl = document.getElementById('authError');
      if (errorEl) errorEl.textContent = err.message;
    }
  };
  
  // Email sign up
  window.signUpWithEmail = async (e) => {
    e.preventDefault();
    const email = document.getElementById('signUpEmail')?.value;
    const password = document.getElementById('signUpPassword')?.value;
    const confirm = document.getElementById('signUpPasswordConfirm')?.value;
    
    if (password !== confirm) {
      const errorEl = document.getElementById('signUpError');
      if (errorEl) errorEl.textContent = 'Passwords do not match';
      return;
    }
    
    try {
      await signUpWithEmail(email, password);
      closeAccountModal();
    } catch (err) {
      const errorEl = document.getElementById('signUpError');
      if (errorEl) errorEl.textContent = err.message;
    }
  };
  
  // Sign out
  window.handleSignOut = async () => {
    await handleSignOut();
    closeAccountModal();
  };
}

// ============================================================
// STRIPE / SUBSCRIPTION
// ============================================================

window.handleSubscribe = async () => {
  const user = auth.currentUser;
  if (!user) {
    closePaywall();
    openAccountModal();
    return;
  }
  
  try {
    const response = await fetch(`${API_BASE}/createCheckoutSession`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.uid, email: user.email })
    });
    
    const data = await response.json();
    if (data.url) {
      window.location.href = data.url;
    }
  } catch (err) {
    console.error('Checkout error:', err);
  }
};

window.openCustomerPortal = async () => {
  const user = auth.currentUser;
  if (!user) return;
  
  try {
    const response = await fetch(`${API_BASE}/createPortalSession`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: user.uid })
    });
    
    const data = await response.json();
    if (data.url) {
      window.location.href = data.url;
    }
  } catch (err) {
    console.error('Portal error:', err);
  }
};

// ============================================================
// FIREBASE REALTIME LISTENERS
// ============================================================

function initRealtimeListeners() {
  // Features (map markers)
  const featuresRef = ref(db, 'features');
  onValue(featuresRef, (snap) => {
    startSyncAnimation();
    
    const data = snap.val() || {};
    renderMarkers(data);
    updateLegend(data);
    updateTicker(data);
    checkForNewUpdates(data);
    
    setTimeout(stopSyncAnimation, 400);
  });
}

// ============================================================
// INITIALIZATION
// ============================================================

function init() {
  console.log('🚀 Initializing Altai Intelligence Engine...');
  
  // Initialize map
  initMap('map');
  
  // Initialize sidebar
  initSidebar();
  
  // Initialize live sync
  initLiveSync(async () => {
    const snap = await get(ref(db, 'features'));
    const data = snap.val() || {};
    renderMarkers(data);
    updateLegend(data);
    updateTicker(data);
  });
  
  // Initialize search
  initSearch();
  
  // Initialize auth
  initAuth();
  
  // Initialize realtime listeners
  initRealtimeListeners();
  
  // Load initial region
  loadRegionData('ukraine');
  
  // Region switcher
  document.querySelectorAll('.region-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const region = btn.dataset.region;
      if (region) loadRegionData(region);
    });
  });
  
  // Listen for market selection
  window.addEventListener('marketSelected', (e) => {
    const { slug, regionId } = e.detail;
    loadMarketForecast(regionId, slug);
  });
  
  console.log('✅ AIE initialized successfully');
}

// Expose utilities to window for inline handlers
window.jumpToLocation = jumpToMapLocation;
window.drawSparkline = drawSparkline;
window.formatReasoningWithCitations = formatReasoningWithCitations;
window.createBlockchainBadgeHTML = createBlockchainBadgeHTML;
window.loadRegionData = loadRegionData;

// Start when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
