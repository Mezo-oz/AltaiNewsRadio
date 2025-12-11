/**
 * Markets Component Module
 * 
 * Handles Polymarket markets display and interactions.
 */

import { subscribe, getData } from '../firebase/index.js';
import { api } from '../api/client.js';
import {
  formatProbability,
  formatDivergence,
  formatRelativeTime,
  getDivergenceColor,
  getConfidenceColor,
  getConfidenceLevel,
  drawSparkline,
  $,
  $$,
  createElement
} from '../utils/helpers.js';
import { CONFIG } from '../config/index.js';

// State
let currentRegion = null;
let currentMarket = null;
let markets = [];
let ensembleData = {};

// Event listeners
const marketListeners = {
  select: [],
  load: []
};

/**
 * Initialize markets component
 */
export function initMarkets(containerId, options = {}) {
  const container = $(containerId);
  if (!container) return;

  const { region = null } = options;
  currentRegion = region;

  // Subscribe to markets
  if (region) {
    subscribeToRegionMarkets(region);
  }

  // Subscribe to ensemble data
  subscribeToEnsemble();
}

/**
 * Subscribe to markets for a region
 */
function subscribeToRegionMarkets(region) {
  subscribe(`polymarketMarkets/${region}`, (data) => {
    if (data) {
      markets = Object.entries(data).map(([id, market]) => ({
        id,
        ...market,
        region
      }));
      marketListeners.load.forEach(cb => cb(markets));
      renderMarkets();
    }
  });
}

/**
 * Subscribe to ensemble predictions
 */
function subscribeToEnsemble() {
  subscribe('ensemble/predictions', (data) => {
    ensembleData = data || {};
    renderMarkets(); // Re-render with ensemble data
  });
}

/**
 * Register event listener
 */
export function onMarketEvent(event, callback) {
  if (marketListeners[event]) {
    marketListeners[event].push(callback);
  }
  return () => {
    const idx = marketListeners[event]?.indexOf(callback);
    if (idx > -1) marketListeners[event].splice(idx, 1);
  };
}

/**
 * Set current region
 */
export function setRegion(region) {
  currentRegion = region;
  if (region) {
    subscribeToRegionMarkets(region);
  }
}

/**
 * Get current market
 */
export function getCurrentMarket() {
  return currentMarket;
}

/**
 * Select a market
 */
export function selectMarket(marketId) {
  const market = markets.find(m => m.id === marketId);
  if (market) {
    currentMarket = market;
    marketListeners.select.forEach(cb => cb(market));
    highlightSelectedMarket(marketId);
  }
}

/**
 * Render markets list
 */
function renderMarkets() {
  const container = $('#marketsList');
  if (!container) return;

  // Sort by ensemble divergence if available
  const sortedMarkets = [...markets].sort((a, b) => {
    const aEnsemble = getEnsembleForMarket(a.id);
    const bEnsemble = getEnsembleForMarket(b.id);
    const aDivergence = Math.abs(aEnsemble?.divergence || 0);
    const bDivergence = Math.abs(bEnsemble?.divergence || 0);
    return bDivergence - aDivergence;
  });

  container.innerHTML = sortedMarkets.map(market => renderMarketCard(market)).join('');

  // Add click handlers
  $$('.market-card', container).forEach(card => {
    card.addEventListener('click', () => {
      const marketId = card.dataset.marketId;
      selectMarket(marketId);
    });
  });
}

/**
 * Get latest ensemble prediction for a market
 */
function getEnsembleForMarket(marketId) {
  const predictions = ensembleData[marketId];
  if (!predictions) return null;
  
  // Get most recent prediction
  const entries = Object.entries(predictions);
  if (entries.length === 0) return null;
  
  const sorted = entries.sort((a, b) => (b[1].timestamp || 0) - (a[1].timestamp || 0));
  return sorted[0][1];
}

/**
 * Render single market card
 */
function renderMarketCard(market) {
  const ensemble = getEnsembleForMarket(market.id);
  const polymarketProb = market.probability || 0;
  const ensembleProb = ensemble?.ensembleProbability || null;
  const divergence = ensemble?.divergence || 0;
  const disagreement = ensemble?.modelDisagreement || 0;
  const confidence = getConfidenceLevel(disagreement);

  const divColor = getDivergenceColor(divergence);
  const confColor = getConfidenceColor(confidence);

  // Build ensemble badge
  let ensembleBadge = '';
  if (ensemble) {
    const confSymbol = confidence === 'high' ? '✓' : confidence === 'medium' ? '~' : '⚠';
    ensembleBadge = `
      <div class="ensemble-badge" style="background: ${confColor}20; border-color: ${confColor}40">
        <span class="ensemble-icon">${confSymbol}</span>
        <span class="ensemble-label">${confidence}</span>
        <div class="ensemble-tooltip">
          <div class="tooltip-title">🤖 LLM Ensemble</div>
          ${renderEnsembleTooltip(ensemble)}
        </div>
      </div>
    `;
  }

  return `
    <div class="market-card ${currentMarket?.id === market.id ? 'selected' : ''}" 
         data-market-id="${market.id}">
      <div class="market-question">${market.question || 'Untitled Market'}</div>
      
      <div class="market-probabilities">
        <div class="prob-row">
          <span class="prob-label">Polymarket</span>
          <span class="prob-value">${formatProbability(polymarketProb)}</span>
        </div>
        ${ensembleProb !== null ? `
          <div class="prob-row">
            <span class="prob-label">AIE</span>
            <span class="prob-value">${formatProbability(ensembleProb)}</span>
          </div>
          <div class="prob-row divergence" style="color: ${divColor}">
            <span class="prob-label">Divergence</span>
            <span class="prob-value">${formatDivergence(divergence)}</span>
          </div>
        ` : ''}
      </div>

      ${ensembleBadge}
      
      <div class="market-meta">
        <span class="market-volume">Vol: ${formatVolume(market.volume)}</span>
        ${market.endDate ? `<span class="market-end">Ends: ${formatEndDate(market.endDate)}</span>` : ''}
      </div>
    </div>
  `;
}

/**
 * Render ensemble tooltip content
 */
function renderEnsembleTooltip(ensemble) {
  if (!ensemble?.models) return '';

  const models = [
    { key: 'llm_gpt4mini', name: 'GPT-4o-mini' },
    { key: 'llm_deepseek', name: 'DeepSeek' },
    { key: 'llm_haiku', name: 'Claude Haiku' }
  ];

  let html = '';
  
  for (const { key, name } of models) {
    const model = ensemble.models[key];
    if (model && model.probability !== null) {
      html += `
        <div class="tooltip-row">
          <span class="model-name">${name}</span>
          <span class="model-prob">${formatProbability(model.probability)}</span>
        </div>
      `;
    }
  }

  html += `
    <div class="tooltip-divider"></div>
    <div class="tooltip-row">
      <span class="model-name">Disagreement</span>
      <span class="model-prob">${(ensemble.modelDisagreement * 100).toFixed(1)}%</span>
    </div>
  `;

  return html;
}

/**
 * Highlight selected market
 */
function highlightSelectedMarket(marketId) {
  $$('.market-card').forEach(card => {
    card.classList.toggle('selected', card.dataset.marketId === marketId);
  });
}

/**
 * Format volume
 */
function formatVolume(volume) {
  if (!volume) return '$0';
  if (volume >= 1000000) return `$${(volume / 1000000).toFixed(1)}M`;
  if (volume >= 1000) return `$${(volume / 1000).toFixed(0)}K`;
  return `$${volume}`;
}

/**
 * Format end date
 */
function formatEndDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Load markets with divergence
 */
export async function loadDivergentMarkets(threshold = 0.1) {
  try {
    const data = await api.getMarketsWithDivergence(threshold);
    markets = data.markets || [];
    renderMarkets();
    return markets;
  } catch (error) {
    console.error('Failed to load divergent markets:', error);
    return [];
  }
}

/**
 * Get all markets
 */
export function getMarkets() {
  return markets;
}

/**
 * Filter markets
 */
export function filterMarkets(predicate) {
  return markets.filter(predicate);
}
