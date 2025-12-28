/**
 * MapView Component
 * 
 * Wraps MapLibre GL and handles marker rendering with clustering.
 * Includes location search via MapTiler geocoding.
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import maplibregl from 'maplibre-gl';
import Supercluster from 'supercluster';
import { MAP_STYLE, MAPTILER_KEY } from '../lib/config';
import { getIconUrl, debounce, type MarkerFeature } from '../lib/utils';

interface MapViewProps {
  features: MarkerFeature[];
  onMarkerClick: (feature: MarkerFeature) => void;
  onMapClick: (lngLat: { lng: number; lat: number }) => void;
}

interface GeocodingResult {
  place_name: string;
  center: [number, number]; // [lng, lat]
}

export function MapView({ features, onMarkerClick, onMapClick }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const clusterIndexRef = useRef<Supercluster | null>(null);
  
  // Track map load state
  const [mapReady, setMapReady] = useState(false);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const [searching, setSearching] = useState(false);

  // Initialize map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: MAP_STYLE,
      center: [37.6, 48.5], // Ukraine default
      zoom: 6,
    });

    map.addControl(new maplibregl.NavigationControl(), 'top-right');

    map.on('click', (e) => {
      onMapClick({ lng: e.lngLat.lng, lat: e.lngLat.lat });
    });

    // Wait for map to fully load before allowing marker render
    map.on('load', () => {
      console.log('[MapView] Map loaded, ready to render markers');
      setMapReady(true);
    });

    mapRef.current = map;

    // Initialize cluster index
    clusterIndexRef.current = new Supercluster({
      radius: 60,
      maxZoom: 14,
    });

    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [onMapClick]);

  // ─────────────────────────────────────────────
  // LOCATION SEARCH (MapTiler Geocoding)
  // ─────────────────────────────────────────────
  const searchLocation = useCallback(
    debounce(async (query: string) => {
      if (!query.trim() || query.length < 2) {
        setSearchResults([]);
        return;
      }

      setSearching(true);
      try {
        const url = `https://api.maptiler.com/geocoding/${encodeURIComponent(query)}.json?key=${MAPTILER_KEY}&limit=5`;
        const response = await fetch(url);
        const data = await response.json();

        if (data.features) {
          setSearchResults(
            data.features.map((f: any) => ({
              place_name: f.place_name,
              center: f.center,
            }))
          );
        }
      } catch (err) {
        console.error('Geocoding error:', err);
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 300),
    []
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);
    searchLocation(query);
  };

  const handleSelectLocation = (result: GeocodingResult) => {
    const [lng, lat] = result.center;
    mapRef.current?.flyTo({ center: [lng, lat], zoom: 10 });
    setSearchQuery('');
    setSearchResults([]);
  };

  // Render markers
  const renderMarkers = useCallback(() => {
    const map = mapRef.current;
    const clusterIndex = clusterIndexRef.current;
    
    console.log('[MapView] renderMarkers:', {
      hasMap: !!map,
      mapLoaded: map?.loaded(),
      featuresCount: features.length,
    });
    
    if (!map || !clusterIndex) return;

    // Clear existing markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // Load features into cluster index
    clusterIndex.load(
      features.map((f) => ({
        type: 'Feature' as const,
        geometry: f.geometry,
        properties: f.properties,
      }))
    );

    // Get visible clusters
    const bounds = map.getBounds();
    const zoom = Math.floor(map.getZoom());

    const clusters = clusterIndex.getClusters(
      [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
      zoom
    );

    // Create markers
    clusters.forEach((cluster) => {
      const [lng, lat] = cluster.geometry.coordinates;
      const el = document.createElement('div');

      if (cluster.properties.cluster) {
        // Cluster marker
        const count = cluster.properties.point_count;
        el.className = 'cluster-marker';
        el.innerHTML = `<span>${count}</span>`;
        el.style.cssText = `
          width: ${30 + Math.min(count, 50)}px;
          height: ${30 + Math.min(count, 50)}px;
          background: rgba(0, 212, 255, 0.8);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          color: white;
          font-weight: bold;
          cursor: pointer;
          border: 2px solid white;
        `;

        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const expansionZoom = clusterIndex.getClusterExpansionZoom(
            cluster.properties.cluster_id
          );
          map.flyTo({ center: [lng, lat], zoom: expansionZoom });
        });
      } else {
        // Single marker
        const props = cluster.properties as MarkerFeature['properties'];
        const iconUrl = getIconUrl(props.icon);

        el.className = 'marker';
        el.style.cssText = `
          width: 32px;
          height: 32px;
          background: url('${iconUrl}') center/contain no-repeat;
          cursor: pointer;
          filter: drop-shadow(0 2px 4px rgba(0,0,0,0.5));
        `;

        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const feature = features.find((f) => f.properties.id === props.id);
          if (feature) onMarkerClick(feature);
        });
      }

      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([lng, lat])
        .addTo(map);

      markersRef.current.push(marker);
    });
    
    console.log('[MapView] Rendered', markersRef.current.length, 'markers/clusters');
  }, [features, onMarkerClick]);

  // Re-render on features change or map move (only when map is ready)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    renderMarkers();

    const handleMove = () => renderMarkers();
    map.on('moveend', handleMove);

    return () => {
      map.off('moveend', handleMove);
    };
  }, [renderMarkers, mapReady]);

  // Fly to location (exposed for parent components)
  const flyTo = useCallback((lng: number, lat: number, zoom = 12) => {
    mapRef.current?.flyTo({ center: [lng, lat], zoom });
  }, []);

  return (
    <div className="map-container">
      {/* Search Bar */}
      <div className="map-search">
        <input
          type="text"
          value={searchQuery}
          onChange={handleSearchChange}
          placeholder="🔍 Search location..."
          className="map-search-input"
        />
        {searchResults.length > 0 && (
          <div className="map-search-results">
            {searchResults.map((result, i) => (
              <button
                key={i}
                className="map-search-result"
                onClick={() => handleSelectLocation(result)}
              >
                {result.place_name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div ref={containerRef} className="map" />
      <div className="map-stats">
        {features.length} markers
      </div>
    </div>
  );
}
