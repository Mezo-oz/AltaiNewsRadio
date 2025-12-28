/**
 * Editor Configuration
 * 
 * All constants extracted from original index.html.
 * Single source of truth for event types, icons, and settings.
 */

// ═══════════════════════════════════════════════════════════════
// MAP CONFIG
// ═══════════════════════════════════════════════════════════════
export const MAPTILER_KEY = 'tfPab5Yj3w7DadMPDfAj';
export const MAP_STYLE = `https://api.maptiler.com/maps/dataviz-dark/style.json?key=${MAPTILER_KEY}`;
export const API_BASE = 'https://us-central1-anrtestmap.cloudfunctions.net';
export const MARKER_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// ═══════════════════════════════════════════════════════════════
// AUTH CONFIG
// ═══════════════════════════════════════════════════════════════
export const ALLOWED_EDITOR_UIDS = new Set([
  'AIERn6nzpiZxqjX1p5AkthG5vrB3',
]);

// ═══════════════════════════════════════════════════════════════
// EVENT CATEGORIES
// ═══════════════════════════════════════════════════════════════
export interface EventType {
  value: string;
  label: string;
  icon: string;
}

export interface EventCategory {
  label: string;
  events: EventType[];
}

export const EVENT_CATEGORIES: Record<string, EventCategory> = {
  military: {
    label: '⚔️ Military',
    events: [
      { value: 'airstrike', label: '✈️ Airstrike', icon: 'airplane' },
      { value: 'artillery', label: '💣 Artillery/Shelling', icon: 'explosion' },
      { value: 'missile_strike', label: '🚀 Missile Strike', icon: 'explosion' },
      { value: 'drone_strike', label: '🛸 Drone Strike', icon: 'airplane' },
      { value: 'ground_assault', label: '⚔️ Ground Assault', icon: 'crossed_swords' },
      { value: 'fighter_engagement', label: '🛩️ Fighter Engagement', icon: 'fighter' },
      { value: 'naval_action', label: '🚢 Naval Action', icon: 'marker' },
      { value: 'territory_captured', label: '🏴 Territory Captured', icon: 'marker' },
      { value: 'territory_lost', label: '🏳️ Territory Lost', icon: 'marker' },
      { value: 'equipment_destroyed', label: '🔥 Equipment Destroyed', icon: 'explosion' },
      { value: 'troop_movement', label: '👥 Troop Movement', icon: 'crossed_swords' },
    ],
  },
  news: {
    label: '📰 News & Reports',
    events: [
      { value: 'breaking_news', label: '🔴 Breaking News', icon: 'newspaper' },
      { value: 'official_statement', label: '📢 Official Statement', icon: 'newspaper' },
      { value: 'analysis', label: '📊 Analysis/Report', icon: 'newspaper' },
      { value: 'unverified_report', label: '❓ Unverified Report', icon: 'caution' },
      { value: 'osint_report', label: '🛰️ OSINT Report', icon: 'newspaper' },
    ],
  },
  markets: {
    label: '📈 Markets & Predictions',
    events: [
      { value: 'market_movement', label: '📊 Market Movement', icon: 'polymarket' },
      { value: 'prediction_update', label: '🎯 Prediction Update', icon: 'polymarket' },
      { value: 'market_resolution', label: '✅ Market Resolved', icon: 'polymarket' },
      { value: 'divergence_alert', label: '⚠️ Divergence Alert', icon: 'polymarket' },
    ],
  },
  humanitarian: {
    label: '🏥 Humanitarian',
    events: [
      { value: 'civilian_casualties', label: '👥 Civilian Casualties', icon: 'death' },
      { value: 'military_casualties', label: '⚔️ Military Casualties', icon: 'death' },
      { value: 'evacuation', label: '🚗 Evacuation', icon: 'marker' },
      { value: 'aid_delivery', label: '📦 Aid Delivery', icon: 'marker' },
      { value: 'refugee_movement', label: '🏃 Refugee Movement', icon: 'marker' },
    ],
  },
  infrastructure: {
    label: '🏗️ Infrastructure',
    events: [
      { value: 'power_infrastructure', label: '⚡ Power Infrastructure', icon: 'explosion' },
      { value: 'bridge', label: '🌉 Bridge', icon: 'explosion' },
      { value: 'road_rail', label: '🛤️ Road/Rail', icon: 'marker' },
      { value: 'airport', label: '🛫 Airport', icon: 'airplane' },
      { value: 'industrial', label: '🏭 Industrial Facility', icon: 'explosion' },
    ],
  },
  other: {
    label: '📌 Other',
    events: [
      { value: 'warning', label: '⚠️ Warning/Alert', icon: 'caution' },
      { value: 'diplomatic', label: '🤝 Diplomatic Event', icon: 'marker' },
      { value: 'protest', label: '✊ Protest/Rally', icon: 'marker' },
      { value: 'cyber_attack', label: '💻 Cyber Attack', icon: 'caution' },
      { value: 'misc', label: '📌 Miscellaneous', icon: 'marker' },
    ],
  },
};

// ═══════════════════════════════════════════════════════════════
// ICON PATHS
// ═══════════════════════════════════════════════════════════════
const storageBase = 'https://firebasestorage.googleapis.com/v0/b/anrtestmap.firebasestorage.app/o/icons%2F';

export const ICON_PATHS: Record<string, string> = {
  airplane: `${storageBase}airplane.png?alt=media`,
  fighter: `${storageBase}icon-fighters-50.png?alt=media`,
  caution: `${storageBase}caution.png?alt=media`,
  crossed_swords: `${storageBase}crossed_swords.png?alt=media`,
  battle: `${storageBase}crossed_swords.png?alt=media`,
  death: `${storageBase}death.png?alt=media`,
  explosion: `${storageBase}explosion.png?alt=media`,
  marker: `${storageBase}marker.png?alt=media`,
  newspaper: `${storageBase}newspaper.png?alt=media`,
  headline: `${storageBase}newspaper.png?alt=media`,
  missile: `${storageBase}explosion.png?alt=media`,
  drone: `${storageBase}airplane.png?alt=media`,
  artillery: `${storageBase}explosion.png?alt=media`,
  airstrike: `${storageBase}airplane.png?alt=media`,
  ground_assault: `${storageBase}crossed_swords.png?alt=media`,
  naval: `${storageBase}crossed_swords.png?alt=media`,
  territory: `${storageBase}marker.png?alt=media`,
  troops: `${storageBase}crossed_swords.png?alt=media`,
  casualties: `${storageBase}death.png?alt=media`,
  civilians: `${storageBase}death.png?alt=media`,
  warning: `${storageBase}caution.png?alt=media`,
  news: `${storageBase}newspaper.png?alt=media`,
  report: `${storageBase}newspaper.png?alt=media`,
  pin: `${storageBase}marker.png?alt=media`,
  misc: `${storageBase}marker.png?alt=media`,
  polymarket: `${storageBase}polymarket.png?alt=media`,
  tank: `${storageBase}crossed_swords.png?alt=media`,
};

export const FALLBACK_ICON = 'data:image/svg+xml,' + encodeURIComponent(`
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#ff6b6b">
    <circle cx="12" cy="12" r="10"/>
  </svg>
`);

// ═══════════════════════════════════════════════════════════════
// FILTER DEFAULTS
// ═══════════════════════════════════════════════════════════════
export interface Filters {
  timeRange: 'all' | '24h' | '7d' | '30d';
  categories: string[];
  severity: string[];
  verification: string[];
}

export const DEFAULT_FILTERS: Filters = {
  timeRange: 'all',
  categories: [],
  severity: [],
  verification: [],
};
