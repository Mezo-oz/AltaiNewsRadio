/**
 * Main Application Entry Point
 * 
 * Initializes all components and handles global app state.
 */

import { CONFIG } from './config/index.js';
import { onAuthChange, signInWithGoogle, signOutUser, getCurrentUser, getIsAdmin } from './firebase/index.js';
import { initMap, flyToRegion, updateMapStyle, onMapEvent } from './components/mapview.js';
import { initMarkets, onMarketEvent, selectMarket, setRegion } from './components/markets.js';
import { initDarkMode, toggleDarkMode, isDarkMode, $, $$ } from './utils/helpers.js';
import { api } from './api/client.js';

// App state
const state = {
  currentRegion: null,
  selectedMarket: null,
  user: null,
  isAdmin: false
};

/**
 * Initialize application
 */
export async function initApp(options = {}) {
  const {
    mapContainer = 'map',
    region = null
  } = options;

  // Initialize dark mode
  initDarkMode();

  // Initialize map
  initMap(mapContainer, { region });

  // Initialize markets
  initMarkets('#marketsList', { region });
  state.currentRegion = region;

  // Set up auth listener
  onAuthChange((user, isAdmin) => {
    state.user = user;
    state.isAdmin = isAdmin;
    updateAuthUI();
  });

  // Set up market selection listener
  onMarketEvent('select', (market) => {
    state.selectedMarket = market;
    onMarketSelected(market);
  });

  // Set up sidebar navigation
  initSidebar();

  // Set up theme toggle
  initThemeToggle();

  // Set up search
  initSearch();

  console.log('AIE App initialized');
}

/**
 * Update auth UI
 */
function updateAuthUI() {
  const authBtn = $('#authBtn');
  const adminPanel = $('#adminPanel');
  const userAvatar = $('#userAvatar');

  if (state.user) {
    if (authBtn) authBtn.textContent = 'Sign Out';
    if (userAvatar) {
      userAvatar.src = state.user.photoURL || '';
      userAvatar.style.display = 'block';
    }
    if (adminPanel && state.isAdmin) {
      adminPanel.style.display = 'block';
    }
  } else {
    if (authBtn) authBtn.textContent = 'Sign In';
    if (userAvatar) userAvatar.style.display = 'none';
    if (adminPanel) adminPanel.style.display = 'none';
  }
}

/**
 * Handle market selection
 */
function onMarketSelected(market) {
  console.log('Market selected:', market);
  
  // Update URL
  if (market) {
    const url = new URL(window.location);
    url.searchParams.set('market', market.id);
    window.history.pushState({}, '', url);
  }

  // Load assessment panel
  loadMarketAssessment(market);
}

/**
 * Load market assessment
 */
async function loadMarketAssessment(market) {
  const panel = $('#assessmentPanel');
  if (!panel || !market) return;

  panel.innerHTML = '<div class="loading">Loading assessment...</div>';

  try {
    const assessment = await api.getDeepAssessment(market.region, market.id);
    renderAssessmentPanel(panel, market, assessment);
  } catch (error) {
    panel.innerHTML = `<div class="error">Failed to load assessment: ${error.message}</div>`;
  }
}

/**
 * Render assessment panel
 */
function renderAssessmentPanel(panel, market, assessment) {
  if (!assessment) {
    panel.innerHTML = '<div class="no-data">No assessment available</div>';
    return;
  }

  panel.innerHTML = `
    <div class="assessment">
      <h3>${market.question}</h3>
      
      <div class="assessment-prob">
        <div class="prob-circle" style="--prob: ${assessment.probability}%">
          <span class="prob-value">${assessment.probability}%</span>
        </div>
        <span class="confidence-badge ${assessment.confidence}">${assessment.confidence}</span>
      </div>

      <div class="assessment-summary">
        ${assessment.summary}
      </div>

      ${assessment.keyFactors ? `
        <div class="key-factors">
          <h4>Key Factors</h4>
          <ul>
            ${assessment.keyFactors.map(f => `<li>${f}</li>`).join('')}
          </ul>
        </div>
      ` : ''}

      <div class="assessment-meta">
        Generated: ${new Date(assessment.generatedAt).toLocaleString()}
      </div>
    </div>
  `;
}

/**
 * Initialize sidebar navigation
 */
function initSidebar() {
  // Region buttons
  $$('.sidebar-item[data-region]').forEach(item => {
    item.addEventListener('click', () => {
      const region = item.dataset.region;
      navigateToRegion(region);
    });
  });
}

/**
 * Navigate to region
 */
function navigateToRegion(region) {
  state.currentRegion = region;
  
  // Update sidebar active state
  $$('.sidebar-item[data-region]').forEach(item => {
    item.classList.toggle('active', item.dataset.region === region);
  });

  // Fly map to region
  flyToRegion(region);

  // Update markets
  setRegion(region);

  // Update URL
  const url = new URL(window.location);
  url.searchParams.set('region', region);
  window.history.pushState({}, '', url);
}

/**
 * Initialize theme toggle
 */
function initThemeToggle() {
  const toggle = $('#themeToggle');
  if (!toggle) return;

  toggle.addEventListener('click', () => {
    const isDark = toggleDarkMode();
    updateMapStyle(isDark);
    toggle.innerHTML = isDark ? '☀️' : '🌙';
  });

  // Set initial icon
  toggle.innerHTML = isDarkMode() ? '☀️' : '🌙';
}

/**
 * Initialize search
 */
function initSearch() {
  const searchInput = $('#searchInput');
  const searchResults = $('#searchResults');
  
  if (!searchInput) return;

  let debounceTimer;
  
  searchInput.addEventListener('input', (e) => {
    clearTimeout(debounceTimer);
    const query = e.target.value.trim();
    
    if (query.length < 2) {
      if (searchResults) searchResults.innerHTML = '';
      return;
    }

    debounceTimer = setTimeout(() => {
      performSearch(query);
    }, 300);
  });
}

/**
 * Perform search
 */
async function performSearch(query) {
  const searchResults = $('#searchResults');
  if (!searchResults) return;

  // Search markets
  const results = state.markets?.filter(m => 
    m.question?.toLowerCase().includes(query.toLowerCase())
  ) || [];

  if (results.length === 0) {
    searchResults.innerHTML = '<div class="no-results">No markets found</div>';
    return;
  }

  searchResults.innerHTML = results.slice(0, 10).map(m => `
    <div class="search-result" data-market-id="${m.id}">
      <span class="result-question">${m.question}</span>
      <span class="result-region">${m.region}</span>
    </div>
  `).join('');

  // Click handlers
  $$('.search-result', searchResults).forEach(result => {
    result.addEventListener('click', () => {
      const marketId = result.dataset.marketId;
      selectMarket(marketId);
      searchResults.innerHTML = '';
      $('#searchInput').value = '';
    });
  });
}

/**
 * Handle auth button click
 */
export async function handleAuth() {
  if (state.user) {
    await signOutUser();
  } else {
    await signInWithGoogle();
  }
}

// Export for use in HTML
window.AIE = {
  initApp,
  handleAuth,
  navigateToRegion,
  selectMarket,
  api
};

export default { initApp, handleAuth };
