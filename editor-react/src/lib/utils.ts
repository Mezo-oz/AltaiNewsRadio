/**
 * Utility Functions
 */

import { ICON_PATHS, FALLBACK_ICON } from './config';

// ═══════════════════════════════════════════════════════════════
// TIME FORMATTING
// ═══════════════════════════════════════════════════════════════
export function formatTimeAgo(timestamp: number): string {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ═══════════════════════════════════════════════════════════════
// ICON LOADING
// ═══════════════════════════════════════════════════════════════
const iconUrlCache: Record<string, string> = {};

export async function preloadIcons(): Promise<void> {
  const uniquePaths = [...new Set(Object.values(ICON_PATHS))];
  
  await Promise.all(
    uniquePaths.map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve(); // Don't fail on missing icons
          img.src = url;
        })
    )
  );
}

export function getIconUrl(iconName: string): string {
  if (iconUrlCache[iconName]) {
    return iconUrlCache[iconName];
  }
  const url = ICON_PATHS[iconName] || FALLBACK_ICON;
  iconUrlCache[iconName] = url;
  return url;
}

// ═══════════════════════════════════════════════════════════════
// DEBOUNCE
// ═══════════════════════════════════════════════════════════════
export function debounce<T extends (...args: unknown[]) => void>(
  fn: T,
  ms: number
): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout>;
  return (...args: Parameters<T>) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn(...args), ms);
  };
}

// ═══════════════════════════════════════════════════════════════
// GEOJSON HELPERS
// ═══════════════════════════════════════════════════════════════
export interface MarkerFeature {
  type: 'Feature';
  geometry: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };
  properties: {
    id: string;
    title: string;
    description?: string;
    tags: string[];
    icon: string;
    createdAt: number;
    sourceUrl?: string;
    // Media fields
    mediaUrl?: string;       // Video URL (inline or external)
    mediaType?: string;      // 'video' | 'image'
    thumbnailUrl?: string;   // Thumbnail/preview image
    videoExternal?: boolean; // True if video is >20MB (external link)
    // Legacy fields
    linkedOsint?: string[];
    polygonCoords?: [number, number][];
  };
}

export function featureToGeoJSON(features: MarkerFeature[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features,
  };
}
