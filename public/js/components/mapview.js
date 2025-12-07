/**
 * Map Component Module
 * 
 * Handles MapLibre GL initialization and marker management.
 */

const maplibregl = window.maplibregl;
import { CONFIG, getMapStyleUrl, getIconUrl } from '../config/index.js';
import { subscribe } from '../firebase/index.js';

// Map instance
let map = null;
let markers = {};
let activePopup = null;

// Event listeners
const mapListeners = {
  markerClick: [],
  mapClick: [],
  ready: []
};

/**
 * Initialize map
 */
export function initMap(containerId, options = {}) {
  const {
    center = [0, 20],
    zoom = 2,
    region = null
  } = options;

  // Get region-specific center if provided
  let mapCenter = center;
  let mapZoom = zoom;
  
  if (region) {
    const regionConfig = CONFIG.regions.find(r => r.id === region);
    if (regionConfig) {
      mapCenter = regionConfig.center;
      mapZoom = regionConfig.zoom;
    }
  }

  // Initialize MapLibre
  map = new maplibregl.Map({
    container: containerId,
    style: getMapStyleUrl(document.body.classList.contains('dark-mode')),
    center: mapCenter,
    zoom: mapZoom,
    attributionControl: false
  });

  // Add controls
  map.addControl(new maplibregl.NavigationControl(), 'top-right');
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

  // Map ready event
  map.on('load', () => {
    mapListeners.ready.forEach(cb => cb(map));
  });

  // Subscribe to features
  subscribeToFeatures();

  return map;
}

/**
 * Get map instance
 */
export function getMap() {
  return map;
}

/**
 * Subscribe to map events
 */
export function onMapEvent(event, callback) {
  if (mapListeners[event]) {
    mapListeners[event].push(callback);
  }
  return () => {
    const idx = mapListeners[event]?.indexOf(callback);
    if (idx > -1) mapListeners[event].splice(idx, 1);
  };
}

/**
 * Subscribe to Firebase features
 */
function subscribeToFeatures() {
  subscribe('features', (data) => {
    if (data) {
      renderMarkers(data);
    }
  });
}

/**
 * Render markers on map
 */
function renderMarkers(data) {
  if (!map) return;

  // Clear existing markers
  Object.values(markers).forEach(m => m.marker?.remove());
  markers = {};

  // Add new markers
  for (const [id, item] of Object.entries(data)) {
    if (!item?.geometry?.coordinates) continue;

    const [lng, lat] = item.geometry.coordinates;
    const iconName = item.properties?.style?.iconUrl || 'explosion';
    const iconUrl = getIconUrl(iconName);

    // Create marker element
    const el = document.createElement('div');
    el.className = 'map-marker';
    el.style.backgroundImage = `url(${iconUrl})`;
    el.style.width = '32px';
    el.style.height = '32px';
    el.style.backgroundSize = 'contain';
    el.style.backgroundRepeat = 'no-repeat';
    el.style.cursor = 'pointer';

    // Create popup
    const popup = new maplibregl.Popup({
      offset: 25,
      closeButton: true,
      closeOnClick: false,
      maxWidth: '300px'
    }).setHTML(createPopupHtml(item));

    // Create marker
    const marker = new maplibregl.Marker({ element: el })
      .setLngLat([lng, lat])
      .setPopup(popup)
      .addTo(map);

    // Click handler
    el.addEventListener('click', () => {
      if (activePopup && activePopup !== popup) {
        activePopup.remove();
      }
      activePopup = popup;
      mapListeners.markerClick.forEach(cb => cb(id, item));
    });

    markers[id] = { marker, data: item };
  }
}

/**
 * Create popup HTML
 */
function createPopupHtml(item) {
  const title = item.properties?.title || 'Untitled';
  const desc = item.properties?.description || '';
  const image = item.properties?.image;
  
  let html = '<div class="marker-popup">';
  
  if (image) {
    html += `<img src="${image}" alt="${title}" class="popup-image" />`;
  }
  
  html += `<h3 class="popup-title">${title}</h3>`;
  
  if (desc) {
    html += `<p class="popup-desc">${desc}</p>`;
  }
  
  html += '</div>';
  
  return html;
}

/**
 * Fly to location
 */
export function flyTo(lng, lat, zoom = 12) {
  if (!map) return;
  
  map.flyTo({
    center: [lng, lat],
    zoom,
    duration: 1500
  });
}

/**
 * Fly to region
 */
export function flyToRegion(regionId) {
  const region = CONFIG.regions.find(r => r.id === regionId);
  if (region && map) {
    map.flyTo({
      center: region.center,
      zoom: region.zoom,
      duration: 1500
    });
  }
}

/**
 * Highlight marker temporarily
 */
export function highlightMarker(markerId, duration = 3000) {
  const entry = markers[markerId];
  if (!entry) return;

  const el = entry.marker.getElement();
  el.classList.add('marker-highlight');
  
  setTimeout(() => {
    el.classList.remove('marker-highlight');
  }, duration);
}

/**
 * Update map style (light/dark)
 */
export function updateMapStyle(isDark) {
  if (!map) return;
  map.setStyle(getMapStyleUrl(isDark));
}

/**
 * Get marker by ID
 */
export function getMarker(markerId) {
  return markers[markerId];
}

/**
 * Get all markers
 */
export function getAllMarkers() {
  return markers;
}

/**
 * Close active popup
 */
export function closeActivePopup() {
  if (activePopup) {
    activePopup.remove();
    activePopup = null;
  }
}

export { maplibregl };
