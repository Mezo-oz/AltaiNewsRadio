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
  videoExternal?: boolean;  // 🎬 True if video is external (>20MB, plays via Telegram embed)
  sourceUrl?: string;  // 🔗 Link to original source (Telegram, etc)
}

// Fallback test data if Firebase has no features
const TEST_FEATURES: MapFeature[] = [
  { id: 't1', lng: 30.52, lat: 50.45, title: 'Kyiv Activity', type: 'combat', description: 'Military activity reported' },
  { id: 't2', lng: 34.47, lat: 31.50, title: 'Gaza Event', type: 'combat', description: 'Conflict zone' },
  { id: 't3', lng: 35.21, lat: 31.77, title: 'Israel Border', type: 'news', description: 'Border incident' },
  { id: 't4', lng: 51.42, lat: 35.69, title: 'Tehran Report', type: 'diplomacy', description: 'Diplomatic talks' },
  { id: 't5', lng: 121.56, lat: 25.03, title: 'Taiwan Strait', type: 'naval', description: 'Naval movement' },
  { id: 't6', lng: 36.27, lat: 33.51, title: 'Damascus Update', type: 'news', description: 'News report' },
  { id: 't7', lng: 37.62, lat: 48.62, title: 'Donetsk Front', type: 'combat', description: 'Front line' },
  { id: 't8', lng: 39.00, lat: 47.23, title: 'Mariupol Area', type: 'drone', description: 'Drone activity' },
];

export function useFeatures() {
  const [features, setFeatures] = useState<MapFeature[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const featuresRef = ref(db, 'features');
    
    const unsubscribe = onValue(featuresRef, (snapshot) => {
      const data = snapshot.val();
      console.log('[useFeatures] Firebase data:', data ? Object.keys(data).length + ' items' : 'null');
      
      if (!data) {
        console.log('[useFeatures] No Firebase data, using test features');
        setFeatures(TEST_FEATURES);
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
          continue;
        }
        
        if (typeof lng !== 'number' || typeof lat !== 'number') continue;
        
        // Get icon URL from properties.image (your Firebase structure)
        // Media fields (Telegram / OSINT aware)
        const iconUrl =
          f.properties?.thumbnailUrl ||
          f.properties?.image ||
          f.properties?.style?.iconUrl ||
          '';

        const videoUrl =
          f.properties?.videoUrl ||
          f.properties?.video ||
          '';

        const videoExternal = Boolean(
          f.properties?.videoExternal ||
          f.properties?.externalVideo ||
          false
        );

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
          iconUrl: iconUrl || null,
          videoUrl: videoUrl || null,
          videoExternal: videoExternal || false,  // 🎬 Include external flag
          sourceUrl: sourceUrl || null  // 🔗 Include in feature
        });
      }
      
      console.log('[useFeatures] Parsed features:', parsed.length);
      
      // Use test data if no valid features parsed
      if (parsed.length === 0) {
        console.log('[useFeatures] No valid features parsed, using test data');
        setFeatures(TEST_FEATURES);
      } else {
        setFeatures(parsed);
      }
      setLoading(false);
    }, (error) => {
      console.error('[useFeatures] Firebase error:', error);
      setFeatures(TEST_FEATURES);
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