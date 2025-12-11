/**
 * Configuration Module
 * 
 * Centralized configuration for the AIE frontend.
 */

export const CONFIG = {
  // Firebase
  firebase: {
    apiKey: "AIzaSyC_p8nrELo3LWT7qj1sgLKWqasWj0vZ2BY",
    authDomain: "anrtestmap.firebaseapp.com",
    databaseURL: "https://anrtestmap-default-rtdb.firebaseio.com",
    projectId: "anrtestmap",
    storageBucket: "anrtestmap.firebasestorage.app",
    messagingSenderId: "477521563846",
    appId: "1:477521563846:web:d0c4d6d096e02669cfee1c"
  },

  // Map
  maptiler: {
    key: "tfPab5Yj3w7DadMPDfAj",
    lightStyle: "https://api.maptiler.com/maps/streets-v2/style.json",
    darkStyle: "https://api.maptiler.com/maps/dataviz-dark/style.json"
  },

  // API Base URL
  apiBase: "https://us-central1-anrtestmap.cloudfunctions.net",

  // Regions
  regions: [
    { id: 'ukraine', name: 'Ukraine', emoji: '🇺🇦', center: [31.1656, 48.3794], zoom: 6 },
    { id: 'israel', name: 'Israel', emoji: '🇮🇱', center: [34.8516, 31.0461], zoom: 8 },
    { id: 'gaza', name: 'Gaza', emoji: '🇵🇸', center: [34.4668, 31.3547], zoom: 10 },
    { id: 'iran', name: 'Iran', emoji: '🇮🇷', center: [53.6880, 32.4279], zoom: 5 },
    { id: 'china', name: 'China', emoji: '🇨🇳', center: [104.1954, 35.8617], zoom: 4 },
    { id: 'syria', name: 'Syria', emoji: '🇸🇾', center: [38.9968, 34.8021], zoom: 7 },
    { id: 'yemen', name: 'Yemen', emoji: '🇾🇪', center: [48.5164, 15.5527], zoom: 6 },
    { id: 'korea', name: 'Korea', emoji: '🇰🇷', center: [127.7669, 37.5665], zoom: 7 },
    { id: 'venezuela', name: 'Venezuela', emoji: '🇻🇪', center: [-66.5897, 6.4238], zoom: 6 },
    { id: 'global', name: 'Global', emoji: '🌍', center: [0, 20], zoom: 2 }
  ],

  // Icons
  icons: {
    explosion: "/icons/icons8-explosion-50.png",
    battle: "/icons/icons8-battle-50.png",
    missile: "/icons/icons8-missile-50.png",
    plane: "/icons/icons8-plane-50.png",
    ship: "/icons/icons8-battleship-50.png",
    tank: "/icons/icon-tanks.png",
    artillery: "/icons/icon-artillery.png",
    personnel: "/icons/icon-activePersonnel.png",
    nuclear: "/icons/icons8-atomic-bomb-50.png",
    chemical: "/icons/icons8-poison-50.png",
    terrorist: "/icons/icons8-terrorists-50.png",
    diplomatic: "/icons/icons8-visit-50.png",
    headline: "/icons/icons8-headline-50.png",
    polymarket: "/icons/polymarket.png"
  },

  // Thresholds
  thresholds: {
    highDivergence: 0.15,
    mediumDivergence: 0.08,
    highDisagreement: 0.15,
    mediumDisagreement: 0.08
  }
};

/**
 * Get region by ID
 */
export function getRegion(regionId) {
  return CONFIG.regions.find(r => r.id === regionId);
}

/**
 * Get map style URL based on dark mode
 */
export function getMapStyleUrl(isDark = false) {
  const base = isDark ? CONFIG.maptiler.darkStyle : CONFIG.maptiler.lightStyle;
  return `${base}?key=${CONFIG.maptiler.key}`;
}

/**
 * Get icon URL
 */
export function getIconUrl(iconName) {
  return CONFIG.icons[iconName] || CONFIG.icons.explosion;
}

export default CONFIG;
