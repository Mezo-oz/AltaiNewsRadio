#!/usr/bin/env python3
"""
MTProto Forwarder Service

One-way bridge: monitors third-party channels → forwards to our relay channel.
Our primary scraper then scrapes ONLY the relay channel (which we control).

═══════════════════════════════════════════════════════════════════════════════
V2 UPDATE: Direct Ingest for Curated News (ANRGeopolitics)
═══════════════════════════════════════════════════════════════════════════════

Channels marked with "direct_ingest": true in sources.json are written directly
to Firebase instead of being forwarded to the relay channel. This is used for:
- ANRGeopolitics (human-curated full-text news)

These packets are tagged with:
- source_type: "curated_news"
- human_curated: true
- full_text: true

And written to: osint_packets/{country}/packets/{packet_id}

Country is auto-detected from hashtags or content (supports English + Cyrillic).
Language is auto-detected (Cyrillic = ru, else en).

Multi-part messages: If a message doesn't start with 📰, it's treated as a
continuation of the previous article and appended to the same packet.

Polling: Direct ingest channels are polled every 30 seconds to catch messages
posted by the same account (Telegram doesn't fire events for own posts).

═══════════════════════════════════════════════════════════════════════════════
V3 UPDATE: ALL messages written to OSINT packets
═══════════════════════════════════════════════════════════════════════════════

EVERY Telegram message processed by this forwarder is now written to Firebase
as an OSINT packet, regardless of whether it's:
- forwarded to relay channel
- marked as direct_ingest

This makes the forwarder the PRIMARY always-on Telegram ingest path for V1.

═══════════════════════════════════════════════════════════════════════════════

Location: /opt/mtproto_forwarder/forwarder.py

Design:
  - TEXT ONLY (no media)
  - Low and slow (jittered delays, rate-limited)
  - Full text extraction (handles expanded/embedded content)
  - Provenance header on every forwarded message
  - Daily Discord heartbeat

⚠️  SAFETY: DO NOT ADD ANY OF THE FOLLOWING (explicitly rejected):
  - ❌ Automatic backfill on startup
  - ❌ Scanning message history
  - ❌ Increasing MAX_FORWARDS_PER_MINUTE
  - ❌ Removing jitter
  - ❌ Forwarding media
  - ❌ Parallel forwarding workers
  - ❌ Bot API forwarder
  - ❌ Headless browser scraping
  - ❌ "Smart retry" loops beyond one retry
  - ❌ Any UI / admin dashboard

Dependencies:
  pip install telethon python-dotenv aiohttp firebase-admin

Environment (.env):
  TELEGRAM_API_ID=...
  TELEGRAM_API_HASH=...
  TELEGRAM_PHONE="+1..."
  RELAY_CHANNEL_INVITE="https://t.me/+aRzcEOEz0WRkYmUx"
  DISCORD_WEBHOOK_URL=...
  FIREBASE_CREDENTIALS=/path/to/service-account.json
  FIREBASE_DB_URL=https://anrtestmap-default-rtdb.firebaseio.com
"""

import os
import sys
import json
import asyncio
import hashlib
import random
import logging
import re
from datetime import datetime, timezone, timedelta
from pathlib import Path
from collections import deque
from typing import Optional, Dict, Any, List

from dotenv import load_dotenv

# Load environment
ENV_PATH = Path(__file__).parent / '.env'
load_dotenv(ENV_PATH)

# Telethon
from telethon import TelegramClient, events
from telethon.tl.types import Message, Channel
from telethon.errors import FloodWaitError

# Firebase Admin (for direct ingest)
import firebase_admin
from firebase_admin import credentials, db

# ============================================================
# CONFIGURATION
# ============================================================

TELEGRAM_API_ID = int(os.getenv('TELEGRAM_API_ID', '0'))
TELEGRAM_API_HASH = os.getenv('TELEGRAM_API_HASH', '')
TELEGRAM_PHONE = os.getenv('TELEGRAM_PHONE', '')
RELAY_CHANNEL_USERNAME = os.getenv('RELAY_CHANNEL_USERNAME', '')
DISCORD_WEBHOOK_URL = os.getenv('DISCORD_WEBHOOK_URL', '')

# Firebase config (for direct ingest)
FIREBASE_CREDENTIALS = os.getenv('FIREBASE_CREDENTIALS', './sa-mtproto.json')
FIREBASE_DB_URL = os.getenv('FIREBASE_DB_URL', 'https://anrtestmap-default-rtdb.firebaseio.com')

JITTER_MIN = int(os.getenv('JITTER_MIN_SECONDS', '30'))
JITTER_MAX = int(os.getenv('JITTER_MAX_SECONDS', '120'))
MAX_FORWARDS_PER_MINUTE = int(os.getenv('MAX_FORWARDS_PER_MINUTE', '10'))

# Polling interval for direct_ingest channels (seconds)
DIRECT_INGEST_POLL_INTERVAL = 30

# Paths
BASE_DIR = Path(__file__).parent
SESSION_DIR = BASE_DIR / 'session'
SESSION_FILE = SESSION_DIR / 'forwarder'
SOURCES_FILE = BASE_DIR / 'sources.json'
LOG_DIR = BASE_DIR / 'logs'
STATS_FILE = BASE_DIR / 'stats.json'

# Ensure directories exist
SESSION_DIR.mkdir(exist_ok=True)
LOG_DIR.mkdir(exist_ok=True)

# Logging (stdout only - systemd captures to file via StandardOutput)
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

# ============================================================
# FIREBASE INITIALIZATION (for direct ingest)
# ============================================================

_firebase_initialized = False


def init_firebase():
    """Initialize Firebase Admin SDK for direct ingest"""
    global _firebase_initialized
    if _firebase_initialized:
        return db.reference()

    try:
        cred_path = Path(FIREBASE_CREDENTIALS)
        if not cred_path.is_absolute():
            cred_path = BASE_DIR / cred_path

        if not cred_path.exists():
            logger.error(f"Firebase credentials not found: {cred_path}")
            return None

        cred = credentials.Certificate(str(cred_path))
        firebase_admin.initialize_app(cred, {
            'databaseURL': FIREBASE_DB_URL
        })
        _firebase_initialized = True
        logger.info("Firebase initialized for direct ingest")
        return db.reference()
    except Exception as e:
        logger.error(f"Firebase init failed: {e}")
        return None


# ============================================================
# RATE LIMITING
# ============================================================

class RateLimiter:
    """Token bucket rate limiter with queue"""

    def __init__(self, max_per_minute: int):
        self.max_per_minute = max_per_minute
        self.timestamps: deque = deque()
        self.queue: asyncio.Queue = asyncio.Queue()

    def can_send(self) -> bool:
        """Check if we can send now"""
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(minutes=1)

        # Remove old timestamps
        while self.timestamps and self.timestamps[0] < cutoff:
            self.timestamps.popleft()

        return len(self.timestamps) < self.max_per_minute

    def record_send(self):
        """Record a send"""
        self.timestamps.append(datetime.now(timezone.utc))

    async def wait_for_slot(self):
        """Wait until we have capacity"""
        while not self.can_send():
            await asyncio.sleep(1)


# ============================================================
# STATS TRACKING
# ============================================================

class Stats:
    """Track forwarding statistics"""

    def __init__(self):
        self.forwarded_today = 0
        self.ingested_today = 0
        self.osint_packets_today = 0  # V3: Track all OSINT packets
        self.last_message_id: Optional[int] = None
        self.last_channel: Optional[str] = None
        self.errors_today = 0
        self.day_start = datetime.now(timezone.utc).date()
        self.last_seen: Dict[str, int] = {}
        self.load()

    def load(self):
        """Load stats from file"""
        if STATS_FILE.exists():
            try:
                data = json.loads(STATS_FILE.read_text())
                saved_date = datetime.fromisoformat(data.get('day_start', '')).date()
                if saved_date == datetime.now(timezone.utc).date():
                    self.forwarded_today = data.get('forwarded_today', 0)
                    self.ingested_today = data.get('ingested_today', 0)
                    self.osint_packets_today = data.get('osint_packets_today', 0)
                    self.errors_today = data.get('errors_today', 0)
                self.last_message_id = data.get('last_message_id')
                self.last_channel = data.get('last_channel')
                self.last_seen = data.get('last_seen', {})
            except Exception as e:
                logger.warn(f"Failed to load stats: {e}")

    def save(self):
        """Save stats to file"""
        data = {
            'day_start': self.day_start.isoformat(),
            'forwarded_today': self.forwarded_today,
            'ingested_today': self.ingested_today,
            'osint_packets_today': self.osint_packets_today,
            'errors_today': self.errors_today,
            'last_message_id': self.last_message_id,
            'last_channel': self.last_channel,
            'last_seen': self.last_seen
        }
        STATS_FILE.write_text(json.dumps(data, indent=2))

    def record_forward(self, channel: str, message_id: int):
        """Record a successful forward"""
        self._check_day_rollover()
        self.forwarded_today += 1
        self.last_message_id = message_id
        self.last_channel = channel
        self.last_seen[channel] = max(self.last_seen.get(channel, 0), message_id)
        self.save()

    def record_ingest(self, channel: str, message_id: int):
        """Record a successful direct ingest"""
        self._check_day_rollover()
        self.ingested_today += 1
        self.last_message_id = message_id
        self.last_channel = channel
        self.last_seen[channel] = max(self.last_seen.get(channel, 0), message_id)
        self.save()

    def record_osint_packet(self, channel: str, message_id: int):
        """Record a successful OSINT packet write (V3)"""
        self._check_day_rollover()
        self.osint_packets_today += 1
        self.last_message_id = message_id
        self.last_channel = channel
        self.last_seen[channel] = max(self.last_seen.get(channel, 0), message_id)
        self.save()

    def should_skip_message(self, channel: str, message_id: int) -> bool:
        """Check if message was already forwarded (for restart idempotency)"""
        return message_id <= self.last_seen.get(channel, 0)

    def record_error(self):
        """Record an error"""
        self._check_day_rollover()
        self.errors_today += 1
        self.save()

    def _check_day_rollover(self):
        """Reset counters on new day"""
        today = datetime.now(timezone.utc).date()
        if today != self.day_start:
            self.forwarded_today = 0
            self.ingested_today = 0
            self.osint_packets_today = 0
            self.errors_today = 0
            self.day_start = today

    def daily_hash(self) -> str:
        """Generate daily verification hash"""
        data = f"{self.day_start.isoformat()}|{self.forwarded_today}|{self.ingested_today}|{self.osint_packets_today}|{self.last_message_id}"
        return hashlib.sha256(data.encode()).hexdigest()[:16]


# ============================================================
# SOURCE LOADING
# ============================================================

def load_sources() -> List[Dict]:
    """Load Telegram sources from sources.json"""
    if not SOURCES_FILE.exists():
        logger.error(f"Sources file not found: {SOURCES_FILE}")
        return []

    try:
        data = json.loads(SOURCES_FILE.read_text())

        telegram_sources = data.get("telegram", [])
        if not isinstance(telegram_sources, list):
            raise ValueError("sources.json: 'telegram' must be a list")

        sources: List[Dict] = []

        for src in telegram_sources:
            if not isinstance(src, dict):
                raise ValueError(f"Invalid source entry (not dict): {src}")

            if not src.get("enabled", False):
                continue

            if "id" not in src or "region" not in src:
                raise ValueError(f"Invalid source entry (missing id/region): {src}")

            sources.append(src)

        logger.info(f"Loaded {len(sources)} Telegram source channels")
        return sources

    except Exception as e:
        logger.error(f"Failed to load sources: {e}")
        return []


# ============================================================
# TEXT EXTRACTION
# ============================================================

def extract_full_text(message: Message) -> Optional[str]:
    """
    Extract complete message text.

    Handles:
    - Full message body (message.message / message.raw_text)
    - Expanded/embedded content
    - Unicode preservation
    - Line break preservation

    NO TRUNCATION. EVER.
    """
    if not message:
        return None

    text = message.raw_text or message.message or ''

    if not text.strip():
        return None

    lines = text.split('\n')
    cleaned_lines = [' '.join(line.split()) for line in lines]
    text = '\n'.join(cleaned_lines)

    while '\n\n\n' in text:
        text = text.replace('\n\n\n', '\n\n')

    return text.strip()


def get_channel_username(entity) -> str:
    """Get username from channel entity"""
    if hasattr(entity, 'username') and entity.username:
        return entity.username
    if hasattr(entity, 'id'):
        return str(entity.id)
    return 'unknown'


# ============================================================
# LANGUAGE DETECTION
# ============================================================

def detect_language(text: str) -> str:
    """
    Auto-detect language based on character set.
    Returns 'ru' for Cyrillic-heavy text, 'en' otherwise.
    """
    if not text:
        return "en"
    
    # Count Cyrillic characters (Russian + Ukrainian)
    cyrillic_pattern = re.compile(r'[а-яА-ЯёЁіІїЇєЄґҐ]')
    cyrillic_count = len(cyrillic_pattern.findall(text))
    
    # Count Latin characters
    latin_pattern = re.compile(r'[a-zA-Z]')
    latin_count = len(latin_pattern.findall(text))
    
    # If more Cyrillic than Latin, it's Russian/Ukrainian
    if cyrillic_count > latin_count:
        return "ru"
    
    return "en"


# ============================================================
# CURATED NEWS PARSING (for ANRGeopolitics)
# ============================================================

def parse_curated_article(text: str) -> Dict[str, Any]:
    """
    Parse structured article from ANRGeopolitics post format.

    Attempts to extract:
    - outlet (source name)
    - title (headline)
    - url (article link)
    - tags (hashtags)

    Handles various formats flexibly.
    """
    result = {}

    if not text:
        return result

    lines = text.strip().split('\n')

    # Try to extract outlet from first line (often has emoji prefix)
    if lines:
        outlet_line = lines[0].strip()
        # Remove common news emojis
        outlet = re.sub(r'^[📰🗞️📢🔴⚡️🚨]+\s*', '', outlet_line).strip()
        # If it's short and doesn't look like a sentence, it's probably the outlet
        if outlet and len(outlet) < 50 and not outlet.endswith('.'):
            result["outlet"] = outlet

    # Try to extract title from "Title:" line or headline patterns
    for line in lines[:5]:
        if line.lower().startswith('title:'):
            result["title"] = line.split(':', 1)[1].strip()
            break
        if line.lower().startswith('headline:'):
            result["title"] = line.split(':', 1)[1].strip()
            break

    # If no explicit title, use first substantial line after outlet
    if "title" not in result and len(lines) > 1:
        for line in lines[1:5]:
            clean = line.strip()
            if clean and len(clean) > 20 and not clean.startswith('http'):
                result["title"] = clean[:200]
                break

    # Extract URL
    url_match = re.search(r'https?://[^\s<>"]+', text)
    if url_match:
        result["url"] = url_match.group(0).rstrip('.,;:)')

    # Extract hashtags as tags
    tags = re.findall(r'#(\w+)', text.lower())
    if tags:
        result["tags"] = list(set(tags))

    return result


# ============================================================
# COUNTRY DETECTION
# ============================================================

COUNTRY_ALIASES = {
    # ==================== ENGLISH ====================
    # Direct matches
    "ukraine": "ukraine",
    "russia": "russia",
    "sudan": "sudan",
    "israel": "israel",
    "gaza": "gaza",
    "palestine": "gaza",
    "iran": "iran",
    "china": "china",
    "taiwan": "taiwan",
    "syria": "syria",
    "yemen": "yemen",
    "lebanon": "lebanon",
    "venezuela": "venezuela",
    "myanmar": "myanmar",
    "burma": "myanmar",
    "ethiopia": "ethiopia",
    "libya": "libya",
    "somalia": "somalia",
    "afghanistan": "afghanistan",
    "pakistan": "pakistan",
    "india": "india",
    "northkorea": "north_korea",
    "dprk": "north_korea",
    "southkorea": "south_korea",
    "korea": "south_korea",
    "turkey": "turkey",
    "turkiye": "turkey",
    "iraq": "iraq",
    "egypt": "egypt",
    "saudiarabia": "saudi_arabia",
    "saudi": "saudi_arabia",
    "uae": "uae",
    "emirates": "uae",
    "qatar": "qatar",
    "jordan": "jordan",
    "morocco": "morocco",
    "algeria": "algeria",
    "tunisia": "tunisia",
    "nigeria": "nigeria",
    "southafrica": "south_africa",
    "kenya": "kenya",
    "congo": "congo",
    "drc": "congo",
    "mali": "mali",
    "niger": "niger",
    "chad": "chad",
    "cameroon": "cameroon",
    "senegal": "senegal",
    "mozambique": "mozambique",
    "zimbabwe": "zimbabwe",
    "angola": "angola",
    "tanzania": "tanzania",
    "uganda": "uganda",
    "rwanda": "rwanda",
    "burundi": "burundi",
    "eritrea": "eritrea",
    "djibouti": "djibouti",
    "mexico": "mexico",
    "brazil": "brazil",
    "argentina": "argentina",
    "colombia": "colombia",
    "peru": "peru",
    "chile": "chile",
    "ecuador": "ecuador",
    "bolivia": "bolivia",
    "cuba": "cuba",
    "haiti": "haiti",
    "nicaragua": "nicaragua",
    "honduras": "honduras",
    "guatemala": "guatemala",
    "elsalvador": "el_salvador",
    "panama": "panama",
    "philippines": "philippines",
    "indonesia": "indonesia",
    "malaysia": "malaysia",
    "singapore": "singapore",
    "thailand": "thailand",
    "vietnam": "vietnam",
    "cambodia": "cambodia",
    "laos": "laos",
    "bangladesh": "bangladesh",
    "srilanka": "sri_lanka",
    "nepal": "nepal",
    "japan": "japan",
    "mongolia": "mongolia",
    "kazakhstan": "kazakhstan",
    "uzbekistan": "uzbekistan",
    "turkmenistan": "turkmenistan",
    "kyrgyzstan": "kyrgyzstan",
    "tajikistan": "tajikistan",
    "azerbaijan": "azerbaijan",
    "armenia": "armenia",
    "georgia": "georgia",
    "belarus": "belarus",
    "moldova": "moldova",
    "poland": "poland",
    "hungary": "hungary",
    "romania": "romania",
    "bulgaria": "bulgaria",
    "serbia": "serbia",
    "kosovo": "kosovo",
    "bosnia": "bosnia",
    "croatia": "croatia",
    "slovenia": "slovenia",
    "montenegro": "montenegro",
    "albania": "albania",
    "northmacedonia": "north_macedonia",
    "macedonia": "north_macedonia",
    "greece": "greece",
    "cyprus": "cyprus",
    # Western/Central Europe
    "switzerland": "switzerland",
    "swiss": "switzerland",
    "germany": "germany",
    "german": "germany",
    "france": "france",
    "french": "france",
    "italy": "italy",
    "italian": "italy",
    "spain": "spain",
    "spanish": "spain",
    "portugal": "portugal",
    "netherlands": "netherlands",
    "dutch": "netherlands",
    "belgium": "belgium",
    "austria": "austria",
    "czech": "czech_republic",
    "czechia": "czech_republic",
    "slovakia": "slovakia",
    "uk": "uk",
    "britain": "uk",
    "british": "uk",
    "england": "uk",
    "scotland": "uk",
    "wales": "uk",
    "ireland": "ireland",
    "finland": "finland",
    "sweden": "sweden",
    "norway": "norway",
    "denmark": "denmark",
    "iceland": "iceland",
    "estonia": "estonia",
    "latvia": "latvia",
    "lithuania": "lithuania",
    # English adjective forms
    "ukrainian": "ukraine",
    "russian": "russia",
    "sudanese": "sudan",
    "israeli": "israel",
    "palestinian": "gaza",
    "iranian": "iran",
    "chinese": "china",
    "taiwanese": "taiwan",
    "syrian": "syria",
    "yemeni": "yemen",
    "lebanese": "lebanon",
    "venezuelan": "venezuela",
    "turkish": "turkey",
    "iraqi": "iraq",
    "egyptian": "egypt",
    "afghan": "afghanistan",
    "pakistani": "pakistan",
    "indian": "india",

    # ==================== CYRILLIC (Russian) ====================
    # Ukraine
    "украина": "ukraine",
    "украины": "ukraine",
    "украине": "ukraine",
    "украину": "ukraine",
    "украинск": "ukraine",
    "всу": "ukraine",  # Ukrainian Armed Forces
    "зсу": "ukraine",  # Ukrainian Armed Forces (Ukrainian)
    "киев": "ukraine",
    "київ": "ukraine",
    # Russia
    "россия": "russia",
    "россии": "russia",
    "россию": "russia",
    "российск": "russia",
    "рф": "russia",
    "москва": "russia",
    "кремл": "russia",
    # Sudan
    "судан": "sudan",
    "судана": "sudan",
    "судане": "sudan",
    # Israel/Gaza
    "израиль": "israel",
    "израиля": "israel",
    "израиле": "israel",
    "израильск": "israel",
    "газа": "gaza",
    "газы": "gaza",
    "газе": "gaza",
    "палестин": "gaza",
    "хамас": "gaza",
    # Iran
    "иран": "iran",
    "ирана": "iran",
    "иране": "iran",
    "иранск": "iran",
    "тегеран": "iran",
    # China
    "китай": "china",
    "китая": "china",
    "китае": "china",
    "китайск": "china",
    "пекин": "china",
    "кнр": "china",
    # Taiwan
    "тайван": "taiwan",
    "тайвань": "taiwan",
    "тайваня": "taiwan",
    # Syria
    "сирия": "syria",
    "сирии": "syria",
    "сирию": "syria",
    "сирийск": "syria",
    "дамаск": "syria",
    # Yemen
    "йемен": "yemen",
    "йемена": "yemen",
    "йемене": "yemen",
    "хусит": "yemen",
    "хути": "yemen",
    # Lebanon
    "ливан": "lebanon",
    "ливана": "lebanon",
    "ливане": "lebanon",
    "ливанск": "lebanon",
    "хезболла": "lebanon",
    "хизболла": "lebanon",
    "бейрут": "lebanon",
    # Turkey
    "турция": "turkey",
    "турции": "turkey",
    "турцию": "turkey",
    "турецк": "turkey",
    "анкара": "turkey",
    # Iraq
    "ирак": "iraq",
    "ирака": "iraq",
    "ираке": "iraq",
    "иракск": "iraq",
    "багдад": "iraq",
    # Egypt
    "египет": "egypt",
    "египта": "egypt",
    "египте": "egypt",
    "египетск": "egypt",
    "каир": "egypt",
    # Afghanistan
    "афганистан": "afghanistan",
    "афганистана": "afghanistan",
    "афганистане": "afghanistan",
    "афганск": "afghanistan",
    "талибан": "afghanistan",
    "талибы": "afghanistan",
    "кабул": "afghanistan",
    # Pakistan
    "пакистан": "pakistan",
    "пакистана": "pakistan",
    "пакистане": "pakistan",
    "пакистанск": "pakistan",
    # India
    "индия": "india",
    "индии": "india",
    "индию": "india",
    "индийск": "india",
    # North Korea
    "кндр": "north_korea",
    "пхеньян": "north_korea",
    "северная корея": "north_korea",
    "северной кореи": "north_korea",
    # South Korea
    "южная корея": "south_korea",
    "южной кореи": "south_korea",
    "сеул": "south_korea",
    # Belarus
    "беларусь": "belarus",
    "беларуси": "belarus",
    "белоруссия": "belarus",
    "белоруссии": "belarus",
    "минск": "belarus",
    # Georgia
    "грузия": "georgia",
    "грузии": "georgia",
    "грузию": "georgia",
    "грузинск": "georgia",
    "тбилиси": "georgia",
    # Armenia
    "армения": "armenia",
    "армении": "armenia",
    "армению": "armenia",
    "армянск": "armenia",
    "ереван": "armenia",
    # Azerbaijan
    "азербайджан": "azerbaijan",
    "азербайджана": "azerbaijan",
    "азербайджане": "azerbaijan",
    "азербайджанск": "azerbaijan",
    "баку": "azerbaijan",
    # Moldova
    "молдова": "moldova",
    "молдовы": "moldova",
    "молдове": "moldova",
    "молдавия": "moldova",
    "кишинев": "moldova",
    # Kazakhstan
    "казахстан": "kazakhstan",
    "казахстана": "kazakhstan",
    "казахстане": "kazakhstan",
    "астана": "kazakhstan",
    # Uzbekistan
    "узбекистан": "uzbekistan",
    "узбекистана": "uzbekistan",
    "ташкент": "uzbekistan",
    # Poland
    "польша": "poland",
    "польши": "poland",
    "польше": "poland",
    "польск": "poland",
    "варшава": "poland",
    # Serbia
    "сербия": "serbia",
    "сербии": "serbia",
    "сербию": "serbia",
    "сербск": "serbia",
    "белград": "serbia",
    # Libya
    "ливия": "libya",
    "ливии": "libya",
    "ливию": "libya",
    "ливийск": "libya",
    # Ethiopia
    "эфиопия": "ethiopia",
    "эфиопии": "ethiopia",
    # Somalia
    "сомали": "somalia",
    # Venezuela
    "венесуэла": "venezuela",
    "венесуэлы": "venezuela",
    "венесуэле": "venezuela",
    "каракас": "venezuela",
    # Myanmar
    "мьянма": "myanmar",
    "мьянмы": "myanmar",
    "бирма": "myanmar",
    "бирмы": "myanmar",
    
    # ==================== CYRILLIC (Western/Central Europe) ====================
    # Switzerland
    "швейцария": "switzerland",
    "швейцарии": "switzerland",
    "швейцарию": "switzerland",
    "швейцарск": "switzerland",
    "берн": "switzerland",
    "цюрих": "switzerland",
    "женева": "switzerland",
    # Germany
    "германия": "germany",
    "германии": "germany",
    "германию": "germany",
    "германск": "germany",
    "берлин": "germany",
    "фрг": "germany",
    # France
    "франция": "france",
    "франции": "france",
    "францию": "france",
    "французск": "france",
    "париж": "france",
    # UK
    "британия": "uk",
    "британии": "uk",
    "британск": "uk",
    "великобритания": "uk",
    "великобритании": "uk",
    "англия": "uk",
    "англии": "uk",
    "лондон": "uk",
    # Italy
    "италия": "italy",
    "италии": "italy",
    "италию": "italy",
    "итальянск": "italy",
    "рим": "italy",
    # Spain
    "испания": "spain",
    "испании": "spain",
    "испанию": "spain",
    "испанск": "spain",
    "мадрид": "spain",
    # Austria
    "австрия": "austria",
    "австрии": "austria",
    "австрию": "austria",
    "австрийск": "austria",
    "вена": "austria",
    # Netherlands
    "нидерланды": "netherlands",
    "нидерландов": "netherlands",
    "нидерландах": "netherlands",
    "голландия": "netherlands",
    "голландии": "netherlands",
    "амстердам": "netherlands",

    # ==================== CYRILLIC (Ukrainian) ====================
    "україна": "ukraine",
    "україни": "ukraine",
    "україні": "ukraine",
    "українськ": "ukraine",
    "росія": "russia",
    "росії": "russia",
    "російськ": "russia",
}


# ============================================================
# LOCATION-FIRST COUNTRY DETECTION (V1)
# ============================================================
# 
# Priority order:
# 1. Explicit event location phrases (highest priority)
# 2. Hashtag-based detection
# 3. Fallback alias detection
# 4. Default to "global"
#
# Nationality mentions do NOT set country.
# ============================================================

# Cyrillic word pattern (since \w doesn't match Cyrillic by default)
CYRILLIC_WORD = r'[а-яА-ЯёЁіІїЇєЄґҐ]+'
LATIN_WORD = r'[a-zA-Z]+'

# Word boundary for Cyrillic (require space or start of string before preposition)
WB = r'(?:^|\s)'

# Location indicator phrases (Russian/Cyrillic)
LOCATION_PATTERNS_RU = [
    # "in [country]" patterns - require word boundary before preposition
    rf'{WB}в\s+({CYRILLIC_WORD})',           # в Швейцарии, в России
    rf'{WB}на\s+({CYRILLIC_WORD})',          # на Украине, на курорте
    rf'{WB}из\s+({CYRILLIC_WORD})',          # из России (from Russia)
    
    # Explicit event location phrases
    rf'произошл[оаи]\s+в\s+({CYRILLIC_WORD})',      # произошло в Швейцарии
    rf'случил[оаи]сь?\s+в\s+({CYRILLIC_WORD})',     # случилось в Москве
    rf'{WB}в\s+городе\s+({CYRILLIC_WORD})',          # в городе Берн
    rf'{WB}на\s+территории\s+({CYRILLIC_WORD})',     # на территории России
    rf'{WB}на\s+курорте\s+в\s+({CYRILLIC_WORD})',    # на курорте в Швейцарии
    rf'столиц[ае]\s+({CYRILLIC_WORD})',              # столице России
]

# Location indicator phrases (English)
LOCATION_PATTERNS_EN = [
    rf'\bin\s+({LATIN_WORD})',                      # in Switzerland
    rf'\bat\s+(?:the\s+)?({LATIN_WORD})',           # at the resort
    rf'happened\s+in\s+({LATIN_WORD})',             # happened in France
    rf'occurred\s+in\s+({LATIN_WORD})',             # occurred in Germany
    rf'took\s+place\s+in\s+({LATIN_WORD})',         # took place in Italy
    rf'\bin\s+the\s+city\s+of\s+({LATIN_WORD})',    # in the city of Berlin
    rf'(?:fire|explosion|attack|incident)\s+in\s+({LATIN_WORD})',  # fire in Switzerland
]

# Nationality patterns to EXCLUDE from country detection
# These indicate WHO, not WHERE
NATIONALITY_EXCLUSION_PATTERNS = [
    # Russian patterns
    rf'граждан[еыа]?\s+({CYRILLIC_WORD})',           # граждане Израиля (citizens of Israel)
    rf'жител[ьией]+\s+({CYRILLIC_WORD})',            # жители России (residents of)
    rf'подданн[ыхые]+\s+({CYRILLIC_WORD})',          # подданных Великобритании (subjects of)
    rf'выходц[ыев]+\s+из\s+({CYRILLIC_WORD})',       # выходцы из Франции (from France)
    rf'турист[ыов]+\s+из\s+({CYRILLIC_WORD})',       # туристы из Германии (tourists from)
    rf'гражданство\s+({CYRILLIC_WORD})',             # гражданство Израиля (citizenship of)
    
    # English patterns  
    rf'\bcitizens?\s+of\s+({LATIN_WORD})',          # citizens of Israel
    rf'\bnationals?\s+of\s+({LATIN_WORD})',         # nationals of France
    rf'\bresidents?\s+of\s+({LATIN_WORD})',         # residents of Germany
    rf'\btourists?\s+from\s+({LATIN_WORD})',        # tourists from UK
    rf'\bfrom\s+({LATIN_WORD})\s+(?:and|,)',        # from Israel and UK (in victim lists)
]


def detect_event_location(text: str) -> Optional[str]:
    """
    Detect the PRIMARY EVENT LOCATION from text.
    
    This function looks for explicit location phrases that indicate
    WHERE something happened, not WHO was involved.
    
    Returns country slug if found, None otherwise.
    
    Examples:
    - "пожар в Швейцарии" → "switzerland"
    - "fire in Switzerland" → "switzerland"
    - "граждане Израиля" → None (nationality, not location)
    """
    text_lower = text.lower()
    
    # First, find all nationality mentions to exclude them
    nationality_matches = set()
    for pattern in NATIONALITY_EXCLUSION_PATTERNS:
        for match in re.finditer(pattern, text_lower):
            # Get the position of the country word
            nationality_matches.add(match.start())
    
    # Try Russian location patterns first (higher priority for Russian content)
    for pattern in LOCATION_PATTERNS_RU:
        for match in re.finditer(pattern, text_lower):
            # Skip if this overlaps with a nationality mention
            if any(abs(match.start() - nm) < 20 for nm in nationality_matches):
                continue
                
            captured = match.group(1) if match.lastindex else None
            if captured:
                # Check if captured word matches a country alias
                captured_clean = captured.strip().lower()
                
                # Direct alias match
                if captured_clean in COUNTRY_ALIASES:
                    return COUNTRY_ALIASES[captured_clean]
                
                # Partial stem match for Cyrillic
                for alias, country in COUNTRY_ALIASES.items():
                    if len(alias) >= 4 and (alias in captured_clean or captured_clean in alias):
                        return country
    
    # Try English location patterns
    for pattern in LOCATION_PATTERNS_EN:
        for match in re.finditer(pattern, text_lower):
            if any(abs(match.start() - nm) < 20 for nm in nationality_matches):
                continue
                
            captured = match.group(1) if match.lastindex else None
            if captured:
                captured_clean = captured.strip().lower()
                if captured_clean in COUNTRY_ALIASES:
                    return COUNTRY_ALIASES[captured_clean]
    
    return None


def detect_country(tags: List[str], text: str) -> str:
    """
    Detect country from hashtags or content.
    
    LOCATION-FIRST LOGIC (V1):
    1. Check hashtags (highest explicit signal)
    2. Detect event location from text (WHERE it happened)
    3. Fallback to first country alias mention
    4. Default to "global"
    
    Nationality mentions (граждане X, citizens of X) do NOT set country.
    
    Returns lowercase country slug.
    """
    # ════════════════════════════════════════════════════════════════════════
    # PRIORITY 1: Hashtags (explicit user tagging)
    # ════════════════════════════════════════════════════════════════════════
    for tag in tags:
        tag_lower = tag.lower().replace('_', '').replace('-', '')
        if tag_lower in COUNTRY_ALIASES:
            return COUNTRY_ALIASES[tag_lower]

    # ════════════════════════════════════════════════════════════════════════
    # PRIORITY 2: Event location detection (WHERE it happened)
    # ════════════════════════════════════════════════════════════════════════
    event_location = detect_event_location(text)
    if event_location:
        return event_location

    # ════════════════════════════════════════════════════════════════════════
    # PRIORITY 3: Fallback to first country alias (legacy behavior)
    # But skip if it looks like a nationality mention
    # ════════════════════════════════════════════════════════════════════════
    text_lower = text.lower()
    
    # Build set of positions that are nationality mentions (to skip)
    skip_positions = set()
    for pattern in NATIONALITY_EXCLUSION_PATTERNS:
        for match in re.finditer(pattern, text_lower):
            # Mark a range around the match to skip
            skip_positions.update(range(max(0, match.start() - 5), match.end() + 5))
    
    for alias, country in COUNTRY_ALIASES.items():
        # Find alias in text
        match = re.search(rf'(?:^|[\s\.,;:!?\(\)\[\]])({re.escape(alias)})(?:[\s\.,;:!?\(\)\[\]]|$)', text_lower)
        if match:
            # Skip if this is in a nationality context
            if match.start() in skip_positions:
                continue
            return country
        
        # Cyrillic stem matching (but not in nationality context)
        if len(alias) >= 4:
            pos = text_lower.find(alias)
            if pos >= 0 and pos not in skip_positions:
                return country

    # ════════════════════════════════════════════════════════════════════════
    # FALLBACK: Global (no location determined)
    # ════════════════════════════════════════════════════════════════════════
    return "global"


# ============================================================
# MESSAGE FORMATTING (for relay)
# ============================================================

def format_relay_message(
    text: str,
    channel: str,
    message_id: int,
    timestamp: datetime
) -> str:
    """
    Format message for relay channel.

    [SRC=rybar | MSG=12345 | UTC=2025-12-19T18:02:11Z]
    <full extracted text here>

    (Original: https://t.me/rybar/12345)
    """
    utc_str = timestamp.strftime('%Y-%m-%dT%H:%M:%SZ')

    header = f"[SRC={channel} | MSG={message_id} | UTC={utc_str}]"
    footer = f"(Original: https://t.me/{channel}/{message_id})"

    return f"{header}\n{text}\n\n{footer}"


# ============================================================
# DISCORD HEARTBEAT
# ============================================================

async def send_discord_heartbeat(stats: Stats):
    """Send daily heartbeat to Discord"""
    if not DISCORD_WEBHOOK_URL:
        logger.info("Discord webhook not configured, skipping heartbeat")
        return

    try:
        import aiohttp

        daily_hash = stats.daily_hash()

        embed = {
            "title": "📡 MTProto Forwarder Heartbeat",
            "color": 0x00ff00 if stats.errors_today == 0 else 0xffaa00,
            "fields": [
                {"name": "Forwarded (24h)", "value": str(stats.forwarded_today), "inline": True},
                {"name": "Direct Ingested (24h)", "value": str(stats.ingested_today), "inline": True},
                {"name": "OSINT Packets (24h)", "value": str(stats.osint_packets_today), "inline": True},
                {"name": "Errors (24h)", "value": str(stats.errors_today), "inline": True},
                {"name": "Last Channel", "value": stats.last_channel or "N/A", "inline": True},
                {"name": "Daily Hash", "value": f"`{daily_hash}`", "inline": False},
            ],
            "footer": {"text": "Altai MTProto Forwarder v3"},
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

        payload = {"embeds": [embed]}

        async with aiohttp.ClientSession() as session:
            async with session.post(DISCORD_WEBHOOK_URL, json=payload) as resp:
                if resp.status == 204:
                    logger.info("Discord heartbeat sent successfully")
                else:
                    logger.warn(f"Discord heartbeat failed: {resp.status}")

    except Exception as e:
        logger.error(f"Discord heartbeat error: {e}")


# ============================================================
# MAIN FORWARDER
# ============================================================

class Forwarder:
    """Main forwarder service"""

    def __init__(self):
        self.client: Optional[TelegramClient] = None
        self.relay_channel = None
        self.rate_limiter = RateLimiter(MAX_FORWARDS_PER_MINUTE)
        self.stats = Stats()
        self.sources: Dict[str, dict] = {}
        self.running = True
        self.last_heartbeat: Optional[datetime] = None
        self.service_start_time: datetime = datetime.now(timezone.utc)
        self.firebase_ref = None
        self.handlers_registered = False  # Guard against duplicate handler registration
        self.processed_messages = set()  # Dedup guard: (channel, message_id) tuples

    async def start(self):
        """Initialize and start the forwarder"""
        logger.info("=" * 60)
        logger.info("MTProto Forwarder Service v3 Starting")
        logger.info("=" * 60)

        # Validate config
        if not TELEGRAM_API_ID or not TELEGRAM_API_HASH:
            logger.error("Missing TELEGRAM_API_ID or TELEGRAM_API_HASH")
            sys.exit(1)

        if not RELAY_CHANNEL_USERNAME:
            logger.error("Missing RELAY_CHANNEL_USERNAME")
            sys.exit(1)

        # Load sources
        raw_sources = load_sources()
        if not raw_sources:
            logger.error("No source channels configured")
            sys.exit(1)

        # Normalize into dict keyed by channel username
        self.sources = {}
        direct_ingest_count = 0

        for src in raw_sources:
            if not isinstance(src, dict):
                raise ValueError(f"Invalid source entry (expected dict): {src}")

            channel = src["id"]

            self.sources[channel] = {
                "username": channel,
                "region": src.get("region", "unknown"),
                "direct_ingest": src.get("direct_ingest", False),
                "source_type": src.get("source_type", "automated_osint"),
                "human_curated": src.get("human_curated", False),
                "full_text": src.get("full_text", False),
            }

            if src.get("direct_ingest"):
                direct_ingest_count += 1

        logger.info(f"Loaded {len(self.sources)} source channels ({direct_ingest_count} direct ingest)")

        # ════════════════════════════════════════════════════════════════════════
        # V3: ALWAYS initialize Firebase for OSINT packet writes
        # ════════════════════════════════════════════════════════════════════════
        self.firebase_ref = init_firebase()
        if not self.firebase_ref:
            logger.error("Firebase init failed - OSINT packets will not be written!")
            # Continue anyway - relay forwarding will still work
        else:
            logger.info("Firebase initialized - all messages will be written as OSINT packets")

        # Initialize Telegram client
        self.client = TelegramClient(str(SESSION_FILE), TELEGRAM_API_ID, TELEGRAM_API_HASH)
        await self.client.start(phone=TELEGRAM_PHONE)
        logger.info("Telegram client connected")

        # Join relay channel
        try:
            self.relay_channel = await self.client.get_entity(RELAY_CHANNEL_USERNAME)
            logger.info(f"Connected to relay channel: {get_channel_username(self.relay_channel)}")
        except Exception as e:
            logger.error(f"Failed to connect to relay channel: {e}")
            sys.exit(1)

        # Join source channels
        for channel, config in self.sources.items():
            try:
                try:
                    await self.client.get_dialogs()
                    entity = await self.client.get_entity(channel)
                    logger.info(f"Monitoring: {channel} ({'direct ingest' if config['direct_ingest'] else 'relay'})")
                except Exception as e:
                    try:
                        await self.client.join_channel(channel)
                        logger.info(f"Joined: {channel}")
                    except Exception as join_err:
                        if 'already' not in str(join_err).lower():
                            logger.warn(f"Could not join {channel}: {join_err}")
            except Exception as e:
                logger.warn(f"Failed to monitor {channel}: {e}")

        # Register event handler for all sources (ONCE ONLY)
        source_ids = list(self.sources.keys())

        if not self.handlers_registered:
            @self.client.on(events.NewMessage(chats=source_ids))
            async def handler(event):
                await self.on_new_message(event)
            
            self.handlers_registered = True
            logger.info(f"Registered NewMessage handler for {len(source_ids)} channels")

        logger.info(f"Listening for messages from {len(self.sources)} channels")
        logger.info(f"Jitter: {JITTER_MIN}-{JITTER_MAX}s, Max rate: {MAX_FORWARDS_PER_MINUTE}/min")

        # Start polling task for direct_ingest channels (catches own posts)
        asyncio.create_task(self.poll_direct_ingest_channels())

        # Run until stopped
        await self.client.run_until_disconnected()

    async def poll_direct_ingest_channels(self):
        """Poll direct_ingest channels for new messages (catches own posts)"""
        await asyncio.sleep(10)  # Wait for startup to complete

        logger.info(f"[Poll] Starting polling for direct_ingest channels (every {DIRECT_INGEST_POLL_INTERVAL}s)")

        while self.running:
            try:
                for channel, config in self.sources.items():
                    if not config.get("direct_ingest"):
                        continue

                    try:
                        entity = await self.client.get_entity(channel)
                        messages = []
                        async for message in self.client.iter_messages(entity, limit=5):
                            messages.append(message)
                        # Process oldest first for correct multi-part ordering
                        for message in reversed(messages):
                            # Skip if already processed
                            if self.stats.should_skip_message(channel, message.id):
                                continue

                            # Skip old messages
                            if message.date.replace(tzinfo=timezone.utc) < self.service_start_time:
                                continue

                            # Skip non-text
                            text = extract_full_text(message)
                            if not text:
                                continue

                            logger.info(f"[Poll] New message: {channel}/{message.id} ({len(text)} chars)")

                            await self.write_osint_packet(
                                channel=channel,
                                message_id=message.id,
                                timestamp=message.date.replace(tzinfo=timezone.utc),
                                text=text,
                                source=config
                            )
                    except Exception as e:
                        logger.error(f"[Poll] Error checking {channel}: {e}")

            except Exception as e:
                logger.error(f"[Poll] Error in polling loop: {e}")

            await asyncio.sleep(DIRECT_INGEST_POLL_INTERVAL)

    # ════════════════════════════════════════════════════════════════════════════
    # V3: OSINT PACKET WRITER - Called for ALL messages
    # ════════════════════════════════════════════════════════════════════════════
    
    async def write_osint_packet(
        self,
        channel: str,
        message_id: int,
        timestamp: datetime,
        text: str,
        source: Dict
    ):
        """
        Write normalized OSINT packet to Firebase.
        
        Called for EVERY Telegram message, regardless of routing.
        This is the V1 canonical write path.
        """
        if not self.firebase_ref:
            logger.debug(f"Firebase not initialized, skipping OSINT packet for {channel}/{message_id}")
            return

        try:
            # Detect region from content
            tags = re.findall(r'#(\w+)', text.lower())
            region = detect_country(tags, text)
            
            # Fall back to source config region if detection fails
            if region == "global" and source.get("region") and source["region"] != "unknown":
                region = source["region"]
            
            packet_id = f"tg_{channel}_{message_id}"

            packet = {
                "id": packet_id,
                "source_type": "telegram",
                "source_channel": channel,
                "source_id": f"telegram:{channel}",
                "region": region,
                "language": detect_language(text),
                "text": text,
                "timestamp": int(timestamp.timestamp() * 1000),
                "ingested_at": int(datetime.now(timezone.utc).timestamp() * 1000),
                "extraction_method": "mtproto_forwarder_v3",
                "origin": "telegram_primary",
                "content_hash": hashlib.sha256(text.encode()).hexdigest(),
                "human_curated": source.get("human_curated", False),
                "full_text": True,
                "telegram_url": f"https://t.me/{channel}/{message_id}",
            }

            self.firebase_ref.child(f"osint_packets/{region}/packets/{packet_id}").set(packet)

            self.stats.record_osint_packet(channel, message_id)
            logger.info(f"✓ OSINT packet: {channel}/{message_id} → osint_packets/{region}/packets/{packet_id}")

        except Exception as e:
            logger.error(f"Failed to write OSINT packet for {channel}/{message_id}: {e}")
            # Don't record as error - this is best-effort alongside primary routing

    async def on_new_message(self, event):
        """Handle new message from monitored channel"""
        try:
            message: Message = event.message
            chat = await event.get_chat()

            # GUARDS: Only process pure channel posts
            if not isinstance(chat, Channel):
                return

            # Get source early to check direct_ingest
            channel = get_channel_username(chat)
            message_id = message.id
            
            # ════════════════════════════════════════════════════════════════════
            # HARD DEDUP: Prevent double processing from duplicate handlers
            # ════════════════════════════════════════════════════════════════════
            dedup_key = (channel, message_id)
            if dedup_key in self.processed_messages:
                logger.debug(f"[DEDUP] Skipping duplicate: {channel}/{message_id}")
                return
            self.processed_messages.add(dedup_key)
            
            # Prevent memory leak: cap at 10000 entries
            if len(self.processed_messages) > 10000:
                # Remove oldest half
                to_remove = list(self.processed_messages)[:5000]
                for key in to_remove:
                    self.processed_messages.discard(key)
            
            source = self.sources.get(channel)

            # Skip own messages UNLESS it's a direct_ingest channel (ANRGeopolitics)
            if message.out and not (source and source.get("direct_ingest")):
                return
            if message.reply_to:
                return
            if message.action:
                return
            if message.forward:
                return

            # Skip messages older than service start
            if message.date.replace(tzinfo=timezone.utc) < self.service_start_time:
                return

            if not source:
                logger.warning(f"Dropping message from unknown source: {channel}")
                return

            message_id = message.id
            timestamp = message.date.replace(tzinfo=timezone.utc)

            # Skip if already processed
            if self.stats.should_skip_message(channel, message_id):
                logger.debug(f"Skipping already-processed: {channel}/{message_id}")
                return

            # Extract text
            text = extract_full_text(message)
            if not text:
                logger.debug(f"Skipping {channel}/{message_id}: no text")
                return

            logger.info(f"New message: {channel}/{message_id} ({len(text)} chars)")

            # ════════════════════════════════════════════════════════════════════
            # V3: Write OSINT packet for ALL messages (single write path)
            # ════════════════════════════════════════════════════════════════════
            await self.write_osint_packet(
                channel=channel,
                message_id=message_id,
                timestamp=timestamp,
                text=text,
                source=source
            )

            # Route to relay if not direct_ingest (relay forwarding still useful for audit)
            if not source.get("direct_ingest"):
                region = source.get("region")
                if region in ("ukraine", "russia"):
                    await self.forward_message(channel, message_id, timestamp, text, region)

        except Exception as e:
            logger.error(f"Error handling message: {e}")
            self.stats.record_error()

    async def forward_message(
        self,
        channel: str,
        message_id: int,
        timestamp: datetime,
        text: str,
        region: str
    ):
        """Forward message to relay channel with jitter and rate limiting"""
        # Safety guards
        if not isinstance(channel, str):
            raise TypeError("forward_message: channel must be str")
        if not isinstance(message_id, int):
            raise TypeError("forward_message: message_id must be int")
        if not isinstance(region, str):
            raise TypeError("forward_message: region must be str")
        if not text or not isinstance(text, str):
            raise ValueError("forward_message: text must be non-empty str")

        # Apply jitter
        jitter = random.uniform(JITTER_MIN, JITTER_MAX)
        logger.info(f"Relay jitter: {jitter:.1f}s before forwarding {channel}/{message_id}")
        await asyncio.sleep(jitter)

        # Wait for rate limit slot
        await self.rate_limiter.wait_for_slot()

        # Format message
        relay_text = format_relay_message(text, channel, message_id, timestamp)

        # Send to relay channel
        try:
            await self.client.send_message(self.relay_channel, relay_text)
            self.rate_limiter.record_send()
            self.stats.record_forward(channel, message_id)
            logger.info(f"✓ Forwarded {channel}/{message_id} to relay ({len(text)} chars)")

        except FloodWaitError as e:
            logger.warn(f"FloodWait: sleeping {e.seconds}s")
            await asyncio.sleep(e.seconds)

            retry_jitter = random.uniform(JITTER_MIN, JITTER_MAX)
            logger.info(f"Post-FloodWait jitter: {retry_jitter:.1f}s")
            await asyncio.sleep(retry_jitter)

            try:
                await self.client.send_message(self.relay_channel, relay_text)
                self.rate_limiter.record_send()
                self.stats.record_forward(channel, message_id)
                logger.info(f"✓ Forwarded {channel}/{message_id} after FloodWait")
            except Exception as e2:
                logger.error(f"Forward failed after FloodWait: {e2}")
                self.stats.record_error()

        except Exception as e:
            logger.error(f"Forward failed for {channel}/{message_id}: {e}")
            self.stats.record_error()

    async def stop(self):
        """Graceful shutdown"""
        self.running = False
        if self.client:
            await self.client.disconnect()
        logger.info("Forwarder stopped")


# ============================================================
# MAIN
# ============================================================

async def main():
    forwarder = Forwarder()

    try:
        await forwarder.start()
    except KeyboardInterrupt:
        logger.info("Shutdown requested")
        await forwarder.stop()


if __name__ == '__main__':
    asyncio.run(main())
