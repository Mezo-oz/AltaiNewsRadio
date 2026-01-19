"""
Firebase RTDB client for marker operations.
"""

import re
import logging
from datetime import datetime, timezone
from typing import Optional, Dict, Any

import firebase_admin
from firebase_admin import credentials, db

from config import FIREBASE_CREDS_PATH, FIREBASE_DB_URL, SOURCE_ID, DEFAULT_TTL_HOURS

logger = logging.getLogger(__name__)
_initialized = False

# Bot user ID for createdBy field
BOT_USER_ID = "bot_war_noir"


def init_firebase() -> None:
    """Initialize Firebase Admin SDK."""
    global _initialized
    if _initialized:
        return

    try:
        cred = credentials.Certificate(FIREBASE_CREDS_PATH)
        firebase_admin.initialize_app(cred, {'databaseURL': FIREBASE_DB_URL})
        _initialized = True
        logger.info("Firebase initialized")
    except Exception as e:
        logger.error(f"Firebase init failed: {e}")
        raise


def is_post_seen(post_id: str) -> bool:
    """Check if post has already been processed. Returns False on error (safer to reprocess)."""
    try:
        ref = db.reference(f'seen_posts/{SOURCE_ID}/{post_id}')
        return ref.get() is True
    except Exception as e:
        logger.warning(f"Firebase read error (is_post_seen): {e}")
        return False  # Safer to reprocess than to skip


def mark_post_seen(post_id: str) -> bool:
    """Mark post as processed. Returns True on success."""
    try:
        ref = db.reference(f'seen_posts/{SOURCE_ID}/{post_id}')
        ref.set(True)
        return True
    except Exception as e:
        logger.warning(f"Firebase write error (mark_post_seen): {e}")
        return False


# Proximity threshold in degrees (~100 meters at equator)
PROXIMITY_THRESHOLD = 0.001


def marker_exists_at_location(lat: float, lon: float, threshold: float = PROXIMITY_THRESHOLD) -> bool:
    """
    Check if a marker already exists at or very near the given coordinates.
    Returns True if a marker is found within the threshold distance.
    """
    try:
        ref = db.reference('features')
        features = ref.get()
        if not features:
            return False

        for feature_id, feature_data in features.items():
            if not isinstance(feature_data, dict):
                continue

            existing_lat = feature_data.get('lat')
            existing_lon = feature_data.get('lng')

            if existing_lat is None or existing_lon is None:
                continue

            # Check if within proximity threshold
            if abs(existing_lat - lat) < threshold and abs(existing_lon - lon) < threshold:
                logger.debug(f"Found existing marker at ({existing_lat}, {existing_lon}), skipping ({lat}, {lon})")
                return True

        return False
    except Exception as e:
        logger.warning(f"Error checking marker proximity: {e}")
        return False  # On error, allow the write (safer to have a potential duplicate than to miss data)


def _slugify(text: str, max_length: int = 80) -> str:
    """Convert text to a URL-safe slug for feature ID."""
    # Lowercase and replace non-alphanumeric with underscores
    slug = re.sub(r'[^a-z0-9]+', '_', text.lower())
    # Remove leading/trailing underscores
    slug = slug.strip('_')
    # Truncate
    if len(slug) > max_length:
        slug = slug[:max_length].rsplit('_', 1)[0]
    return slug


def write_marker(
    country: str, lat: float, lon: float, title: str, tg_link: str,
    event_time: str, confidence: float, marker_type: str, post_id: str,
    full_text: str = ""
) -> Optional[str]:
    """Write a feature to RTDB in the features node. Returns feature_id on success, None on failure."""
    try:
        # Check for existing marker at same/nearby location to prevent duplicates
        if marker_exists_at_location(lat, lon):
            logger.info(f"Skipping duplicate marker at ({lat}, {lon}) for post {post_id}")
            return f"DUPLICATE_SKIPPED_{post_id}"  # Return truthy value so post is marked as seen
        # Create feature ID as slug from country + title
        feature_id = _slugify(f"{country}_{title}")
        if not feature_id:
            feature_id = f"{SOURCE_ID}_{post_id}"

        now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)

        # Use full_text for description if provided, otherwise use title
        description = full_text if full_text else title

        feature_data: Dict[str, Any] = {
            'createdBy': BOT_USER_ID,
            'geometry': {
                'coordinates': [lon, lat]  # GeoJSON: [lng, lat]
            },
            'lat': lat,
            'lng': lon,
            'properties': {
                'createdAt': now_ms,
                'description': description[:2000] if description else 'War Noir report',
                'sourceUrl': tg_link,
                'title': title[:100] if title else 'War Noir report',
                'videoExternal': False,
                'confidence': confidence,
                'markerType': marker_type,
                'country': country
            },
            'updatedAt': now_ms
        }

        ref = db.reference(f'features/{feature_id}')
        ref.set(feature_data)
        logger.info(f"Feature written: {feature_id} ({marker_type}, conf={confidence})")
        return feature_id
    except Exception as e:
        logger.error(f"Failed to write feature: {e}")
        return None


def write_heartbeat() -> None:
    """Write health heartbeat for monitoring."""
    try:
        ref = db.reference(f'status/{SOURCE_ID}_bot')
        ref.set({
            'last_seen': datetime.now(timezone.utc).isoformat(),
            'status': 'running'
        })
    except Exception as e:
        logger.warning(f"Failed to write heartbeat: {e}")
