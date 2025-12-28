/**
 * Markers Hook (Editor)
 *
 * READ and WRITE to /features (the canonical data store)
 * Uses human-readable slug keys, NOT push() auto-IDs
 * Matches exact production schema
 */

import { useState, useEffect, useCallback } from 'react';
import { ref, onValue, set, remove } from 'firebase/database';
import { db, auth } from '../lib/firebase';
import type { MarkerFeature } from '../lib/utils';

// ─────────────────────────────────────────────
// SLUG GENERATION
// ─────────────────────────────────────────────
function generateSlug(title: string, region?: string): string {
  // Normalize: lowercase, replace spaces/special chars with underscores
  let slug = title
    .toLowerCase()
    .trim()
    // Remove emojis and special unicode
    .replace(/[\u{1F600}-\u{1F6FF}]/gu, '')
    .replace(/[\u{1F300}-\u{1F5FF}]/gu, '')
    .replace(/[\u{1F900}-\u{1F9FF}]/gu, '')
    .replace(/[\u{2600}-\u{26FF}]/gu, '')
    .replace(/[\u{2700}-\u{27BF}]/gu, '')
    // Replace hashtags, mentions, special chars
    .replace(/[#@]/g, '')
    // Replace spaces and punctuation with underscores
    .replace(/[\s\-–—]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    // Collapse multiple underscores
    .replace(/_+/g, '_')
    // Trim underscores from ends
    .replace(/^_+|_+$/g, '')
    // Truncate to reasonable length
    .slice(0, 80);

  // Add region prefix if provided
  if (region) {
    const regionSlug = region.toLowerCase().replace(/[^a-z]/g, '');
    slug = `${regionSlug}__${slug}`;
  }

  // Ensure we have something
  if (!slug) {
    slug = `event_${Date.now()}`;
  }

  return slug;
}

export function useMarkers() {
  const [features, setFeatures] = useState<MarkerFeature[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ─────────────────────────────────────────────
  // READ from /features
  // ─────────────────────────────────────────────
  useEffect(() => {
    const featuresRef = ref(db, 'features');

    const unsubscribe = onValue(
      featuresRef,
      (snapshot) => {
        const data = snapshot.val() || {};
        const parsed: MarkerFeature[] = [];

        console.log('[useMarkers] Received data, keys:', Object.keys(data).length);

        Object.entries(data).forEach(([id, raw]) => {
          const f = raw as any;

          // Support both formats: geometry.coordinates OR root lat/lng
          let lng: number | undefined;
          let lat: number | undefined;

          if (f.geometry?.coordinates) {
            [lng, lat] = f.geometry.coordinates;
          } else if (typeof f.lat === 'number' && typeof f.lng === 'number') {
            lat = f.lat;
            lng = f.lng;
          }

          if (typeof lng !== 'number' || typeof lat !== 'number') {
            console.log('[useMarkers] Skipping', id, '- no valid coordinates');
            return;
          }

          parsed.push({
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: [lng, lat],
            },
            properties: {
              id,
              title: f.properties?.title || 'Event',
              description: f.properties?.description,
              icon: f.properties?.image || 'marker',
              createdAt:
                f.properties?.createdAt ||
                f.properties?.timestamp ||
                f.updatedAt ||
                Date.now(),
              sourceUrl: f.properties?.sourceUrl,
              // Media fields
              mediaUrl: f.properties?.video,
              thumbnailUrl: f.properties?.image,
              videoExternal: f.properties?.videoExternal || false,
              tags: f.properties?.tags || [],
            },
          });
        });

        console.log('[useMarkers] Parsed features:', parsed.length);
        setFeatures(parsed);
        setLoading(false);
      },
      (err) => {
        console.error('[useMarkers] Subscription error:', err);
        setError('Failed to load markers');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // ─────────────────────────────────────────────
  // WRITE to /features (CANONICAL SCHEMA)
  // ─────────────────────────────────────────────
  const saveMarker = useCallback(
    async (
      marker: Omit<MarkerFeature['properties'], 'id'> & {
        id?: string;
        lat: number;
        lng: number;
      }
    ) => {
      const { 
        id, 
        lat, 
        lng, 
        title, 
        description, 
        sourceUrl, 
        mediaUrl,      // This is the video URL
        thumbnailUrl,  // This is the image URL
        videoExternal,
      } = marker;

      const now = Date.now();
      const userId = auth.currentUser?.uid || 'unknown';

      // Generate slug for new features, use existing id for updates
      const slug = id || generateSlug(title || 'event');

      // ═══════════════════════════════════════════════════════════
      // CANONICAL SCHEMA — DO NOT MODIFY
      // ═══════════════════════════════════════════════════════════
      const featureData = {
        createdBy: userId,

        lat,
        lng,

        geometry: {
          coordinates: [lng, lat],
        },

        properties: {
          createdAt: marker.createdAt || now,
          title: title || 'Event',
          description: description || null,
          sourceUrl: sourceUrl || null,

          image: thumbnailUrl || null,
          video: mediaUrl || null,
          videoExternal: videoExternal || false,
        },

        updatedAt: now,
      };

      console.log('[useMarkers] Saving to /features/' + slug, featureData);

      await set(ref(db, `features/${slug}`), featureData);
      return slug;
    },
    []
  );

  const deleteMarker = useCallback(async (id: string) => {
    console.log('[useMarkers] Deleting from /features:', id);
    await remove(ref(db, `features/${id}`));
  }, []);

  return {
    features,
    loading,
    error,
    saveMarker,
    deleteMarker,
  };
}