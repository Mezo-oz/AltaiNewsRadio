/**
 * MarkerEditor Component
 *
 * Side panel for creating/editing markers.
 * Includes Telegram auto-populate functionality.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * ⚠️ V1 STABILITY: MEDIA INGESTION DISABLED
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Telegram media (images/MP4s) is intentionally NOT ingested or displayed.
 * This avoids CORS issues from cross-origin blocking of Telegram file URLs.
 * 
 * Markers are text-only with a link to view original post on Telegram.
 * Media support may be reintroduced via backend proxy in a future phase.
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { useState, useEffect, FormEvent } from 'react';
import { EVENT_CATEGORIES } from '../lib/config';
import { formatTimeAgo, type MarkerFeature } from '../lib/utils';
import { useToast } from './Toast';

// Telegram parsing endpoint (existing Cloud Function)
const TG_PARSE_ENDPOINT = 'https://us-central1-anrtestmap.cloudfunctions.net/parseTelegramProxy';

interface MarkerEditorProps {
  feature: MarkerFeature | null;
  lngLat: { lng: number; lat: number } | null;
  onSave: (marker: MarkerFeature['properties'] & { lat: number; lng: number }) => Promise<string>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
  onFlyTo?: (lng: number, lat: number) => void;
}

interface TelegramPost {
  title?: string;
  description?: string;
  text?: string;
  url?: string;
  channel?: string;
  // V1 STABILITY: Media fields ignored (CORS blocking)
  // thumbnailUrl?: string;   // NOT USED
  // videoUrl?: string;       // NOT USED
  // videoExternal?: boolean; // NOT USED
  location?: {
    name: string;
    lat: number;
    lng: number;
  };
}

export function MarkerEditor({
  feature,
  lngLat,
  onSave,
  onDelete,
  onClose,
  onFlyTo,
}: MarkerEditorProps) {
  const { showToast } = useToast();
  const [activeCategory, setActiveCategory] = useState('military');
  const [selectedIcon, setSelectedIcon] = useState('marker');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);

  // Form fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [lat, setLat] = useState(0);
  const [lng, setLng] = useState(0);

  // Telegram import state
  const [tgUrl, setTgUrl] = useState('');
  const [tgParsing, setTgParsing] = useState(false);
  const [tgStatus, setTgStatus] = useState<{ type: 'info' | 'success' | 'error'; message: string } | null>(null);
  const [suggestedLocation, setSuggestedLocation] = useState<TelegramPost['location'] | null>(null);

  // V1 STABILITY: Media state removed - causes CORS blocking
  // Media support may be reintroduced via backend proxy in future phase

  // Initialize from feature or click location
  useEffect(() => {
    if (feature) {
      const props = feature.properties;
      setTitle(props.title || '');
      setDescription(props.description || '');
      setSourceUrl(props.sourceUrl || '');
      setTags(props.tags || []);
      setSelectedIcon(props.icon || 'marker');
      setLat(feature.geometry.coordinates[1]);
      setLng(feature.geometry.coordinates[0]);
      // V1 STABILITY: Media fields ignored

      // Determine category from tags
      const eventType = props.tags?.find((t) => !t.includes(':'));
      if (eventType) {
        for (const [cat, data] of Object.entries(EVENT_CATEGORIES)) {
          if (data.events.some((e) => e.value === eventType)) {
            setActiveCategory(cat);
            break;
          }
        }
      }
    } else if (lngLat) {
      // Reset for new marker
      setTitle('');
      setDescription('');
      setSourceUrl('');
      setTags([]);
      setSelectedIcon('marker');
      setLat(lngLat.lat);
      setLng(lngLat.lng);
      setTgUrl('');
      setTgStatus(null);
      setSuggestedLocation(null);
    }
  }, [feature, lngLat]);

  // ─────────────────────────────────────────────
  // TELEGRAM AUTO-POPULATE
  // ─────────────────────────────────────────────
  const parseTelegramLink = async () => {
    const url = tgUrl.trim();

    if (!url) {
      setTgStatus({ type: 'error', message: '❌ Please paste a Telegram link' });
      return;
    }

    // Validate URL format
    if (!url.match(/t\.me\/[\w_]+\/\d+/i) && !url.match(/telegram\.me\/[\w_]+\/\d+/i)) {
      setTgStatus({ type: 'error', message: '❌ Invalid format. Use: t.me/channel/12345' });
      return;
    }

    setTgParsing(true);
    setTgStatus({ type: 'info', message: '⏳ Fetching post...' });
    setSuggestedLocation(null);

    try {
      const response = await fetch(TG_PARSE_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });

      const data = await response.json();

      if (!data.ok) {
        throw new Error(data.error || 'Failed to parse post');
      }

      const post: TelegramPost = data.post;

      // Auto-fill form fields
      setTitle(post.title || '');
      setDescription(post.description || post.text || '');
      setSourceUrl(post.url || url);

      // V1 STABILITY: Media ingestion disabled
      // Telegram-hosted images/MP4s cause CORS blocking in browsers.
      // Users view media at source via sourceUrl link.
      // Media support may be reintroduced via backend proxy.

      // Handle location suggestion
      if (post.location?.lat && post.location?.lng) {
        setSuggestedLocation(post.location);
      }

      setTgStatus({ type: 'success', message: `✅ Imported from @${post.channel}` });
      setTgUrl(''); // Clear for next use
      showToast('Telegram post imported!', 'success');

    } catch (error) {
      console.error('TG parse error:', error);
      const message = error instanceof Error ? error.message : 'Unknown error';
      setTgStatus({ type: 'error', message: `❌ ${message}` });
      showToast('Failed to import: ' + message, 'error');
    } finally {
      setTgParsing(false);
    }
  };

  const useLocationSuggestion = () => {
    if (suggestedLocation) {
      setLat(suggestedLocation.lat);
      setLng(suggestedLocation.lng);
      if (onFlyTo) {
        onFlyTo(suggestedLocation.lng, suggestedLocation.lat);
      }
      showToast(`Moved to ${suggestedLocation.name}`, 'success');
      setSuggestedLocation(null);
    }
  };

  // ─────────────────────────────────────────────
  // TAG HANDLING
  // ─────────────────────────────────────────────
  const handleAddTag = () => {
    const newTags = tagInput
      .split(/[,\s]+/)
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t && !tags.includes(t));

    if (newTags.length > 0) {
      setTags([...tags, ...newTags]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  };

  const handleSelectEvent = (eventValue: string, icon: string) => {
    const filteredTags = tags.filter((t) => {
      for (const cat of Object.values(EVENT_CATEGORIES)) {
        if (cat.events.some((e) => e.value === t)) return false;
      }
      return true;
    });

    setTags([eventValue, ...filteredTags]);
    setSelectedIcon(icon);
  };

  // ─────────────────────────────────────────────
  // SAVE / DELETE
  // ─────────────────────────────────────────────
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('Title is required', 'error');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        id: feature?.properties.id ?? '',
        title: title.trim(),
        description: description.trim() || undefined,
        sourceUrl: sourceUrl.trim() || undefined,
        tags,
        icon: selectedIcon,
        createdAt: feature?.properties.createdAt || Date.now(),
        // V1 STABILITY: Media fields intentionally omitted
        // thumbnailUrl: undefined,  // NOT STORED
        // mediaUrl: undefined,      // NOT STORED
        // videoExternal: undefined, // NOT STORED
        lat,
        lng,
      });
      showToast(feature ? 'Marker updated' : 'Marker created', 'success');
      onClose();
    } catch (err) {
      showToast('Failed to save marker', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!feature?.properties.id) return;
    if (!confirm('Delete this marker?')) return;

    setSaving(true);
    try {
      await onDelete(feature.properties.id);
      showToast('Marker deleted', 'success');
      onClose();
    } catch (err) {
      showToast('Failed to delete marker', 'error');
    } finally {
      setSaving(false);
    }
  };

  const isOpen = feature !== null || lngLat !== null;
  if (!isOpen) return null;

  return (
    <div className="editor-panel">
      <div className="editor-header">
        <h2>{feature ? 'Edit Marker' : 'New Marker'}</h2>
        <button onClick={onClose} className="close-btn">×</button>
      </div>

      <form onSubmit={handleSubmit}>
        {/* ═══════════════════════════════════════════
            TELEGRAM IMPORT SECTION
            ═══════════════════════════════════════════ */}
        <div className="tg-import-section">
          <label>📱 Import from Telegram</label>
          <div className="tg-input-row">
            <input
              type="text"
              value={tgUrl}
              onChange={(e) => setTgUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  parseTelegramLink();
                }
              }}
              placeholder="Paste t.me/channel/12345"
              disabled={tgParsing}
            />
            <button
              type="button"
              onClick={parseTelegramLink}
              disabled={tgParsing}
              className={`tg-parse-btn ${tgParsing ? 'loading' : ''}`}
            >
              {tgParsing ? '...' : '📥'}
            </button>
          </div>
          {tgStatus && (
            <div className={`tg-status ${tgStatus.type}`}>
              {tgStatus.message}
            </div>
          )}
          {suggestedLocation && (
            <div className="tg-location-suggestion">
              <span>📍 {suggestedLocation.name}</span>
              <button type="button" onClick={useLocationSuggestion}>
                Use Location
              </button>
            </div>
          )}
        </div>

        {/* ═══════════════════════════════════════════
            COORDINATES
            ═══════════════════════════════════════════ */}
        <div className="form-row">
          <div className="form-group half">
            <label>Latitude</label>
            <input
              type="number"
              step="any"
              value={lat}
              onChange={(e) => setLat(parseFloat(e.target.value))}
              required
            />
          </div>
          <div className="form-group half">
            <label>Longitude</label>
            <input
              type="number"
              step="any"
              value={lng}
              onChange={(e) => setLng(parseFloat(e.target.value))}
              required
            />
          </div>
        </div>

        {/* Title */}
        <div className="form-group">
          <label>Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Event title..."
            required
          />
        </div>

        {/* Description */}
        <div className="form-group">
          <label>Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What happened..."
            rows={3}
          />
        </div>

        {/* Source URL */}
        <div className="form-group">
          <label>Source URL</label>
          <input
            type="url"
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder="https://..."
          />
        </div>

        {/* ═══════════════════════════════════════════
            SOURCE LINK (V1 - replaces media preview)
            View original post on Telegram
            ═══════════════════════════════════════════ */}
        {sourceUrl && (
          <div className="source-link-section">
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="source-link"
            >
              📎 View original post on Telegram
            </a>
          </div>
        )}

        {/* Category Tabs */}
        <div className="category-tabs">
          {Object.entries(EVENT_CATEGORIES).map(([key, cat]) => (
            <button
              key={key}
              type="button"
              className={`tab ${activeCategory === key ? 'active' : ''}`}
              onClick={() => setActiveCategory(key)}
            >
              {cat.label.split(' ')[0]}
            </button>
          ))}
        </div>

        {/* Event Type Grid */}
        <div className="event-grid">
          {EVENT_CATEGORIES[activeCategory]?.events.map((event) => (
            <button
              key={event.value}
              type="button"
              className={`event-btn ${tags.includes(event.value) ? 'selected' : ''}`}
              onClick={() => handleSelectEvent(event.value, event.icon)}
            >
              {event.label}
            </button>
          ))}
        </div>

        {/* Tags */}
        <div className="form-group">
          <label>Tags</label>
          <div className="tags-input">
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ',') {
                  e.preventDefault();
                  handleAddTag();
                }
              }}
              placeholder="Add tags..."
            />
            <button type="button" onClick={handleAddTag}>+</button>
          </div>
          <div className="tags-list">
            {tags.map((tag) => (
              <span key={tag} className="tag">
                {tag}
                <button type="button" onClick={() => handleRemoveTag(tag)}>×</button>
              </span>
            ))}
          </div>
        </div>

        {/* Metadata */}
        {feature && (
          <div className="marker-meta">
            <span>Created {formatTimeAgo(feature.properties.createdAt)}</span>
            <span>ID: {feature.properties.id}</span>
          </div>
        )}

        {/* Actions */}
        <div className="editor-actions">
          <button type="submit" disabled={saving} className="save-btn">
            {saving ? 'Saving...' : feature ? 'Update' : 'Create'}
          </button>
          {feature && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={saving}
              className="delete-btn"
            >
              Delete
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
