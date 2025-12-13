export const MAPTILER_KEY = "tfPab5Yj3w7DadMPDfAj";
export const DARK_STYLE = `https://api.maptiler.com/maps/dataviz-dark/style.json?key=${MAPTILER_KEY}`;

export const REGIONS = [
  { id: 'ukraine', name: 'Ukraine', displayName: 'Eastern Europe', color: '#ef4444', center: [35.5, 48.5] as [number, number], zoom: 5.5 },
  { id: 'gaza', name: 'Gaza', displayName: 'Gaza', color: '#f97316', center: [34.4, 31.42] as [number, number], zoom: 10.5 },
  { id: 'israel', name: 'Israel', displayName: 'Israel', color: '#eab308', center: [34.8, 31.5] as [number, number], zoom: 7.5 },
  { id: 'iran', name: 'Iran', displayName: 'Iran', color: '#f97316', center: [53.5, 32.5] as [number, number], zoom: 5 },
  { id: 'china', name: 'China/Taiwan', displayName: 'East Asia', color: '#eab308', center: [121, 24.5] as [number, number], zoom: 6 },
  { id: 'syria', name: 'Syria', displayName: 'Syria', color: '#f97316', center: [38.5, 35] as [number, number], zoom: 6.5 },
  { id: 'yemen', name: 'Yemen', displayName: 'Yemen', color: '#f97316', center: [47.5, 15.5] as [number, number], zoom: 5.5 },
  { id: 'southkorea', name: 'S. Korea', displayName: 'S. Korea', color: '#3b82f6', center: [127, 37.5] as [number, number], zoom: 6.5 },
  { id: 'india', name: 'India/Pak', displayName: 'South Asia', color: '#22c55e', center: [75, 30] as [number, number], zoom: 5 }
] as const;

export type RegionId = typeof REGIONS[number]['id'];

export const EVENT_TYPES = {
  combat: { label: 'Combat/Strike', color: '#ef4444' },
  drone: { label: 'Drone/Artillery', color: '#f97316' },
  news: { label: 'News/Alert', color: '#eab308' },
  diplomacy: { label: 'Diplomacy', color: '#22c55e' },
  naval: { label: 'Naval', color: '#3b82f6' }
} as const;

export type EventType = keyof typeof EVENT_TYPES;
