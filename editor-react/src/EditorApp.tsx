/**
 * EditorApp - Root Component
 *
 * Main editor application. Single page, no routing.
 * Composes all editor components.
 */

import { useState, useCallback, useMemo } from 'react';
import { AuthGate } from './components/AuthGate';
import { MapView } from './components/MapView';
import { MarkerEditor } from './components/MarkerEditor';
import { FilterPanel } from './components/FilterPanel';
import { ToastProvider, useToast } from './components/Toast';
import { useMarkers } from './hooks/useMarkers';
import { DEFAULT_FILTERS, type Filters } from './lib/config';
import { preloadIcons, type MarkerFeature } from './lib/utils';

// Preload icons on startup
preloadIcons();

function EditorContent() {
  const { showToast: _showToast } = useToast(); // Available for future use
  const {
    features,
    loading,
    error,
    saveMarker,
    deleteMarker,
  } = useMarkers();

  // Editor state
  const [editingFeature, setEditingFeature] = useState<MarkerFeature | null>(null);
  const [clickedLngLat, setClickedLngLat] = useState<{ lng: number; lat: number } | null>(null);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);

  // Filter features based on current filters
  const filteredFeatures = useMemo(() => {
    return features.filter((f) => {
      const props = f.properties;

      // Time range filter
      if (filters.timeRange !== 'all') {
        const now = Date.now();
        const age = now - props.createdAt;
        const maxAge =
          filters.timeRange === '24h' ? 24 * 60 * 60 * 1000 :
          filters.timeRange === '7d' ? 7 * 24 * 60 * 60 * 1000 :
          filters.timeRange === '30d' ? 30 * 24 * 60 * 60 * 1000 : Infinity;
        if (age > maxAge) return false;
      }

      // Category filter (check tags for category match)
      if (filters.categories.length > 0) {
        const tags = props.tags || [];
        const hasCategory = filters.categories.some((cat) =>
          tags.some((tag) => tag.toLowerCase().includes(cat.toLowerCase()))
        );
        if (!hasCategory) return false;
      }

      // Severity filter (check tags for severity)
      if (filters.severity.length > 0) {
        const tags = props.tags || [];
        const hasSeverity = filters.severity.some((sev) =>
          tags.some((tag) => tag.toLowerCase() === sev.toLowerCase())
        );
        if (!hasSeverity) return false;
      }

      // Verification filter (check tags for verification status)
      if (filters.verification.length > 0) {
        const tags = props.tags || [];
        const hasVerification = filters.verification.some((ver) =>
          tags.some((tag) => tag.toLowerCase() === ver.toLowerCase())
        );
        if (!hasVerification) return false;
      }

      return true;
    });
  }, [features, filters]);

  // Handle marker click
  const handleMarkerClick = useCallback((feature: MarkerFeature) => {
    setClickedLngLat(null);
    setEditingFeature(feature);
  }, []);

  // Handle map click (create new marker)
  const handleMapClick = useCallback((lngLat: { lng: number; lat: number }) => {
    setEditingFeature(null);
    setClickedLngLat(lngLat);
  }, []);

  // Close editor
  const handleCloseEditor = useCallback(() => {
    setEditingFeature(null);
    setClickedLngLat(null);
  }, []);

  // Save marker
  const handleSaveMarker = useCallback(
    async (marker: MarkerFeature['properties'] & { lat: number; lng: number }) => {
      return saveMarker(marker);
    },
    [saveMarker]
  );

  // Delete marker
  const handleDeleteMarker = useCallback(
    async (id: string) => {
      await deleteMarker(id);
    },
    [deleteMarker]
  );

  // Loading state
  if (loading) {
    return (
      <div className="editor-loading">
        <div className="spinner" />
        <p>Loading markers...</p>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="editor-error">
        <h2>Error</h2>
        <p>{error}</p>
        <button onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }

  return (
    <div className="editor-layout">
      {/* Toolbar */}
      <div className="toolbar">
        <h1>🗺️ Altai Editor</h1>
        <div className="toolbar-actions">
          <span className="marker-count">
            {filteredFeatures.length === features.length
              ? `${features.length} markers`
              : `${filteredFeatures.length} / ${features.length} markers`}
          </span>
        </div>
      </div>

      {/* Main Content */}
      <div className="editor-main">
        {/* Filter Panel */}
        <FilterPanel
          filters={filters}
          onChange={setFilters}
          totalCount={features.length}
          filteredCount={filteredFeatures.length}
        />

        {/* Map */}
        <MapView
          features={filteredFeatures}
          onMarkerClick={handleMarkerClick}
          onMapClick={handleMapClick}
        />

        {/* Marker Editor (side panel) */}
        <MarkerEditor
          feature={editingFeature}
          lngLat={clickedLngLat}
          onSave={handleSaveMarker}
          onDelete={handleDeleteMarker}
          onClose={handleCloseEditor}
        />
      </div>

      {/* Help Text */}
      <div className="help-text">
        Click map to create marker • Click marker to edit • Drag to pan
      </div>
    </div>
  );
}

// Main export with providers
export function EditorApp() {
  return (
    <ToastProvider>
      <AuthGate>
        <EditorContent />
      </AuthGate>
    </ToastProvider>
  );
}
