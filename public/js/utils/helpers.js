/**
 * Utilities Module
 * 
 * Common helper functions used across the frontend.
 */

import { CONFIG } from '../config/index.js';

// ============================================================
// FORMATTING
// ============================================================

/**
 * Format probability as percentage
 */
export function formatProbability(prob, decimals = 0) {
  if (prob === null || prob === undefined) return 'N/A';
  const pct = prob <= 1 ? prob * 100 : prob;
  return `${pct.toFixed(decimals)}%`;
}

/**
 * Format divergence with arrow
 */
export function formatDivergence(divergence) {
  if (divergence === null || divergence === undefined) return '';
  const arrow = divergence > 0 ? '↑' : divergence < 0 ? '↓' : '';
  const pct = Math.abs(divergence * 100).toFixed(1);
  return `${arrow}${pct}%`;
}

/**
 * Format timestamp as relative time
 */
export function formatRelativeTime(timestamp) {
  if (!timestamp) return 'Unknown';
  
  const now = Date.now();
  const diff = now - timestamp;
  
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(days / 30);

  if (months > 0) return `${months}mo ago`;
  if (weeks > 0) return `${weeks}w ago`;
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'just now';
}

/**
 * Format date for display
 */
export function formatDate(timestamp) {
  if (!timestamp) return 'Unknown';
  return new Date(timestamp).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
}

/**
 * Format date and time
 */
export function formatDateTime(timestamp) {
  if (!timestamp) return 'Unknown';
  return new Date(timestamp).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Format number with K/M suffix
 */
export function formatNumber(num) {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toString();
}

/**
 * Format currency
 */
export function formatCurrency(amount, currency = 'USD') {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency
  }).format(amount);
}

// ============================================================
// COLORS
// ============================================================

/**
 * Get color for probability (red to green gradient)
 */
export function getProbabilityColor(prob) {
  const p = prob <= 1 ? prob : prob / 100;
  const r = Math.round(255 * (1 - p));
  const g = Math.round(255 * p);
  return `rgb(${r}, ${g}, 100)`;
}

/**
 * Get color for confidence level
 */
export function getConfidenceColor(confidence) {
  const colors = {
    high: '#2ecc71',
    medium: '#f1c40f',
    low: '#e74c3c'
  };
  return colors[confidence] || colors.medium;
}

/**
 * Get color for divergence
 */
export function getDivergenceColor(divergence) {
  const abs = Math.abs(divergence);
  if (abs > CONFIG.thresholds.highDivergence) return '#e74c3c';
  if (abs > CONFIG.thresholds.mediumDivergence) return '#f1c40f';
  return '#2ecc71';
}

/**
 * Get confidence level from model disagreement
 */
export function getConfidenceLevel(disagreement) {
  if (disagreement > CONFIG.thresholds.highDisagreement) return 'low';
  if (disagreement > CONFIG.thresholds.mediumDisagreement) return 'medium';
  return 'high';
}

// ============================================================
// DOM HELPERS
// ============================================================

/**
 * Query selector shorthand
 */
export function $(selector, parent = document) {
  return parent.querySelector(selector);
}

/**
 * Query selector all shorthand
 */
export function $$(selector, parent = document) {
  return Array.from(parent.querySelectorAll(selector));
}

/**
 * Create element with attributes
 */
export function createElement(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  
  Object.entries(attrs).forEach(([key, value]) => {
    if (key === 'className') {
      el.className = value;
    } else if (key === 'style' && typeof value === 'object') {
      Object.assign(el.style, value);
    } else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'innerHTML') {
      el.innerHTML = value;
    } else if (key === 'textContent') {
      el.textContent = value;
    } else {
      el.setAttribute(key, value);
    }
  });

  children.forEach(child => {
    if (typeof child === 'string') {
      el.appendChild(document.createTextNode(child));
    } else if (child instanceof Node) {
      el.appendChild(child);
    }
  });

  return el;
}

/**
 * Show element
 */
export function show(el) {
  if (typeof el === 'string') el = $(el);
  if (el) el.style.display = '';
}

/**
 * Hide element
 */
export function hide(el) {
  if (typeof el === 'string') el = $(el);
  if (el) el.style.display = 'none';
}

/**
 * Toggle element visibility
 */
export function toggle(el, visible) {
  if (typeof el === 'string') el = $(el);
  if (el) el.style.display = visible ? '' : 'none';
}

// ============================================================
// DATA HELPERS
// ============================================================

/**
 * Debounce function
 */
export function debounce(fn, delay) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Throttle function
 */
export function throttle(fn, limit) {
  let inThrottle;
  return (...args) => {
    if (!inThrottle) {
      fn(...args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

/**
 * Deep clone object
 */
export function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Group array by key
 */
export function groupBy(array, key) {
  return array.reduce((groups, item) => {
    const value = typeof key === 'function' ? key(item) : item[key];
    groups[value] = groups[value] || [];
    groups[value].push(item);
    return groups;
  }, {});
}

/**
 * Sort array by key
 */
export function sortBy(array, key, desc = false) {
  return [...array].sort((a, b) => {
    const aVal = typeof key === 'function' ? key(a) : a[key];
    const bVal = typeof key === 'function' ? key(b) : b[key];
    const cmp = aVal > bVal ? 1 : aVal < bVal ? -1 : 0;
    return desc ? -cmp : cmp;
  });
}

// ============================================================
// STORAGE
// ============================================================

/**
 * Safe localStorage get
 */
export function getStorage(key, defaultValue = null) {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch {
    return defaultValue;
  }
}

/**
 * Safe localStorage set
 */
export function setStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove from localStorage
 */
export function removeStorage(key) {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

// ============================================================
// SPARKLINES
// ============================================================

/**
 * Draw sparkline SVG
 */
export function drawSparkline(values, options = {}) {
  const {
    width = 100,
    height = 28,
    strokeColor = '#4ab3ff',
    fillColor = 'rgba(74, 179, 255, 0.1)',
    strokeWidth = 1.5,
    showDots = false,
    dots = []
  } = options;

  if (!values || values.length < 2) {
    return `<svg width="${width}" height="${height}"></svg>`;
  }

  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  
  const norm = values.map(v => height - 4 - ((v - min) / range) * (height - 8));
  const step = width / (values.length - 1);
  const points = norm.map((y, i) => `${i * step},${y}`).join(' ');

  let dotsSvg = '';
  for (const dot of dots) {
    const x = dot.index * step;
    const y = norm[dot.index];
    const color = dot.color || '#ffd54f';
    dotsSvg += `<circle cx="${x}" cy="${y}" r="3" fill="${color}" />`;
  }

  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="sparkFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.3"/>
          <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <polygon 
        points="0,${height} ${points} ${width},${height}" 
        fill="url(#sparkFill)" 
      />
      <polyline 
        points="${points}" 
        fill="none" 
        stroke="${strokeColor}" 
        stroke-width="${strokeWidth}" 
        stroke-linecap="round" 
        stroke-linejoin="round"
      />
      ${dotsSvg}
    </svg>
  `;
}

// ============================================================
// MISC
// ============================================================

/**
 * Copy text to clipboard
 */
export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    return true;
  }
}

/**
 * Generate unique ID
 */
export function generateId() {
  return `id_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Sleep for ms
 */
export function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Check if dark mode is enabled
 */
export function isDarkMode() {
  return document.body.classList.contains('dark-mode');
}

/**
 * Toggle dark mode
 */
export function toggleDarkMode() {
  document.body.classList.toggle('dark-mode');
  const isDark = isDarkMode();
  setStorage('darkMode', isDark);
  return isDark;
}

/**
 * Initialize dark mode from storage
 */
export function initDarkMode() {
  const savedDark = getStorage('darkMode');
  if (savedDark === true) {
    document.body.classList.add('dark-mode');
  } else if (savedDark === null) {
    // Check system preference
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      document.body.classList.add('dark-mode');
    }
  }
}
