"""
War Noir Bot Configuration
"""

from pathlib import Path

# Paths
BASE_DIR = Path(__file__).parent
CACHE_FILE = BASE_DIR / 'geocode_cache.json'
CENTROIDS_FILE = BASE_DIR / 'country_centroids.json'
FIREBASE_CREDS_PATH = BASE_DIR / 'firebase-creds.json'
FIREBASE_DB_URL = 'https://anrtestmap-default-rtdb.firebaseio.com'

# Bot settings
SOURCE_ID = 'war_noir'
POLL_INTERVAL_SECONDS = 60
LOG_LEVEL = 'INFO'
DEFAULT_TTL_HOURS = 72

# Nominatim (OpenStreetMap geocoding)
NOMINATIM_USER_AGENT = 'WarNoirBot/1.0'
NOMINATIM_RATE_LIMIT_SECONDS = 1.0
