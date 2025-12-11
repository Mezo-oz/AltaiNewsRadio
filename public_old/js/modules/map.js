/**
 * Map Module
 * MapLibre GL initialization and marker management
 */

import { LIGHT_STYLE, DARK_STYLE, regionCoords, eventIcons } from './config.js';

let map = null;
let markers = {};
let activePopup = null;

/**
 * Get current map style URL based on theme
 */
export function getMapStyleUrl() {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? DARK_STYLE : LIGHT_STYLE;
}

/**
 * Create marker element
 */
export function createMarkerElement(iconUrl) {
  const el = document.createElement('div');
  el.className = 'map-marker';
  el.style.backgroundImage = `url('${iconUrl}')`;
  el.style.width = '32px';
  el.style.height = '32px';
  el.style.backgroundSize = 'contain';
  el.style.cursor = 'pointer';
  return el;
}

/**
 * Initialize map
 */
export function initMap(containerId = 'map') {
  if (map) return map;
  
  map = new maplibregl.Map({
    container: containerId,
    style: getMapStyleUrl(),
    center: [regionCoords.ukraine.lng, regionCoords.ukraine.lat],
    zoom: regionCoords.ukraine.zoom,
    attributionControl: false
  });
  
  // Add navigation controls
  map.addControl(new maplibregl.NavigationControl(), 'top-right');
  
  // Add scale
  map.addControl(new maplibregl.ScaleControl({
    maxWidth: 100,
    unit: 'metric'
  }), 'bottom-left');
  
  return map;
}

/**
 * Get map instance
 */
export function getMap() {
  return map;
}

/**
 * Fly to region
 */
export function flyToRegion(regionId) {
  if (!map) return;
  
  const coords = regionCoords[regionId];
  if (!coords) return;
  
  map.flyTo({
    center: [coords.lng, coords.lat],
    zoom: coords.zoom,
    duration: 1500
  });
}

/**
 * Jump to specific location
 */
export function jumpToMapLocation(lat, lng, title) {
  if (!map) return;
  
  map.flyTo({
    center: [lng, lat],
    zoom: 10,
    duration: 1000
  });
  
  // Close any existing popup
  if (activePopup) {
    activePopup.remove();
    activePopup = null;
  }
  
  // Show temporary marker
  if (title) {
    activePopup = new maplibregl.Popup({ closeOnClick: true })
      .setLngLat([lng, lat])
      .setHTML(`<div class="map-popup-title">${title}</div>`)
      .addTo(map);
  }
}

/**
 * Render markers on map
 */
export function renderMarkers(data, onMarkerClick) {
  if (!map || !data) return;
  
  // Clear existing markers
  Object.values(markers).forEach(m => m.remove());
  markers = {};
  
  // Add new markers
  Object.entries(data).forEach(([id, feature]) => {
    if (!feature.lat || !feature.lng) return;
    
    const iconUrl = eventIcons[feature.type] || eventIcons.default;
    const el = createMarkerElement(iconUrl);
    
    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([feature.lng, feature.lat])
      .addTo(map);
    
    // Add popup
    const popup = new maplibregl.Popup({ offset: 25, closeButton: false })
      .setHTML(`
        <div class="map-popup">
          <div class="map-popup-title">${feature.title || 'Event'}</div>
          <div class="map-popup-date">${formatDate(feature.timestamp)}</div>
          ${feature.description ? `<div class="map-popup-desc">${feature.description}</div>` : ''}
        </div>
      `);
    
    marker.setPopup(popup);
    
    // Click handler
    if (onMarkerClick) {
      el.addEventListener('click', () => onMarkerClick(id, feature));
    }
    
    markers[id] = marker;
  });
  
  return markers;
}

/**
 * Update legend with event counts
 */
export function updateLegend(data) {
  const legendEl = document.getElementById('legend');
  if (!legendEl || !data) return;
  
  const counts = {};
  Object.values(data).forEach(f => {
    const type = f.type || 'other';
    counts[type] = (counts[type] || 0) + 1;
  });
  
  const legendContent = legendEl.querySelector('.legend-content');
  if (legendContent) {
    legendContent.innerHTML = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([type, count]) => `
        <div class="legend-item">
          <img src="${eventIcons[type] || eventIcons.default}" alt="${type}" width="20" height="20">
          <span class="legend-label">${type}</span>
          <span class="legend-count">${count}</span>
        </div>
      `).join('');
  }
}

/**
 * Update news ticker
 */
export function updateTicker(data) {
  const tickerEl = document.getElementById('newsTicker');
  if (!tickerEl || !data) return;
  
  const events = Object.values(data)
    .filter(f => f.title && f.timestamp)
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
    .slice(0, 10);
  
  const tickerContent = tickerEl.querySelector('.ticker-content');
  if (tickerContent) {
    tickerContent.innerHTML = events.map(e => `
      <span class="ticker-item">
        <span class="ticker-time">${formatDate(e.timestamp)}</span>
        ${e.title}
      </span>
    `).join(' • ');
  }
}

/**
 * Format date for display
 */
function formatDate(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now - date;
  
  if (diff < 3600000) {
    return `${Math.floor(diff / 60000)}m ago`;
  } else if (diff < 86400000) {
    return `${Math.floor(diff / 3600000)}h ago`;
  } else {
    return date.toLocaleDateString();
  }
}

// Expose to window for onclick handlers
if (typeof window !== 'undefined') {
  window.jumpToMapLocation = jumpToMapLocation;
}
