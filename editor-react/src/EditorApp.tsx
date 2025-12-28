/**
 * EditorApp - Root Component
 *
 * Main editor application. Single page, no routing.
 * Composes all editor components.
 */

import { useState, useCallback } from 'react';
import { AuthGate } from './components/AuthGate';
import { MapView } from './components/MapView';
import { MarkerEditor } from './components/MarkerEditor';
import { ToastProvider, useToast } from './components/Toast';
import { useMarkers } from './hooks/useMarkers';
import { preloadIcons, type MarkerFeature } from './lib/utils';

// Preload icons on startup
preloadIcons();

function EditorContent() {
  const { showToast } = useToast();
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
          <span className="marker-count">{features.length} markers</span>
        </div>
      </div>

      {/* Main Content */}
      <div className="editor-main">
        {/* Map */}
        <MapView
          features={features}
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
