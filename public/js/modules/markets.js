/**
 * Markets Module
 * Load, display, and manage prediction markets
 * Full version with voting, assessments, ensemble badges
 */

import { db, ref, get, isPremiumUser } from './firebase-init.js';
import { API_BASE } from './config.js';

// State
let currentRegionId = 'ukraine';
let selectedMarketSlug = null;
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

/**
 * Get current region
 */
export function getCurrentRegion() {
  return currentRegionId;
}

/**
 * Set current region
 */
export function setCurrentRegion(regionId) {
  currentRegionId = regionId;
}

/**
 * Get selected market
 */
export function getSelectedMarket() {
  return selectedMarketSlug;
}

/**
 * Load markets for a region - FULL VERSION
 */
export async function loadRegionMarkets(regionId) {
  const marketListEl = document.getElementById('marketList');
  if (!marketListEl) return;

  selectedMarketSlug = null;
  currentRegionId = regionId;

  const panel = document.getElementById("polymarketPanel");
  if (regionId.toLowerCase() === "ukraine") {
    panel?.classList.add("ukraine-intel");
  } else {
    panel?.classList.remove("ukraine-intel");
  }

  try {
    const snap = await get(ref(db, `polymarketMarkets/${regionId}`));
    const val = snap.val() || {};
    
    const allMarkets = Object.entries(val)
      .map(([marketId, m]) => ({ marketId, ...m }))
      .sort((a, b) => (b.volume || 0) - (a.volume || 0));
    
    window.currentRegionMarkets = allMarkets;
    
    const hiddenMarketsKey = `hiddenMarkets_${regionId}`;
    const hiddenMarkets = JSON.parse(localStorage.getItem(hiddenMarketsKey) || '[]');
    
    const visibleMarkets = allMarkets.filter(m => !hiddenMarkets.includes(m.slug));
    
    const FREE_LIMIT = 5;
    const isPremium = window.isPremiumUser || false;
    const marketLimit = isPremium ? visibleMarkets.length : FREE_LIMIT;
    const markets = visibleMarkets.slice(0, Math.min(marketLimit, 15));
    const lockedCount = isPremium ? 0 : Math.max(0, visibleMarkets.length - FREE_LIMIT);

    if (!markets.length) {
      marketListEl.innerHTML = "<li>No markets found for this region.</li>";
      return;
    }

    selectedMarketSlug = markets[0].slug;
    marketListEl.innerHTML = "";

    markets.forEach(market => {
      const li = document.createElement("li");
      li.classList.add("market-item");
      li.dataset.marketId = market.marketId;

      if (market.slug === selectedMarketSlug) {
        li.classList.add("polymarket-highlight");
      }

      const searchUrl = "https://polymarket.com/search?q=" + encodeURIComponent(market.question || "");

      const yes = market.outcomes?.[0]?.price ?? null;
      const no = market.outcomes?.[1]?.price ?? null;

      let yesPct = yes !== null ? Math.round(yes * 100) : 0;
      let noPct = no !== null ? Math.round(no * 100) : (100 - yesPct);
      if (yesPct + noPct > 100) noPct = 100 - yesPct;

      const saved = userVotes[market.slug] || null;

      li.innerHTML = `
        <div class="market-question">${market.question}</div>

        <div class="market-prob-row">
          <span class="market-prob-pill yes">YES ${yesPct}%</span>
          <span class="market-prob-pill no">NO ${noPct}%</span>
          <span class="market-prob-pill altai" id="altai-prob-${market.slug}">Altai —</span>
        </div>

        <div class="confidence-bar" style="height:8px; margin:8px 0;">
          <div class="confidence-yes-fill" style="width:${yesPct}%;"></div>
          <div class="confidence-no-fill" style="width:${noPct}%;"></div>
        </div>

        <div class="market-actions">
          <button class="market-action-btn assessment-btn" data-slug="${market.slug}">
            📊 Assessment
          </button>
          <button class="market-action-btn deep-btn" onclick="window.openDeepAnalysis('${regionId}', '${market.marketId}', \`${market.question?.replace(/`/g, "'")}\`)">
            🔬 Deep
          </button>
          <a href="${searchUrl}" target="_blank" class="market-action-btn polymarket-link">
            🔗 Polymarket
          </a>
          <div class="vote-bar" data-slug="${market.slug}" style="display:flex;gap:4px;">
            <div class="vote-btn vote-yes ${saved === 'yes' ? 'vote-yes-active' : ''}" style="padding:4px 10px;font-size:11px;">YES</div>
            <div class="vote-btn vote-no ${saved === 'no' ? 'vote-no-active' : ''}" style="padding:4px 10px;font-size:11px;">NO</div>
          </div>
        </div>

        <div class="inline-assessment" id="assessment-${market.slug}">
          <div class="assessment-header">
            <span>🧠 Altai Assessment</span>
            <span class="stance-badge neutral" id="stance-${market.slug}">—</span>
          </div>
          <div class="assessment-bluf" id="bluf-${market.slug}">Loading...</div>
          <div class="assessment-meta" id="meta-${market.slug}"></div>
        </div>
      `;

      // Assessment button toggle
      const assessmentBtn = li.querySelector(".assessment-btn");
      const assessmentPanel = li.querySelector(".inline-assessment");
      
      assessmentBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        
        const isOpen = assessmentPanel.classList.contains("open");
        
        document.querySelectorAll(".inline-assessment.open").forEach(el => {
          el.classList.remove("open");
        });
        document.querySelectorAll(".assessment-btn.active").forEach(el => {
          el.classList.remove("active");
        });
        
        if (!isOpen) {
          assessmentPanel.classList.add("open");
          assessmentBtn.classList.add("active");
          await loadInlineAssessment(regionId, market.slug);
        }
      });

      // YES/NO vote buttons
      const voteBar = li.querySelector(".vote-bar");
      const yesBtn = voteBar.querySelector(".vote-yes");
      const noBtn = voteBar.querySelector(".vote-no");

      yesBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (userVotes[market.slug] === "yes") {
          delete userVotes[market.slug];
          yesBtn.classList.remove("vote-yes-active");
        } else {
          userVotes[market.slug] = "yes";
          yesBtn.classList.add("vote-yes-active");
          noBtn.classList.remove("vote-no-active");
        }
        saveVotes();
      });

      noBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (userVotes[market.slug] === "no") {
          delete userVotes[market.slug];
          noBtn.classList.remove("vote-no-active");
        } else {
          userVotes[market.slug] = "no";
          noBtn.classList.add("vote-no-active");
          yesBtn.classList.remove("vote-yes-active");
        }
        saveVotes();
      });

      // Load Altai probability badge
      loadAltaiBadge(li, market, regionId, yesPct);

      // Make market item clickable
      li.style.cursor = "pointer";
      li.addEventListener("click", (e) => {
        if (e.target.closest(".market-action-btn") || 
            e.target.closest(".vote-btn") || 
            e.target.closest(".polymarket-link")) {
          return;
        }
        
        document.querySelectorAll("#marketList li").forEach(item => {
          item.classList.remove("polymarket-highlight");
        });
        
        li.classList.add("polymarket-highlight");
        selectedMarketSlug = market.slug;
      });

      marketListEl.appendChild(li);
    });

    // Locked markets indicator
    if (lockedCount > 0) {
      const lockedLi = document.createElement("li");
      lockedLi.classList.add("market-item", "locked-markets");
      lockedLi.style.cssText = `
        background: linear-gradient(135deg, rgba(139, 92, 246, 0.1) 0%, rgba(59, 130, 246, 0.1) 100%);
        border: 1px dashed rgba(139, 92, 246, 0.4);
        text-align: center;
        padding: 20px;
        cursor: pointer;
      `;
      lockedLi.innerHTML = `
        <div style="font-size: 24px; margin-bottom: 8px;">🔒</div>
        <div style="font-weight: 600; color: #a78bfa; margin-bottom: 4px;">
          ${lockedCount} More Markets Available
        </div>
        <div style="font-size: 12px; color: #94a3b8; margin-bottom: 12px;">
          Unlock all markets with Premium
        </div>
        <button class="subscribe-btn" onclick="window.showPaywall()" style="
          background: linear-gradient(135deg, #8b5cf6 0%, #3b82f6 100%);
          border: none;
          color: white;
          padding: 8px 16px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 13px;
        ">
          🚀 Upgrade to Premium
        </button>
      `;
      marketListEl.appendChild(lockedLi);
    }

  } catch (err) {
    marketListEl.innerHTML = `<li style="color:red;">Error loading markets: ${err.message}</li>`;
  }
}

/**
 * Load Altai probability badge with ensemble data
 */
async function loadAltaiBadge(li, market, regionId, yesPct) {
  try {
    const forecastSnap = await get(ref(db, `polymarketMarkets/${regionId}/${market.slug}/assessment`));
    const forecast = forecastSnap.val();
    
    const altaiBadge = li.querySelector(`#altai-prob-${market.slug}`);
    if (!altaiBadge) return;
    
    if (forecast && forecast.probability != null) {
      const altaiPct = Math.round(forecast.probability);
      const delta = altaiPct - yesPct;
      
      const prediction = altaiPct >= 50 ? "YES" : "NO";
      const displayPct = altaiPct >= 50 ? altaiPct : (100 - altaiPct);
      
      let deltaHTML = "";
      if (delta > 0) deltaHTML = " ↑";
      else if (delta < 0) deltaHTML = " ↓";
      
      let ensembleHTML = "";
      let llmBreakdownHTML = "";
      
      try {
        const ensembleSnap = await get(ref(db, `ensemble/predictions/${market.slug}`));
        const ensembleData = ensembleSnap.val();
        
        if (ensembleData) {
          const predictions = Object.values(ensembleData).sort((a, b) => b.timestamp - a.timestamp);
          const latest = predictions[0];
          
          if (latest && latest.models) {
            const llmProbs = Object.entries(latest.models)
              .filter(([k, v]) => k.startsWith('llm_') && v !== null)
              .map(([k, v]) => ({ name: k, prob: v }));
            
            if (llmProbs.length > 1) {
              const mean = llmProbs.reduce((s, m) => s + m.prob, 0) / llmProbs.length;
              const variance = llmProbs.reduce((s, m) => s + Math.pow(m.prob - mean, 2), 0) / llmProbs.length;
              const disagreement = Math.sqrt(variance);
              
              let confClass = 'ensemble-high';
              let confText = '✓ High';
              if (disagreement > 0.15) {
                confClass = 'ensemble-low';
                confText = '⚠ Low';
              } else if (disagreement > 0.08) {
                confClass = 'ensemble-medium';
                confText = '~ Med';
              }
              
              ensembleHTML = `<span class="ensemble-badge ${confClass}" title="LLM agreement level">${confText}</span>`;
              
              const llmNames = {
                'llm_gpt4mini': 'GPT-4o-mini',
                'llm_deepseek': 'DeepSeek',
                'llm_haiku': 'Claude Haiku'
              };
              
              llmBreakdownHTML = `
                <div class="llm-breakdown" id="llm-breakdown-${market.slug}">
                  <div style="font-weight: 600; margin-bottom: 8px; color: #a78bfa;">🤖 LLM Ensemble</div>
                  ${llmProbs.map(m => `
                    <div class="llm-row">
                      <span class="llm-name">${llmNames[m.name] || m.name}</span>
                      <span class="llm-prob">${Math.round(m.prob * 100)}%</span>
                    </div>
                  `).join('')}
                  <div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.1); color: #64748b; font-size: 10px;">
                    Disagreement: ${(disagreement * 100).toFixed(1)}%
                  </div>
                </div>
              `;
            }
          }
        }
      } catch (ensembleErr) {
        // Ensemble data optional
      }
      
      altaiBadge.innerHTML = `
        <span style="position: relative; display: inline-flex; align-items: center; gap: 4px;">
          Altai ${prediction} ${displayPct}%${deltaHTML}
          ${ensembleHTML}
          ${llmBreakdownHTML}
        </span>
      `;
      
      if (llmBreakdownHTML) {
        altaiBadge.style.cursor = 'pointer';
        altaiBadge.addEventListener('mouseenter', () => {
          const breakdown = document.getElementById(`llm-breakdown-${market.slug}`);
          if (breakdown) breakdown.classList.add('show');
        });
        altaiBadge.addEventListener('mouseleave', () => {
          const breakdown = document.getElementById(`llm-breakdown-${market.slug}`);
          if (breakdown) breakdown.classList.remove('show');
        });
      }
    }
  } catch (err) {
    console.error("Market data load error:", err);
  }
}

/**
 * Load inline assessment for a market
 */
async function loadInlineAssessment(regionId, slug) {
  const blufEl = document.getElementById(`bluf-${slug}`);
  const stanceEl = document.getElementById(`stance-${slug}`);
  const metaEl = document.getElementById(`meta-${slug}`);
  
  if (!blufEl) return;
  
  try {
    const snap = await get(ref(db, `polymarketMarkets/${regionId}/${slug}/deepAssessment`));
    let assessment = snap.val();
    
    if (!assessment) {
      const basicSnap = await get(ref(db, `polymarketMarkets/${regionId}/${slug}/assessment`));
      assessment = basicSnap.val();
    }
    
    if (assessment) {
      blufEl.textContent = assessment.bluf || assessment.reasoning || 'No analysis available.';
      
      if (stanceEl && assessment.stance) {
        stanceEl.textContent = assessment.stance.replace('_', ' ');
        stanceEl.className = `stance-badge ${assessment.stance.toLowerCase().replace('_', '-')}`;
      }
      
      if (metaEl) {
        const conf = assessment.confidence || 'N/A';
        const prob = assessment.probability || 'N/A';
        const time = assessment.timestamp ? new Date(assessment.timestamp).toLocaleDateString() : '';
        metaEl.innerHTML = `<span>Probability: ${prob}%</span> • <span>Confidence: ${conf}</span> ${time ? `• <span>${time}</span>` : ''}`;
      }
    } else {
      blufEl.textContent = 'No assessment available for this market.';
    }
  } catch (err) {
    blufEl.textContent = 'Error loading assessment.';
    console.error('Assessment load error:', err);
  }
}

/**
 * Open market management modal
 */
export function openMarketManagement() {
  const modal = document.getElementById('marketManagementModal');
  if (modal) modal.classList.add('active');
}

/**
 * Close market management modal
 */
export function closeMarketManagement() {
  const modal = document.getElementById('marketManagementModal');
  if (modal) modal.classList.remove('active');
}

// Expose to window
if (typeof window !== 'undefined') {
  window.openMarketManagement = openMarketManagement;
  window.closeMarketManagement = closeMarketManagement;
  window.loadRegionMarkets = loadRegionMarkets;
}
