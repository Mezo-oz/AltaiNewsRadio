import { useState, useEffect } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../lib/firebase';
import { EventType } from '../lib/config';

export interface MapFeature {
  id: string;
  lng: number;
  lat: number;
  title: string;
  description?: string;
  type: EventType;
  timestamp?: number;
  iconUrl?: string;
  videoUrl?: string;
  videoExternal?: boolean;  // True if video is external (>20MB, plays via Telegram embed)
  sourceUrl?: string;  // Link to original source (Telegram, etc)
}

// ═══════════════════════════════════════════════════════════════
// 🔒 v1 FIX: Removed TEST_FEATURES fallback
// Map now only shows markers from Firebase (map editor)
// No more hardcoded "Mariupol Area", "Kyiv Activity", etc.
// ═══════════════════════════════════════════════════════════════

export function useFeatures() {
  const [features, setFeatures] = useState<MapFeature[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // ═══════════════════════════════════════════════════════════════
    // 🔒 v1 FIX: Read from 'features' path (where map editor saves)
    // ═══════════════════════════════════════════════════════════════
    const featuresRef = ref(db, 'features');
    
    const unsubscribe = onValue(featuresRef, (snapshot) => {
      const data = snapshot.val();
      console.log('[useFeatures] Firebase features data:', data ? Object.keys(data).length + ' items' : 'null/empty');
      
      if (!data) {
        // No features in database - show empty map (no fallback)
        console.log('[useFeatures] No features in Firebase, showing empty map');
        setFeatures([]);
        setLoading(false);
        return;
      }

      const parsed: MapFeature[] = [];
      
      for (const [id, item] of Object.entries(data)) {
        const f = item as any;
        
        // Support both geometry.coordinates and direct lat/lng
        let lng: number, lat: number;
        if (f.geometry?.coordinates) {
          [lng, lat] = f.geometry.coordinates;
        } else if (typeof f.lat === 'number' && typeof f.lng === 'number') {
          lat = f.lat;
          lng = f.lng;
        } else {
          console.log('[useFeatures] Skipping feature without coordinates:', id);
          continue;
        }
        
        if (typeof lng !== 'number' || typeof lat !== 'number') continue;
        
        // Get icon URL from properties.image (your Firebase structure)
        const iconUrl = f.properties?.image || f.properties?.style?.iconUrl || '';
        const rawVideoUrl = f.properties?.video || '';
        const videoExternal =
          f.properties?.videoExternal === true ||
          rawVideoUrl.includes('t.me') ||
          rawVideoUrl.includes('telegram');
        const sourceUrl = f.properties?.sourceUrl || '';
        const type = getEventType(iconUrl);
        
        parsed.push({
          id,
          lng,
          lat,
          title: f.properties?.title || f.title || 'Event',
          description: f.properties?.description || f.description,
          type,
          timestamp: f.properties?.timestamp || f.properties?.createdAt || f.timestamp,
          iconUrl: iconUrl || undefined,
          videoUrl: rawVideoUrl || undefined,
          videoExternal,
          sourceUrl: sourceUrl || undefined
        });
      }
      
      console.log('[useFeatures] Parsed', parsed.length, 'valid features from Firebase');
      setFeatures(parsed);
      setLoading(false);
    }, (error) => {
      console.error('[useFeatures] Firebase error:', error);
      // On error, show empty map (no fallback test data)
      setFeatures([]);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const counts = features.reduce((acc, f) => {
    acc[f.type] = (acc[f.type] || 0) + 1;
    return acc;
  }, {} as Record<EventType, number>);

  return { features, loading, counts, total: features.length };
}

function getEventType(iconUrl: string): EventType {
  const lower = (iconUrl || '').toLowerCase();
  if (lower.includes('explosion') || lower.includes('battle') || lower.includes('combat')) return 'combat';
  if (lower.includes('drone') || lower.includes('artillery')) return 'drone';
  if (lower.includes('headline') || lower.includes('news') || lower.includes('alert')) return 'news';
  if (lower.includes('visit') || lower.includes('diplomatic')) return 'diplomacy';
  if (lower.includes('ship') || lower.includes('naval')) return 'naval';
  return 'combat';
}