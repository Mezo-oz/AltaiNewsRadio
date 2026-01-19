"""
Nominatim geocoder with local JSON cache.
"""

import json
import time
import logging
import requests
from pathlib import Path
from typing import Optional, Tuple, Dict, Any

from config import (
    CACHE_FILE, CENTROIDS_FILE,
    NOMINATIM_USER_AGENT, NOMINATIM_RATE_LIMIT_SECONDS
)

logger = logging.getLogger(__name__)

_cache: Dict[str, Any] = {}
_country_centroids: Dict[str, Dict[str, float]] = {}
_last_request_time: float = 0


def init_geocoder() -> None:
    """Load cache and centroids from disk."""
    global _cache, _country_centroids

    if CACHE_FILE.exists():
        try:
            with open(CACHE_FILE, 'r') as f:
                _cache = json.load(f)
            logger.info(f"Loaded {len(_cache)} cached geocodes")
        except Exception as e:
            logger.warning(f"Failed to load cache: {e}")
            _cache = {}

    if CENTROIDS_FILE.exists():
        try:
            with open(CENTROIDS_FILE, 'r') as f:
                _country_centroids = json.load(f)
            logger.info(f"Loaded {len(_country_centroids)} country centroids")
        except Exception as e:
            logger.error(f"Failed to load centroids: {e}")
            _country_centroids = {}


def _save_cache() -> None:
    try:
        with open(CACHE_FILE, 'w') as f:
            json.dump(_cache, f, indent=2)
    except Exception as e:
        logger.warning(f"Failed to save cache: {e}")


# Country name -> ISO 3166-1 alpha-2 code
COUNTRY_CODES = {
    'ukraine': 'ua', 'russia': 'ru', 'syria': 'sy', 'iraq': 'iq',
    'iran': 'ir', 'israel': 'il', 'palestine': 'ps', 'lebanon': 'lb',
    'mexico': 'mx', 'colombia': 'co', 'afghanistan': 'af', 'yemen': 'ye',
    'libya': 'ly', 'sudan': 'sd', 'somalia': 'so', 'myanmar': 'mm',
    'pakistan': 'pk', 'mali': 'ml', 'burkina faso': 'bf', 'niger': 'ne',
    'nigeria': 'ng', 'chad': 'td', 'cameroon': 'cm', 'ethiopia': 'et',
    'congo': 'cd', 'drc': 'cd', 'venezuela': 've', 'brazil': 'br',
    'ecuador': 'ec', 'peru': 'pe', 'indonesia': 'id', 'philippines': 'ph',
    'thailand': 'th', 'india': 'in', 'bangladesh': 'bd', 'turkey': 'tr',
    'azerbaijan': 'az', 'armenia': 'am', 'georgia': 'ge', 'germany': 'de',
}

# Country bounding boxes [min_lat, max_lat, min_lon, max_lon]
# Used to validate geocoded results are actually in the expected country
COUNTRY_BOUNDS = {
    'syria': (32.3, 37.3, 35.7, 42.4),
    'ukraine': (44.3, 52.4, 22.1, 40.2),
    'russia': (41.2, 81.9, 19.6, 180.0),
    'iraq': (29.0, 37.4, 38.8, 48.6),
    'iran': (25.0, 39.8, 44.0, 63.3),
    'israel': (29.5, 33.3, 34.2, 35.9),
    'palestine': (31.0, 32.6, 34.0, 35.6),
    'lebanon': (33.0, 34.7, 35.1, 36.6),
    'yemen': (12.1, 19.0, 42.5, 54.5),
    'mexico': (14.5, 32.7, -118.4, -86.7),
    'colombia': (-4.2, 13.4, -79.0, -66.9),
    'afghanistan': (29.4, 38.5, 60.5, 75.0),
    'sudan': (8.7, 22.2, 21.8, 39.0),
    'somalia': (-1.7, 12.0, 40.9, 51.4),
    'myanmar': (9.8, 28.5, 92.2, 101.2),
    'libya': (19.5, 33.2, 9.3, 25.2),
    'pakistan': (23.7, 37.1, 60.9, 77.8),
    'mali': (10.1, 25.0, -12.2, 4.3),
    'indonesia': (-11.0, 6.1, 95.0, 141.5),
    'thailand': (5.6, 20.5, 97.3, 105.6),
    'venezuela': (0.6, 12.2, -73.4, -59.8),
    'germany': (47.3, 55.1, 5.9, 15.0),
    'burkina faso': (9.4, 15.1, -5.5, 2.4),
    'congo': (-13.5, 5.4, 12.2, 31.3),
    'drc': (-13.5, 5.4, 12.2, 31.3),
    'turkey': (35.8, 42.1, 26.0, 44.8),
    'ethiopia': (3.4, 14.9, 33.0, 48.0),
    'nigeria': (4.3, 13.9, 2.7, 14.7),
    'philippines': (4.6, 21.1, 116.9, 126.6),
    'india': (6.7, 35.5, 68.1, 97.4),
}


def _coords_in_country(lat: float, lon: float, country: str) -> bool:
    """Check if coordinates fall within a country's bounding box."""
    country_lower = country.lower().strip()
    if country_lower not in COUNTRY_BOUNDS:
        return True  # No bounds defined, assume OK

    min_lat, max_lat, min_lon, max_lon = COUNTRY_BOUNDS[country_lower]
    return min_lat <= lat <= max_lat and min_lon <= lon <= max_lon

def geocode_place(place_name: str, country_hint: Optional[str] = None) -> Optional[Tuple[float, float]]:
    """Geocode a place name using Nominatim, optionally constrained to a country."""
    global _last_request_time

    # Cache key includes country to avoid cross-contamination
    cache_key = f"{place_name.lower().strip()}|{(country_hint or '').lower()}"

    if cache_key in _cache:
        cached = _cache[cache_key]
        if cached is None:
            return None
        return (cached['lat'], cached['lon'])

    elapsed = time.time() - _last_request_time
    if elapsed < NOMINATIM_RATE_LIMIT_SECONDS:
        time.sleep(NOMINATIM_RATE_LIMIT_SECONDS - elapsed)

    try:
        _last_request_time = time.time()
        
        params = {
            'q': place_name,
            'format': 'json',
            'limit': 1,
            'addressdetails': 0,
            'accept-language': 'en'
        }
        
        # Constrain to country if we have a hint
        if country_hint:
            country_code = COUNTRY_CODES.get(country_hint.lower().strip())
            if country_code:
                params['countrycodes'] = country_code
                logger.debug(f"Geocoding '{place_name}' constrained to {country_code}")

        response = requests.get(
            'https://nominatim.openstreetmap.org/search',
            params=params,
            headers={'User-Agent': NOMINATIM_USER_AGENT},
            timeout=10
        )
        response.raise_for_status()
        results = response.json()

        if results:
            lat = float(results[0]['lat'])
            lon = float(results[0]['lon'])

            # Validate that result is within expected country bounds
            if country_hint and not _coords_in_country(lat, lon, country_hint):
                logger.warning(
                    f"Geocoded '{place_name}' returned ({lat}, {lon}) which is "
                    f"outside {country_hint} bounds - rejecting"
                )
                _cache[cache_key] = None
                _save_cache()
                return None

            _cache[cache_key] = {'lat': lat, 'lon': lon}
            _save_cache()
            logger.info(f"Geocoded: {place_name} -> ({lat}, {lon})" +
                       (f" [constrained to {country_hint}]" if country_hint else ""))
            return (lat, lon)
        else:
            _cache[cache_key] = None
            _save_cache()
            return None

    except Exception as e:
        logger.warning(f"Geocode error for '{place_name}': {e}")
        return None


def get_country_centroid(country: str) -> Optional[Tuple[float, float]]:
    """Get predefined centroid for a country."""
    key = country.lower().strip()
    if key in _country_centroids:
        c = _country_centroids[key]
        return (c['lat'], c['lon'])
    return None
