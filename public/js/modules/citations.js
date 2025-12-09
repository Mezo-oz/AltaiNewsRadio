/**
 * Citations Module
 * Handles source citations, popups, and formatting
 */

import { sourceNameMap } from './config.js';

let currentCitations = [];

/**
 * Format reasoning text with clickable citations
 */
export function formatReasoningWithCitations(reasoning, citations) {
  if (!reasoning) return reasoning;
  
  currentCitations = citations || [];
  
  // Remove time references like "(1 day ago, Source 2)"
  reasoning = reasoning.replace(/\((\d+\s+(?:day|hour|week|month)s?\s+ago,\s+)?Source\s+(\d+)\)/gi, '(Source $2)');
  
  reasoning = reasoning.replace(/\((\d+\s+(?:day|hour|week|month)s?\s+ago,\s+)?Source\s+(\d+)(?:,\s*Source\s+(\d+))*\)/gi, (match) => {
    const sourceNums = match.match(/Source\s+(\d+)/gi);
    if (!sourceNums) return match;
    return `(${sourceNums.join(', ')})`;
  });
  
  // Replace with source names (or hide if unknown)
  return reasoning.replace(/\(Source\s+(\d+)(?:,\s*Source\s+(\d+))*\)/gi, (match, ...nums) => {
    const sourceNums = nums.filter(n => n !== undefined && !isNaN(parseInt(n)));
    
    const sourceNames = sourceNums.map(num => {
      const citation = currentCitations.find(c => c.number === parseInt(num));
      
      if (!citation) return null;
      
      const headline = (citation.headline || '').toLowerCase();
      const snippet = (citation.snippet || '').toLowerCase();
      const combined = headline + ' ' + snippet;
      
      // Check for known sources
      for (const [key, name] of Object.entries(sourceNameMap)) {
        if (combined.includes(key)) {
          return name;
        }
      }
      
      // Unknown source - don't show generic "Source X"
      return null;
    }).filter(Boolean);
    
    if (sourceNames.length === 0) {
      return ''; // Remove unknown sources entirely
    }
    
    // Make clickable
    const clickableSources = sourceNums.map(num => {
      const citation = currentCitations.find(c => c.number === parseInt(num));
      if (!citation) return null;
      
      const headline = (citation.headline || '').toLowerCase();
      const snippet = (citation.snippet || '').toLowerCase();
      const combined = headline + ' ' + snippet;
      
      let sourceName = null;
      for (const [key, name] of Object.entries(sourceNameMap)) {
        if (combined.includes(key)) {
          sourceName = name;
          break;
        }
      }
      
      if (!sourceName) return null;
      
      return `<a href="#" class="citation-link" onclick="window.showCitationPopup(${num}); return false;">${sourceName}</a>`;
    }).filter(Boolean);
    
    if (clickableSources.length === 0) return '';
    return `(${clickableSources.join(', ')})`;
  });
}

/**
 * Show citation popup
 */
export function showCitationPopup(sourceNum) {
  const citation = currentCitations.find(c => c.number === sourceNum);
  if (!citation) return;
  
  // Remove existing popup
  closeCitationPopup();
  
  const popup = document.createElement('div');
  popup.id = 'citationPopup';
  popup.className = 'citation-popup';
  
  const age = formatCitationAge(citation.timestamp);
  const headline = citation.headline || 'Intel Report';
  const snippet = citation.snippet || '';
  const hasLocation = citation.lat && citation.lng;
  
  popup.innerHTML = `
    <div class="citation-popup-header">
      <span class="citation-source">Source ${sourceNum}</span>
      <button class="citation-close" onclick="window.closeCitationPopup()">&times;</button>
    </div>
    <div class="citation-headline">${headline}</div>
    <div class="citation-snippet">${snippet}</div>
    <div class="citation-meta">
      <span class="citation-age">${age}</span>
      ${hasLocation ? `
        <button class="citation-locate" onclick="window.jumpToMapLocation(${citation.lat}, ${citation.lng}, '${headline.replace(/'/g, "\\'")}')">
          📍 Show on map
        </button>
      ` : ''}
    </div>
  `;
  
  document.body.appendChild(popup);
  
  // Position near cursor or center
  setTimeout(() => popup.classList.add('visible'), 10);
}

/**
 * Close citation popup
 */
export function closeCitationPopup() {
  const existing = document.getElementById('citationPopup');
  if (existing) existing.remove();
}

/**
 * Format citation age
 */
export function formatCitationAge(timestamp) {
  if (!timestamp) return '';
  
  const now = Date.now();
  const diff = now - timestamp;
  
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

/**
 * Get current citations
 */
export function getCurrentCitations() {
  return currentCitations;
}

/**
 * Set current citations
 */
export function setCurrentCitations(citations) {
  currentCitations = citations || [];
}

// Expose to window for onclick handlers
if (typeof window !== 'undefined') {
  window.showCitationPopup = showCitationPopup;
  window.closeCitationPopup = closeCitationPopup;
}
