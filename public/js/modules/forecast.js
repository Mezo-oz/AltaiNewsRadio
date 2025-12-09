/**
 * Forecast Module
 * Deep assessments, forecasts, and analysis display
 */

import { db, ref, get } from './firebase-init.js';
import { API_BASE } from './config.js';
import { formatReasoningWithCitations, setCurrentCitations } from './citations.js';
import { drawSparkline, drawComparisonChart } from './charts.js';

// State
let currentTimestampData = null;

/**
 * Get current timestamp data
 */
export function getCurrentTimestamp() {
  return currentTimestampData;
}

/**
 * Load region forecast overview
 */
export async function loadRegionForecast(regionId, containerEl) {
  if (!containerEl) {
    containerEl = document.getElementById('forecastContainer');
  }
  if (!containerEl) return;
  
  containerEl.innerHTML = '<div class="loading">Loading forecast...</div>';
  
  try {
    const snap = await get(ref(db, `polymarketMarkets/${regionId}`));
    const markets = snap.val() || {};
    
    const marketList = Object.entries(markets)
      .map(([id, m]) => ({ id, ...m }))
      .filter(m => m.deepAssessment)
      .sort((a, b) => (b.deepAssessment?.timestamp || 0) - (a.deepAssessment?.timestamp || 0))
      .slice(0, 5);
    
    if (marketList.length === 0) {
      containerEl.innerHTML = '<div class="no-forecast">No forecasts available yet</div>';
      return;
    }
    
    containerEl.innerHTML = marketList.map(m => renderForecastCard(m, regionId)).join('');
    
  } catch (error) {
    console.error('Error loading forecast:', error);
    containerEl.innerHTML = '<div class="error">Failed to load forecast</div>';
  }
}

/**
 * Render forecast card
 */
function renderForecastCard(market, regionId) {
  const deep = market.deepAssessment;
  if (!deep) return '';
  
  const prob = deep.probability || 50;
  const polyProb = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
  const divergence = prob - polyProb;
  
  return `
    <div class="forecast-card" onclick="window.openDeepAnalysis('${regionId}', '${market.id}', '${(market.question || '').replace(/'/g, "\\'")}')">
      <div class="forecast-question">${market.question || market.title}</div>
      <div class="forecast-probs">
        <span class="aie-prob">${prob}%</span>
        <span class="divergence" style="color: ${divergence > 5 ? '#4ade80' : divergence < -5 ? '#f87171' : '#94a3b8'}">
          ${divergence > 0 ? '+' : ''}${divergence}pp
        </span>
      </div>
      <div class="forecast-bluf">${(deep.bluf || '').substring(0, 150)}...</div>
      <div class="forecast-meta">
        <span class="confidence">${deep.confidence || 'N/A'}</span>
        <span class="timestamp">${formatTimeAgo(deep.timestamp)}</span>
      </div>
    </div>
  `;
}

/**
 * Load market-specific forecast/assessment
 */
export async function loadMarketForecast(regionId, marketSlug, containerEl) {
  if (!containerEl) {
    containerEl = document.getElementById('marketForecast');
  }
  if (!containerEl) return;
  
  containerEl.innerHTML = '<div class="loading">Loading assessment...</div>';
  
  try {
    const snap = await get(ref(db, `polymarketMarkets/${regionId}/${marketSlug}`));
    const market = snap.val();
    
    if (!market) {
      containerEl.innerHTML = '<div class="error">Market not found</div>';
      return;
    }
    
    const deep = market.deepAssessment;
    if (!deep) {
      containerEl.innerHTML = `
        <div class="no-assessment">
          <p>No deep assessment available yet</p>
          <button onclick="window.requestDeepAssessment('${regionId}', '${marketSlug}')">
            🔬 Request Deep Analysis
          </button>
        </div>
      `;
      return;
    }
    
    containerEl.innerHTML = renderFullAssessment(market, deep, regionId);
    
  } catch (error) {
    console.error('Error loading market forecast:', error);
    containerEl.innerHTML = '<div class="error">Failed to load assessment</div>';
  }
}

/**
 * Render full assessment display
 */
function renderFullAssessment(market, deep, regionId) {
  const prob = deep.probability || 50;
  const polyProb = Math.round((market.outcomes?.[0]?.price || 0.5) * 100);
  const divergence = prob - polyProb;
  const sign = divergence > 0 ? '+' : '';
  
  // Store citations for popup
  if (deep.citations) {
    setCurrentCitations(deep.citations);
  }
  
  // Format reasoning with citations
  const formattedBluf = formatReasoningWithCitations(deep.bluf || '', deep.citations);
  
  return `
    <div class="assessment-full">
      <!-- Probability Header -->
      <div class="assessment-probs">
        <div class="prob-box aie">
          <div class="prob-value">${prob}%</div>
          <div class="prob-label">AIE Assessment</div>
        </div>
        <div class="prob-box poly">
          <div class="prob-value">${polyProb}%</div>
          <div class="prob-label">Polymarket</div>
        </div>
        <div class="prob-box" style="color: ${divergence > 5 ? '#4ade80' : divergence < -5 ? '#f87171' : '#fbbf24'}">
          <div class="prob-value">${sign}${divergence}pp</div>
          <div class="prob-label">Divergence</div>
        </div>
        <div class="prob-box">
          <div class="prob-value">${deep.confidence || 'N/A'}</div>
          <div class="prob-label">Confidence</div>
        </div>
      </div>
      
      <!-- ASCII Visualization if available -->
      ${deep.ascii?.compact ? `
        <div class="ascii-viz">
          <pre>${deep.ascii.compact}</pre>
        </div>
      ` : ''}
      
      <!-- BLUF -->
      <div class="assessment-section">
        <h4>📋 Bottom Line</h4>
        <p>${formattedBluf}</p>
      </div>
      
      <!-- Key Evidence -->
      ${deep.keyEvidence?.length ? `
        <div class="assessment-section">
          <h4>🔍 Key Evidence</h4>
          <ul>
            ${deep.keyEvidence.map(e => `<li>${e}</li>`).join('')}
          </ul>
        </div>
      ` : ''}
      
      <!-- Drivers -->
      ${deep.drivers?.length ? `
        <div class="assessment-section">
          <h4>🎯 Key Drivers</h4>
          <ul>
            ${deep.drivers.map(d => `<li>${d}</li>`).join('')}
          </ul>
        </div>
      ` : ''}
      
      <!-- Risks -->
      ${deep.risks?.length ? `
        <div class="assessment-section">
          <h4>⚠️ Risks</h4>
          <ul>
            ${deep.risks.map(r => `<li>${r}</li>`).join('')}
          </ul>
        </div>
      ` : ''}
      
      <!-- Alternative Scenarios -->
      ${deep.alternativeScenarios?.length ? `
        <div class="assessment-section">
          <h4>📊 Scenarios</h4>
          <div class="scenarios-grid">
            ${deep.alternativeScenarios.map(s => `
              <div class="scenario-card">
                <div class="scenario-header">
                  <span class="scenario-name">${s.scenario}</span>
                  <span class="scenario-prob">${s.probability}</span>
                </div>
                ${s.triggers?.length ? `
                  <ul class="scenario-triggers">
                    ${s.triggers.map(t => `<li>${t}</li>`).join('')}
                  </ul>
                ` : ''}
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
      
      <!-- Timeline -->
      ${deep.timeline ? `
        <div class="assessment-section">
          <h4>⏱️ Timeline</h4>
          <p>${deep.timeline}</p>
        </div>
      ` : ''}
      
      <!-- Indicators to Watch -->
      ${deep.indicatorsToWatch?.length ? `
        <div class="assessment-section">
          <h4>👁️ Watch List</h4>
          <ul>
            ${deep.indicatorsToWatch.map(i => `<li>${i}</li>`).join('')}
          </ul>
        </div>
      ` : ''}
      
      <!-- Meta -->
      <div class="assessment-meta">
        <span>Generated: ${new Date(deep.timestamp).toLocaleString()}</span>
        <span>Model: ${deep.model || 'GPT-4o'}</span>
        ${createBlockchainBadgeHTML(deep.timestamp)}
      </div>
    </div>
  `;
}

/**
 * Open deep analysis modal
 */
export async function openDeepAnalysis(regionId, marketId, question) {
  const modal = document.getElementById('deepModalOverlay');
  const questionEl = document.getElementById('deepModalQuestion');
  const bodyEl = document.getElementById('deepModalBody');
  
  if (!modal || !bodyEl) return;
  
  modal.classList.add('active');
  if (questionEl) questionEl.textContent = question || 'Loading...';
  
  // Show loading
  bodyEl.innerHTML = `
    <div class="deep-loading">
      <div class="deep-loading-spinner"></div>
      <p>Loading assessment...</p>
    </div>
  `;
  
  try {
    // Try to load existing assessment
    const snap = await get(ref(db, `polymarketMarkets/${regionId}/${marketId}/deepAssessment`));
    const deep = snap.val();
    
    if (deep) {
      renderDeepModalContent(bodyEl, deep, regionId, marketId);
    } else {
      // No existing assessment - offer to generate
      bodyEl.innerHTML = `
        <div class="no-assessment">
          <p>No deep assessment available yet.</p>
          <button class="generate-btn" onclick="window.requestDeepAssessment('${regionId}', '${marketId}')">
            🔬 Generate Deep Analysis
          </button>
          <p class="generate-note">This may take 30-60 seconds</p>
        </div>
      `;
    }
    
  } catch (error) {
    console.error('Error loading deep analysis:', error);
    bodyEl.innerHTML = '<div class="error">Failed to load assessment</div>';
  }
}

/**
 * Render deep modal content
 */
function renderDeepModalContent(container, deep, regionId, marketId) {
  const prob = deep.probability || 50;
  
  container.innerHTML = `
    <div class="deep-content">
      <div class="deep-prob-display">
        <span class="prob-large">${prob}%</span>
        <span class="confidence-badge ${deep.confidence?.toLowerCase()}">${deep.confidence || 'N/A'}</span>
      </div>
      
      ${deep.ascii?.dashboard ? `
        <div class="ascii-dashboard">
          <pre>${deep.ascii.dashboard}</pre>
        </div>
      ` : ''}
      
      <div class="deep-section">
        <h4>Bottom Line</h4>
        <p>${deep.bluf || 'No summary available'}</p>
      </div>
      
      ${deep.keyEvidence?.length ? `
        <div class="deep-section">
          <h4>Key Evidence</h4>
          <ul>${deep.keyEvidence.map(e => `<li>${e}</li>`).join('')}</ul>
        </div>
      ` : ''}
      
      ${deep.drivers?.length ? `
        <div class="deep-section">
          <h4>Key Drivers</h4>
          <ul>${deep.drivers.map(d => `<li>${d}</li>`).join('')}</ul>
        </div>
      ` : ''}
      
      <div class="deep-meta">
        Generated: ${new Date(deep.timestamp).toLocaleString()} | 
        Model: ${deep.model || 'GPT-4o'}
      </div>
    </div>
  `;
}

/**
 * Request new deep assessment
 */
export async function requestDeepAssessment(regionId, marketId) {
  const bodyEl = document.getElementById('deepModalBody');
  if (!bodyEl) return;
  
  bodyEl.innerHTML = `
    <div class="deep-loading">
      <div class="deep-loading-spinner"></div>
      <p>🧠 Generating Deep Analysis</p>
      <p class="loading-note">This may take 30-60 seconds...</p>
    </div>
  `;
  
  try {
    const response = await fetch(`${API_BASE}/getDeepAssessment?region=${regionId}&marketId=${marketId}&force=true`);
    const data = await response.json();
    
    if (data.deepAssessment) {
      renderDeepModalContent(bodyEl, data.deepAssessment, regionId, marketId);
    } else {
      throw new Error(data.error || 'Failed to generate assessment');
    }
    
  } catch (error) {
    console.error('Error generating assessment:', error);
    bodyEl.innerHTML = `
      <div class="error">
        <p>Failed to generate assessment</p>
        <p class="error-detail">${error.message}</p>
        <button onclick="window.requestDeepAssessment('${regionId}', '${marketId}')">Try Again</button>
      </div>
    `;
  }
}

/**
 * Create blockchain verification badge HTML
 */
export function createBlockchainBadgeHTML(timestamp) {
  if (!timestamp) {
    return `<span class="blockchain-badge none" onclick="window.showVerificationModal()">
      <span class="badge-icon">🔗</span> Not Verified
    </span>`;
  }
  
  // For now, show as pending (actual verification would need OTS data)
  return `<span class="blockchain-badge pending" onclick="window.showVerificationModal()">
    <span class="badge-icon">⏳</span> Pending Verification
  </span>`;
}

/**
 * Show verification modal
 */
export function showVerificationModal() {
  const modal = document.getElementById('verificationModal');
  const title = document.getElementById('verificationTitle');
  const body = document.getElementById('verificationBody');
  
  if (!modal) return;
  
  const ts = currentTimestampData;
  
  if (!ts) {
    if (title) title.textContent = '🔗 Not Verified';
    if (body) body.innerHTML = `
      <p style="color: #94a3b8; margin: 20px 0;">This assessment has not been timestamped to the blockchain yet.</p>
      <p style="color: #64748b; font-size: 12px;">Timestamping provides cryptographic proof that the assessment existed at a specific time and has not been modified.</p>
    `;
  } else {
    const isConfirmed = ts.status === 'confirmed';
    if (title) title.innerHTML = isConfirmed ? '₿ Blockchain Verified' : '⏳ Pending Verification';
    if (body) body.innerHTML = `
      <div class="verification-status ${ts.status}">
        <span>${isConfirmed ? '✓' : '⏳'}</span>
        <span>${isConfirmed 
          ? 'This assessment is cryptographically anchored to the Bitcoin blockchain' 
          : 'Awaiting Bitcoin block confirmation (typically 1-2 hours)'
        }</span>
      </div>
      <div class="verification-row">
        <span class="verification-label">Hash</span>
        <span class="verification-value">${ts.hash || 'N/A'}</span>
      </div>
    `;
  }
  
  modal.classList.add('active');
}

/**
 * Format time ago
 */
function formatTimeAgo(timestamp) {
  if (!timestamp) return '';
  const diff = Date.now() - timestamp;
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

// Expose to window for onclick handlers
if (typeof window !== 'undefined') {
  window.openDeepAnalysis = openDeepAnalysis;
  window.requestDeepAssessment = requestDeepAssessment;
  window.showVerificationModal = showVerificationModal;
}
