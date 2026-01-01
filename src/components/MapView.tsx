import { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import { Search, X, MapPin } from 'lucide-react';
import { EVENT_TYPES } from '../lib/config';
import { MapFeature } from '../hooks/useFeatures';

const MAPTILER_KEY = "tfPab5Yj3w7DadMPDfAj";
const DARK_STYLE = `https://api.maptiler.com/maps/dataviz-dark/style.json?key=${MAPTILER_KEY}`;

// Default view - world centered
const DEFAULT_CENTER: [number, number] = [30, 30];
const DEFAULT_ZOOM = 2.5;

interface GeocodingResult {
  id: string;
  place_name: string;
  center: [number, number];
  place_type: string[];
}

interface MapViewProps {
  features: MapFeature[];
  featureCount: number;
}

export function MapView({ features, featureCount }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeocodingResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Geocoding search
  const searchLocation = useCallback(async (query: string) => {
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const response = await fetch(
        `https://api.maptiler.com/geocoding/${encodeURIComponent(query)}.json?key=${MAPTILER_KEY}&limit=5`
      );
      const data = await response.json();
      
      if (data.features) {
        setSearchResults(data.features.map((f: any) => ({
          id: f.id,
          place_name: f.place_name,
          center: f.center,
          place_type: f.place_type || []
        })));
      }
    } catch (error) {
      console.error('[MapView] Geocoding error:', error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  }, []);

  // Debounced search
  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setShowResults(true);
    
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }
    
    searchTimeoutRef.current = setTimeout(() => {
      searchLocation(value);
    }, 300);
  };

  // Select location and fly to it
  const handleSelectLocation = (result: GeocodingResult) => {
    if (!mapRef.current) return;
    
    setSelectedLocation(result.place_name);
    setSearchQuery(result.place_name);
    setShowResults(false);
    
    // Determine zoom based on place type
    let zoom = 10;
    if (result.place_type.includes('country')) zoom = 5;
    else if (result.place_type.includes('region') || result.place_type.includes('state')) zoom = 7;
    else if (result.place_type.includes('city') || result.place_type.includes('place')) zoom = 10;
    else if (result.place_type.includes('address') || result.place_type.includes('poi')) zoom = 14;
    
    mapRef.current.flyTo({
      center: result.center,
      zoom,
      duration: 1500
    });
  };

  // Clear search
  const handleClearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setSelectedLocation(null);
    setShowResults(false);
  };

  // Initialize map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: DARK_STYLE,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      attributionControl: false
    });

    map.addControl(
      new maplibregl.NavigationControl({ showCompass: false }),
      'bottom-right'
    );

    map.on('load', () => {
      console.log('[MapView] Map loaded');
      
      // Change water to dark grey
      const style = map.getStyle();
      if (style?.layers) {
        style.layers.forEach(layer => {
          if (layer.id.toLowerCase().includes('water')) {
            try {
              if (layer.type === 'fill') {
                map.setPaintProperty(layer.id, 'fill-color', '#0a0e1a');
              }
            } catch (e) {}
          }
        });
      }

      // Add source for markers
      map.addSource('events', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] }
      });

      // Heatmap layer - visible at all zoom levels, fades when zoomed in
      map.addLayer({
        id: 'events-heat',
        type: 'heatmap',
        source: 'events',
        maxzoom: 12,
        paint: {
          'heatmap-weight': 1,
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 1, 9, 3],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 20, 5, 40, 9, 60],
          'heatmap-opacity': ['interpolate', ['linear'], ['zoom'], 7, 0.9, 12, 0],
          'heatmap-color': [
            'interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(0,0,0,0)',
            0.2, 'rgba(59,130,246,0.4)',
            0.4, 'rgba(234,179,8,0.6)',
            0.6, 'rgba(249,115,22,0.8)',
            1, 'rgba(239,68,68,1)'
          ]
        }
      });

      // Glow layer
      map.addLayer({
        id: 'events-glow',
        type: 'circle',
        source: 'events',
        minzoom: 5,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 20, 8, 30, 12, 40],
          'circle-color': ['get', 'color'],
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0, 6, 0.25],
          'circle-blur': 1
        }
      });

      // Circle markers - visible when zoomed in
      map.addLayer({
        id: 'events-markers',
        type: 'circle',
        source: 'events',
        minzoom: 6,
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 6, 8, 10, 12, 14],
          'circle-color': ['get', 'color'],
          'circle-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0, 7, 1],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff'
        }
      });

      console.log('[MapView] Added all layers');

      // Click handler - show popup with video or image
      map.on('click', 'events-markers', (e) => {
        if (!e.features?.length) return;
        const feature = e.features[0];
        const coords = (feature.geometry as any).coordinates.slice();
        const props = feature.properties || {};

        // Build media HTML - handle external videos differently
        let mediaHtml = '';
        if (props.videoUrl && props.videoExternal === 'true') {
          const thumbUrl = props.iconUrl || '';
          mediaHtml = `
            <div style="position:relative;cursor:pointer;border-radius:4px;overflow:hidden;margin-bottom:8px;" onclick="window.open('${props.videoUrl}', '_blank')">
              <img src="${thumbUrl}" style="width:100%;max-width:280px;display:block;filter:blur(8px) brightness(0.5);" />
              <div style="position:absolute;top:0;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;">
                <div style="color:rgba(255,255,255,0.9);font-size:13px;">Media is too big</div>
                <div style="background:transparent;border:2px solid rgba(255,255,255,0.8);color:#fff;padding:8px 20px;border-radius:18px;font-size:12px;font-weight:600;">VIEW IN TELEGRAM</div>
                <div style="font-size:10px;color:rgba(255,255,255,0.5);margin-top:2px;">Telegram - Video - Large file</div>
              </div>
            </div>`;
        } else if (props.videoUrl && props.videoExternal !== 'true') {
          mediaHtml = `<video src="${props.videoUrl}" controls autoplay muted playsinline style="width:100%;max-width:280px;border-radius:4px;margin-bottom:8px;"></video>`;
        } else if (props.iconUrl) {
          mediaHtml = `<img src="${props.iconUrl}" style="width:100%;max-width:280px;border-radius:4px;margin-bottom:8px;" />`
        }

        const titleHtml = props.sourceUrl 
          ? `<a href="${props.sourceUrl}" target="_blank" rel="noopener" style="font-weight:600;color:#3b82f6;margin-bottom:4px;display:block;text-decoration:none;cursor:pointer;" onmouseover="this.style.textDecoration='underline'" onmouseout="this.style.textDecoration='none'">${props.title || 'Event'}</a>`
          : `<div style="font-weight:600;color:#3b82f6;margin-bottom:4px;">${props.title || 'Event'}</div>`;

        new maplibregl.Popup({ offset: 15, maxWidth: '320px' })
          .setLngLat(coords)
          .setHTML(`
            <div style="font-size:13px;">
              ${mediaHtml}
              ${titleHtml}
              ${props.description ? `<div style="font-size:12px;color:#9ca3af;">${props.description}</div>` : ''}
            </div>
          `)
          .addTo(map);
      });

      map.on('mouseenter', 'events-markers', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'events-markers', () => {
        map.getCanvas().style.cursor = '';
      });

      setMapLoaded(true);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update markers
  useEffect(() => {
    if (!mapRef.current || !mapLoaded) return;
    
    const map = mapRef.current;
    const source = map.getSource('events') as maplibregl.GeoJSONSource;
    if (!source) return;

    console.log('[MapView] Updating markers with', features.length, 'features');

    const geojson: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: features.map(f => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [f.lng, f.lat] },
        properties: {
          title: f.title,
          description: f.description || '',
          type: f.type,
          color: EVENT_TYPES[f.type]?.color || '#3b82f6',
          iconUrl: f.iconUrl || '',
          videoUrl: f.videoUrl || '',
          videoExternal: f.videoExternal ? 'true' : 'false',
          sourceUrl: f.sourceUrl || ''
        }
      }))
    };

    source.setData(geojson);
  }, [features, mapLoaded]);

  return (
    <div className="h-full w-full relative bg-[#0a0e1a]">
      {/* Subtle grid overlay */}
      <div className="absolute inset-0 opacity-[0.05] pointer-events-none z-[1]">
        <svg className="w-full h-full">
          <defs>
            <pattern id="grid" width="60" height="60" patternUnits="userSpaceOnUse">
              <path d="M 60 0 L 0 0 0 60" fill="none" stroke="currentColor" strokeWidth="0.5" className="text-gray-700" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
      </div>

      {/* Radial gradient for depth */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-blue-950/10 via-transparent to-transparent pointer-events-none z-[1]" />

      {/* Map container */}
      <div ref={containerRef} className="absolute inset-0" />

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* Search Bar - Replaces Region Tabs                              */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      <div className="hidden md:block absolute top-4 left-1/2 -translate-x-1/2 z-20 w-full max-w-md px-4">
        <div className="relative">
          {/* Search Input */}
          <div className="relative flex items-center bg-[#0f1420]/95 backdrop-blur-sm border border-gray-800/50 rounded-lg overflow-hidden">
            <div className="pl-3 pr-2">
              {isSearching ? (
                <div className="w-4 h-4 border-2 border-gray-600 border-t-blue-400 rounded-full animate-spin" />
              ) : (
                <Search className="w-4 h-4 text-gray-500" />
              )}
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              onFocus={() => searchQuery && setShowResults(true)}
              placeholder="Search location..."
              className="flex-1 bg-transparent py-2.5 pr-2 text-sm text-gray-200 placeholder:text-gray-600 focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={handleClearSearch}
                className="p-2 hover:bg-gray-800/50 transition-colors"
              >
                <X className="w-4 h-4 text-gray-500" />
              </button>
            )}
          </div>

          {/* Search Results Dropdown */}
          {showResults && searchResults.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-[#0f1420]/98 backdrop-blur-sm border border-gray-800/50 rounded-lg overflow-hidden shadow-xl">
              {searchResults.map((result) => (
                <button
                  key={result.id}
                  onClick={() => handleSelectLocation(result)}
                  className="w-full flex items-start gap-3 px-3 py-2.5 hover:bg-gray-800/50 transition-colors text-left"
                >
                  <MapPin className="w-4 h-4 text-blue-400 mt-0.5 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm text-gray-200 truncate">{result.place_name}</div>
                    <div className="text-xs text-gray-500 capitalize">
                      {result.place_type[0]?.replace('_', ' ') || 'Location'}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* No results message */}
          {showResults && searchQuery && !isSearching && searchResults.length === 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-[#0f1420]/98 backdrop-blur-sm border border-gray-800/50 rounded-lg overflow-hidden shadow-xl">
              <div className="px-3 py-3 text-sm text-gray-500 text-center">
                No locations found
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Click outside to close results */}
      {showResults && (
        <div 
          className="fixed inset-0 z-10" 
          onClick={() => setShowResults(false)}
        />
      )}

      {/* Legend */}
      <div className="absolute bottom-4 left-4 bg-[#0f1420]/95 backdrop-blur-sm border border-gray-800/50 rounded p-3 z-10">
        <h3 className="text-xs uppercase tracking-wider text-gray-500 mb-2">Event Types</h3>
        <div className="space-y-2">
          {Object.entries(EVENT_TYPES).map(([key, { label, color }]) => (
            <div key={key} className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }}></div>
              <span className="text-xs text-gray-400">{label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Location info - shows selected location or default */}
      <div className="absolute bottom-4 right-20 bg-[#0f1420]/95 backdrop-blur-sm border border-gray-800/50 rounded px-3 py-2 z-10">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>
          <span className="text-sm text-gray-300 truncate max-w-[150px]">
            {selectedLocation || 'Global View'}
          </span>
        </div>
        <div className="text-xs text-gray-500">{featureCount} events tracked</div>
      </div>

      {/* OSINT indicator */}
      <div className="absolute top-4 right-4 bg-[#0f1420]/95 backdrop-blur-sm border border-gray-800/50 rounded px-3 py-2 z-10">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          <span className="text-xs text-gray-400 uppercase tracking-wider">Global OSINT View</span>
        </div>
      </div>
    </div>
  );
}