#!/usr/bin/env python3
"""
War Noir Map Marker Bot
Map markers ONLY. NO narratives. NO assessments. NO inference.
"""

import sys
import asyncio
import logging
from datetime import datetime, timezone
from typing import Optional, Dict, Any, List

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s | %(levelname)-8s | %(name)s | %(message)s',
    datefmt='%Y-%m-%d %H:%M:%S'
)
logger = logging.getLogger('war_noir_bot')

from config import POLL_INTERVAL_SECONDS, LOG_LEVEL, SOURCE_ID
from location_extractor import extract_coordinates, extract_location_names, extract_country
from geocoder import init_geocoder, geocode_place, get_country_centroid
from firebase_client import (
    init_firebase, is_post_seen, mark_post_seen, write_marker, write_heartbeat
)
from telegram_client import init_telegram, disconnect_telegram, fetch_new_posts, load_state

logging.getLogger().setLevel(getattr(logging, LOG_LEVEL.upper(), logging.INFO))


def process_post(post: Dict[str, Any]) -> bool:
    """Process a single post. Returns True if marker created."""
    post_id = post['post_id']
    text = post.get('text', '')
    url = post.get('url', '')
    timestamp = post.get('timestamp', datetime.now(timezone.utc).isoformat())

    if is_post_seen(post_id):
        return False

    title = _extract_title(text)
    lat, lon, confidence, marker_type, country = None, None, 0.0, '', None

    # =========================================================================
    # LOCATION RESOLUTION LADDER
    # =========================================================================

    # 1. Explicit coordinates (highest priority)
    coords = extract_coordinates(text)
    if coords:
        lat, lon = coords
        confidence, marker_type = 0.85, 'exact'
        country = extract_country(text) or 'unknown'
        logger.info(f"[{post_id}] Exact coords: ({lat}, {lon})")

    # 2. Named locations (geocode first match)
    # IMPORTANT: Only use geocoded places if we can confirm the country from text.
    # This prevents misplacement (e.g., placing a Ukraine strike in Russia because
    # the geocoder found a same-named town in Russia).
    if lat is None:
        location_candidates = extract_location_names(text)
        logger.debug(f"[{post_id}] Location candidates: {location_candidates}")

        # First, try to determine country from text
        country_from_text = extract_country(text)

        for name in location_candidates:
            result = geocode_place(name, country_hint=country_from_text)
            if result:
                lat, lon = result
                confidence, marker_type = 0.65, 'place'

                if country_from_text:
                    # Country explicitly mentioned in text - use it
                    country = country_from_text
                    logger.info(f"[{post_id}] Geocoded '{name}': ({lat}, {lon}) in {country}")
                else:
                    # No country in text - check if place is well-known
                    inferred_country = _infer_country_from_place(name)
                    if inferred_country != 'unknown':
                        country = inferred_country
                        logger.info(f"[{post_id}] Geocoded '{name}': ({lat}, {lon}), inferred {country}")
                    else:
                        # Can't confirm country - skip to avoid misplacement
                        logger.info(f"[{post_id}] SKIPPED - geocoded '{name}' but country unknown, risk of misplacement")
                        lat, lon = None, None
                        continue
                break

    # 3. Country fallback - DISABLED
    # Skip posts that only have country-level location (no city/region)
    # This prevents markers placed at country centroids (e.g., Ukraine strike in middle of Russia)
    # if lat is None:
    #     country = extract_country(text)
    #     if country:
    #         centroid = get_country_centroid(country)
    #         if centroid:
    #             lat, lon = centroid
    #             confidence, marker_type = 0.30, 'country'
    #             logger.info(f"[{post_id}] Country fallback '{country}': ({lat}, {lon})")

    # 4. No location found - skip (but still mark seen to avoid reprocessing)
    if lat is None or lon is None:
        logger.info(f"[{post_id}] SKIPPED - no location resolved")
        mark_post_seen(post_id)  # Safe: no data to lose
        return False

    # =========================================================================
    # WRITE MARKER (then mark seen - ORDER MATTERS for crash safety)
    # =========================================================================

    marker_id = write_marker(
        country=country or 'unknown', lat=lat, lon=lon, title=title,
        tg_link=url, event_time=timestamp, confidence=confidence,
        marker_type=marker_type, post_id=post_id, full_text=text
    )

    if marker_id:
        # Only mark seen AFTER successful write - prevents data loss on crash
        mark_post_seen(post_id)
        return True
    else:
        # Write failed - DON'T mark seen, will retry next cycle
        logger.warning(f"[{post_id}] Marker write failed, will retry")
        return False


def _extract_title(text: str, max_length: int = 100) -> str:
    if not text:
        return 'War Noir report'
    for delim in ['. ', '.\n', '! ', '!\n']:
        idx = text.find(delim)
        if 0 < idx < max_length:
            return text[:idx + 1].strip()
    return text[:max_length - 3].strip() + '...' if len(text) > max_length else text.strip()


def _infer_country_from_place(place_name: str) -> str:
    """
    Last-resort country inference from well-known places.
    Does NOT affect coordinates - only affects RTDB path organization.
    """
    known = {
        # Ukraine
        'kyiv': 'Ukraine', 'kharkiv': 'Ukraine', 'odesa': 'Ukraine',
        'mariupol': 'Ukraine', 'bakhmut': 'Ukraine', 'avdiivka': 'Ukraine',
        'zaporizhzhia': 'Ukraine', 'dnipro': 'Ukraine', 'lviv': 'Ukraine',
        'donetsk': 'Ukraine', 'luhansk': 'Ukraine', 'kherson': 'Ukraine',
        'mykolaiv': 'Ukraine', 'sumy': 'Ukraine', 'chernihiv': 'Ukraine',
        # Russia
        'moscow': 'Russia', 'belgorod': 'Russia', 'rostov': 'Russia',
        'kursk': 'Russia', 'bryansk': 'Russia', 'voronezh': 'Russia',
        # Syria
        'aleppo': 'Syria', 'damascus': 'Syria', 'idlib': 'Syria',
        'homs': 'Syria', 'deir ez-zor': 'Syria', 'raqqa': 'Syria',
        'hasaka': 'Syria', 'qamishli': 'Syria', 'manbij': 'Syria',
        'daraa': 'Syria', 'latakia': 'Syria', 'tartus': 'Syria',
        'sheikh maqsoud': 'Syria', 'afrin': 'Syria', 'kobani': 'Syria',
        'suwayda': 'Syria', 'palmyra': 'Syria', 'tadmur': 'Syria',
        # Iraq
        'baghdad': 'Iraq', 'mosul': 'Iraq', 'basra': 'Iraq', 'erbil': 'Iraq',
        'kirkuk': 'Iraq', 'tikrit': 'Iraq', 'fallujah': 'Iraq', 'ramadi': 'Iraq',
        # Iran
        'tehran': 'Iran', 'isfahan': 'Iran', 'tabriz': 'Iran', 'shiraz': 'Iran',
        'mashhad': 'Iran', 'sanandaj': 'Iran', 'mahabad': 'Iran',
        'zahedan': 'Iran', 'baluchistan': 'Iran', 'kurdistan': 'Iran',
        'chaharmahal': 'Iran', 'bakhtiari': 'Iran',
        # Palestine/Israel/Lebanon
        'gaza': 'Palestine', 'rafah': 'Palestine', 'khan yunis': 'Palestine',
        'beirut': 'Lebanon', 'tripoli': 'Lebanon', 'sidon': 'Lebanon',
        'tel aviv': 'Israel', 'jerusalem': 'Israel', 'haifa': 'Israel',
        # Yemen
        'sanaa': 'Yemen', 'aden': 'Yemen', 'hodeidah': 'Yemen', 'marib': 'Yemen',
        # Mexico (cartel activity)
        'michoacán': 'Mexico', 'michoacan': 'Mexico', 'jalisco': 'Mexico',
        'sinaloa': 'Mexico', 'tijuana': 'Mexico', 'juarez': 'Mexico',
        'culiacán': 'Mexico', 'culiacan': 'Mexico', 'guadalajara': 'Mexico',
        'tamaulipas': 'Mexico', 'nuevo laredo': 'Mexico', 'reynosa': 'Mexico',
        'zacatecas': 'Mexico', 'guanajuato': 'Mexico', 'guerrero': 'Mexico',
        # Colombia
        'bogotá': 'Colombia', 'bogota': 'Colombia', 'medellín': 'Colombia',
        'medellin': 'Colombia', 'cali': 'Colombia', 'caqueta': 'Colombia',
        # Venezuela
        'caracas': 'Venezuela', 'maracaibo': 'Venezuela', 'valencia': 'Venezuela',
        # Afghanistan
        'kabul': 'Afghanistan', 'kandahar': 'Afghanistan', 'herat': 'Afghanistan',
        'mazar-i-sharif': 'Afghanistan', 'jalalabad': 'Afghanistan',
        'helmand': 'Afghanistan', 'nangarhar': 'Afghanistan',
        # Pakistan
        'islamabad': 'Pakistan', 'karachi': 'Pakistan', 'lahore': 'Pakistan',
        'peshawar': 'Pakistan', 'quetta': 'Pakistan', 'waziristan': 'Pakistan',
        'khyber': 'Pakistan', 'swat': 'Pakistan',
        # Myanmar
        'yangon': 'Myanmar', 'mandalay': 'Myanmar', 'naypyidaw': 'Myanmar',
        'sagaing': 'Myanmar', 'monywa': 'Myanmar', 'kachin': 'Myanmar',
        'shan': 'Myanmar', 'karen': 'Myanmar', 'kayin': 'Myanmar',
        # Sudan
        'khartoum': 'Sudan', 'darfur': 'Sudan', 'kordofan': 'Sudan',
        'omdurman': 'Sudan', 'el fasher': 'Sudan', 'nyala': 'Sudan',
        # Mali
        'bamako': 'Mali', 'gao': 'Mali', 'timbuktu': 'Mali', 'kidal': 'Mali',
        'mopti': 'Mali', 'kayes': 'Mali',
        # Somalia
        'mogadishu': 'Somalia', 'puntland': 'Somalia', 'kismayo': 'Somalia',
        # Congo/DRC
        'kinshasa': 'Congo', 'goma': 'Congo', 'north kivu': 'Congo',
        'south kivu': 'Congo', 'lubumbashi': 'Congo',
        # Indonesia
        'jakarta': 'Indonesia', 'west papua': 'Indonesia', 'papua': 'Indonesia',
    }
    return known.get(place_name.lower().strip(), 'unknown')


async def run_bot() -> None:
    logger.info("=" * 60)
    logger.info("War Noir Map Marker Bot starting")
    logger.info("=" * 60)

    # Initialize services
    init_firebase()
    init_geocoder()
    load_state()

    if not await init_telegram():
        logger.error("Failed to initialize Telegram client")
        sys.exit(1)

    logger.info(f"Poll interval: {POLL_INTERVAL_SECONDS}s")

    total_processed, total_markers, total_skipped = 0, 0, 0

    try:
        while True:
            try:
                # Heartbeat for monitoring
                write_heartbeat()

                # Fetch new posts from Telegram
                posts = await fetch_new_posts(limit=50)

                if posts:
                    logger.info(f"Processing {len(posts)} new post(s)")
                    for post in posts:
                        try:
                            if process_post(post):
                                total_markers += 1
                            else:
                                total_skipped += 1
                            total_processed += 1
                        except Exception as e:
                            logger.error(f"Error processing post {post.get('post_id')}: {e}")
                    logger.info(f"Stats: processed={total_processed}, markers={total_markers}, skipped={total_skipped}")

                await asyncio.sleep(POLL_INTERVAL_SECONDS)

            except KeyboardInterrupt:
                raise
            except Exception as e:
                logger.error(f"Loop error: {e}")
                await asyncio.sleep(10)

    except KeyboardInterrupt:
        logger.info("Shutdown requested")
    finally:
        await disconnect_telegram()
        logger.info("Disconnected")


if __name__ == '__main__':
    asyncio.run(run_bot())
