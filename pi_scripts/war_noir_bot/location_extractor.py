"""
Location extraction from Telegram post text.
Strict resolution ladder. NO inference. NO guessing. NO LLMs.
"""

import re
import logging
from typing import Optional, Tuple, List

logger = logging.getLogger(__name__)

# Coordinate patterns
# NOTE: These patterns must be strict to avoid false positives like "AZ-7,62" (caliber)

# Decimal with explicit direction markers (most reliable)
DECIMAL_WITH_DIR_PATTERN = re.compile(
    r'(\d{1,3}\.?\d*)\s*°?\s*([NSns])\s*[,\s]+\s*(\d{1,3}\.?\d*)\s*°?\s*([EWew])'
)

# DMS format (e.g., 36°12'45"N 37°10'30"E)
DMS_PATTERN = re.compile(
    r"(\d{1,3})[°]\s*(\d{1,2})[\'′]\s*(\d{1,2}(?:\.\d+)?)[\"″]?\s*([NSns])\s*"
    r"(\d{1,3})[°]\s*(\d{1,2})[\'′]\s*(\d{1,2}(?:\.\d+)?)[\"″]?\s*([EWew])"
)

# Simple decimal pair - STRICT: requires 4+ decimal places and realistic ranges
# This avoids matching things like "7,62" (caliber) or "12.7x108" (ammo)
SIMPLE_DECIMAL_PATTERN = re.compile(
    r'(?<![.\d\-])(-?\d{1,2}\.\d{4,})\s*[,\s]\s*(-?\d{1,3}\.\d{4,})(?![.\d])'
)

# Pattern to detect weapon calibers/models that might look like coords
CALIBER_PATTERN = re.compile(
    r'(?:\d+(?:\.\d+)?)\s*(?:mm|x\d+|cal|gauge|gr|rd)',
    re.IGNORECASE
)


def extract_coordinates(text: str) -> Optional[Tuple[float, float]]:
    """Extract explicit coordinates. Returns (lat, lon) or None."""

    # Skip if text contains caliber patterns near potential coord matches
    # This prevents "AZ-7,62" or "12.7x108mm" from being parsed as coords
    if CALIBER_PATTERN.search(text):
        # Be more cautious - only accept DMS or explicit direction formats
        pass  # Continue but skip simple decimal matching

    # Try DMS first (most unambiguous)
    dms_match = DMS_PATTERN.search(text)
    if dms_match:
        lat = _dms_to_decimal(
            float(dms_match.group(1)), float(dms_match.group(2)),
            float(dms_match.group(3)), dms_match.group(4).upper()
        )
        lon = _dms_to_decimal(
            float(dms_match.group(5)), float(dms_match.group(6)),
            float(dms_match.group(7)), dms_match.group(8).upper()
        )
        if _valid_coords(lat, lon) and _plausible_conflict_coords(lat, lon):
            return (lat, lon)

    # Try decimal with explicit direction (e.g., "36.5N, 37.2E")
    dec_match = DECIMAL_WITH_DIR_PATTERN.search(text)
    if dec_match:
        lat = float(dec_match.group(1))
        lon = float(dec_match.group(3))
        if dec_match.group(2).upper() == 'S':
            lat = -abs(lat)
        if dec_match.group(4).upper() == 'W':
            lon = -abs(lon)
        if _valid_coords(lat, lon) and _plausible_conflict_coords(lat, lon):
            return (lat, lon)

    # Try simple decimal - only if no caliber patterns detected
    if not CALIBER_PATTERN.search(text):
        simple_match = SIMPLE_DECIMAL_PATTERN.search(text)
        if simple_match:
            lat = float(simple_match.group(1))
            lon = float(simple_match.group(2))
            if _valid_coords(lat, lon) and _plausible_conflict_coords(lat, lon):
                return (lat, lon)

    return None


def _dms_to_decimal(degrees: float, minutes: float, seconds: float, direction: str) -> float:
    decimal = degrees + minutes / 60 + seconds / 3600
    if direction in ('S', 'W'):
        decimal = -decimal
    return decimal


def _valid_coords(lat: float, lon: float) -> bool:
    return -90 <= lat <= 90 and -180 <= lon <= 180


def _plausible_conflict_coords(lat: float, lon: float) -> bool:
    """
    Check if coordinates are in plausible conflict regions.
    Rejects coords in unlikely areas (oceans, Antarctica, etc.)
    """
    # Reject Antarctica
    if lat < -60:
        return False

    # Reject Arctic ocean (north of landmass)
    if lat > 75:
        return False

    # Reject mid-Pacific (roughly -180 to -100 lon, below Alaska)
    if -180 <= lon <= -100 and lat < 50 and lat > -50:
        # Allow Mexico/Central America (-120 to -80, 14 to 33)
        if not (-120 <= lon <= -80 and 14 <= lat <= 33):
            return False

    # Reject mid-Atlantic (between Americas and Africa/Europe)
    if -60 <= lon <= -10 and -50 <= lat <= 50:
        # But allow South America west coast and Caribbean
        if not ((-80 <= lon <= -60 and -5 <= lat <= 15) or  # Colombia/Venezuela area
                (-75 <= lon <= -60 and lat >= 10)):           # Caribbean
            return False

    return True


# Location name patterns
HASHTAG_PATTERN = re.compile(r'#([A-Za-z\u0400-\u04FF]{3,})')

LOCATION_INDICATORS = [
    'in', 'at', 'near', 'from', 'around', 'outside', 'north of', 'south of',
    'east of', 'west of', 'inside', 'within'
]

LOCATION_PHRASE_PATTERN = re.compile(
    r'(?:' + '|'.join(LOCATION_INDICATORS) + r')\s+([A-Z][a-zA-Z\u0400-\u04FF\-]{2,}(?:\s+[A-Z][a-zA-Z\u0400-\u04FF\-]+)?)',
    re.IGNORECASE
)

CAPITALIZED_WORD_PATTERN = re.compile(
    r'\b([A-Z][a-z\u0400-\u04FF]{3,}(?:\s+[A-Z][a-z\u0400-\u04FF]+)?)\b'
)

EXCLUDE_WORDS = {
    # Days/months
    'the', 'this', 'that', 'today', 'yesterday', 'monday', 'tuesday',
    'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'january',
    'february', 'march', 'april', 'may', 'june', 'july', 'august',
    'september', 'october', 'november', 'december',
    # Common English words that get falsely geocoded
    'just', 'some', 'random', 'text', 'with', 'here', 'there', 'where',
    'what', 'when', 'which', 'while', 'after', 'before', 'during', 'about',
    'more', 'most', 'also', 'only', 'first', 'last', 'very', 'still',
    'being', 'been', 'have', 'having', 'doing', 'done', 'made', 'making',
    'says', 'said', 'says', 'reported', 'according', 'claims', 'allegedly',
    'confirmed', 'unconfirmed', 'breaking', 'update', 'latest', 'news',
    # News/report terms
    'report', 'reports', 'source', 'sources', 'footage', 'shows', 'showing',
    'video', 'photo', 'image', 'images', 'photos', 'videos', 'posted',
    # Military terms
    'military', 'forces', 'army', 'troops', 'soldiers', 'fighters',
    'strike', 'strikes', 'attack', 'attacks', 'offensive', 'defensive',
    'front', 'frontline', 'battle', 'combat', 'operations', 'operation',
    # Military acronyms that get misgeocoded to random places
    'hts', 'sdf', 'saa', 'fsa', 'ypg', 'pkk', 'pjak', 'pak',  # Syria/Kurdistan
    'saf', 'rsf', 'jnim', 'aqim', 'iswap', 'isis', 'isil',    # Africa/Sahel
    'ttp', 'bla', 'blf',                                       # Pakistan
    'pdf', 'knla', 'knu', 'kia', 'tnla', 'mndaa',             # Myanmar
    'farc', 'eln', 'agc', 'cjng', 'cds',                       # Latin America
    'irgc', 'quds',                                            # Iran
    'idf', 'hamas', 'pij',                                     # Israel/Palestine
    'fanb', 'dgcim',                                           # Venezuela
    'unifil', 'minusma', 'monusco',                            # UN missions
    'ssoa', 'splm', 'spla',                                    # South Sudan
    'fama',                                                     # Mali
    # Nationalities (not locations)
    'russian', 'ukrainian', 'syrian', 'iranian', 'turkish', 'american',
    'israeli', 'chinese', 'british', 'french', 'german', 'afghan',
    'sudanese', 'malian', 'somali', 'yemeni', 'iraqi', 'libyan',
    'venezuelan', 'colombian', 'mexican', 'pakistani', 'burmese',
    # Brand/channel names
    'war', 'noir', 'breaking', 'alert', 'urgent', 'developing',
    # Common false positives
    'people', 'group', 'groups', 'side', 'sides', 'area', 'areas',
    'region', 'regions', 'zone', 'zones', 'sector', 'sectors',
    'position', 'positions', 'location', 'locations', 'direction',
    'north', 'south', 'east', 'west', 'northern', 'southern', 'eastern', 'western',
    # Weapon calibers/models that look like coordinates
    'minigun', 'kalashnikov', 'dragunov',
}


def extract_location_names(text: str) -> List[str]:
    """Extract potential location names from text."""
    candidates = []

    # Hashtags
    for tag in HASHTAG_PATTERN.findall(text):
        if tag.lower() not in EXCLUDE_WORDS:
            candidates.append(tag)

    # Location phrases
    for phrase in LOCATION_PHRASE_PATTERN.findall(text):
        clean = phrase.strip()
        if clean.lower() not in EXCLUDE_WORDS and clean not in candidates:
            candidates.append(clean)

    # Capitalized words
    for word in CAPITALIZED_WORD_PATTERN.findall(text):
        clean = word.strip()
        if clean.lower() not in EXCLUDE_WORDS and clean not in candidates and len(clean) >= 4:
            candidates.append(clean)

    return candidates


# Countries commonly mentioned - expanded for War Noir coverage
KNOWN_COUNTRIES = {
    'ukraine', 'russia', 'syria', 'iraq', 'iran', 'turkey', 'israel',
    'palestine', 'gaza', 'lebanon', 'yemen', 'libya', 'sudan', 'ethiopia',
    'somalia', 'afghanistan', 'pakistan', 'myanmar', 'china', 'taiwan',
    'north korea', 'south korea', 'azerbaijan', 'armenia', 'georgia',
    'moldova', 'belarus', 'poland', 'romania', 'finland', 'estonia',
    'latvia', 'lithuania',
    # Latin America (War Noir covers cartel activity)
    'mexico', 'colombia', 'venezuela', 'brazil', 'ecuador', 'peru',
    'guatemala', 'honduras', 'el salvador', 'nicaragua',
    # Africa
    'nigeria', 'mali', 'burkina faso', 'niger', 'chad', 'cameroon',
    'mozambique', 'congo', 'drc',
    # Asia
    'india', 'bangladesh', 'philippines', 'indonesia', 'thailand'
}


def extract_country(text: str) -> Optional[str]:
    """
    Extract country name from text.
    Priority: hashtags first, then substring match.
    """
    # 1. Check hashtags first (highest signal for War Noir)
    for tag in HASHTAG_PATTERN.findall(text):
        tag_lower = tag.lower()
        if tag_lower in KNOWN_COUNTRIES:
            return tag.title()

    # 2. Fall back to substring match
    text_lower = text.lower()
    for country in KNOWN_COUNTRIES:
        if country in text_lower:
            return country.title()

    return None
