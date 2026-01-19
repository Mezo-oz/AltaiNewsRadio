/**
 * Markers Hook (Editor)
 *
 * READ and WRITE to /features (the canonical data store)
 * Uses human-readable slug keys, NOT push() auto-IDs
 * Matches exact production schema
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 STABILITY: MEDIA INGESTION DISABLED
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Telegram media (images/MP4s) is intentionally NOT ingested in V1.
 * This avoids CORS issues and broken interactions from cross-origin blocking.
 * 
 * Markers are text-only. Primary media remains at source (Telegram).
 * Media support may be reintroduced via backend proxy in a future phase.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { useState, useEffect, useCallback } from 'react';
import { ref, onValue, set, remove } from 'firebase/database';
import { db, auth } from '../lib/firebase';
import { MARKER_TTL_MS } from '../lib/config';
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

          // TTL check - skip expired markers
          const createdAt =
            f.properties?.createdAt ||
            f.properties?.timestamp ||
            f.updatedAt ||
            Date.now();
          const now = Date.now();
          if (now - createdAt > MARKER_TTL_MS) {
            console.log('[useMarkers] Skipping expired:', id, '- age:', Math.floor((now - createdAt) / (24 * 60 * 60 * 1000)), 'days');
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
              createdAt,
              sourceUrl: f.properties?.sourceUrl,
              // ═══════════════════════════════════════════════════════════
              // V1 STABILITY: Media fields intentionally set to null
              // Telegram media causes CORS blocking. Use sourceUrl instead.
              // ═══════════════════════════════════════════════════════════
              mediaUrl: null,           // ALWAYS null in V1
              thumbnailUrl: null,       // ALWAYS null in V1
              videoExternal: false,     // Unused in V1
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
        // V1: Media fields accepted but NOT stored
        // mediaUrl,      // Intentionally ignored
        // thumbnailUrl,  // Intentionally ignored
        // videoExternal, // Intentionally ignored
      } = marker;

      const now = Date.now();
      const userId = auth.currentUser?.uid || 'unknown';

      // Generate slug for new features, use existing id for updates
      const slug = id || generateSlug(title || 'event');

      // ═══════════════════════════════════════════════════════════
      // CANONICAL SCHEMA — V1 STABILITY VERSION
      // ═══════════════════════════════════════════════════════════
      // Media fields are intentionally set to null.
      // Telegram media causes CORS blocking in browsers.
      // Users should view media at source via sourceUrl.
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

          // V1 STABILITY: Media ALWAYS null
          image: null,          // ALWAYS null in V1
          video: null,          // ALWAYS null in V1
          videoExternal: false, // ALWAYS false in V1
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