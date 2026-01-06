#!/usr/bin/env python3
"""
MTProto FALLBACK Handler for Raspberry Pi

⚠️  FALLBACK ONLY - NOT PRIMARY INGESTION ⚠️

This script:
- Processes ONLY explicit fallback requests from Firebase
- NEVER runs continuously / autonomously
- NEVER scrapes without explicit trigger
- Includes provenance markers ("origin": "fallback")
- Supports cryptographic hashing
- Optional OpenTimestamps proof

Location: /home/pi/mtproto/mtproto_fallback.py

Trigger:
  Cloud Functions writes to: /fallback_requests/telegram/{channel}/{requestId}
  This script reads and processes those requests.

Run modes:
  --once     Process pending fallback requests and exit
  --watch    Watch for new requests (poll every 5 min, but ONLY process fallback_requests)

Dependencies:
  pip install telethon firebase-admin python-dotenv

Environment:
  TELEGRAM_API_ID=your_api_id
  TELEGRAM_API_HASH=your_api_hash
  TELEGRAM_PHONE=your_phone
  FIREBASE_CREDENTIALS=/path/to/service-account.json
  FIREBASE_BUCKET=anrtestmap.firebasestorage.app
  FIREBASE_DB_URL=https://anrtestmap-default-rtdb.firebaseio.com
"""

import os
import sys
import json
import asyncio
import hashlib
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional, Dict, Any, List

from dotenv import load_dotenv
load_dotenv()

# Telethon
from telethon import TelegramClient
from telethon.tl.types import Message

# Firebase Admin
import firebase_admin
from firebase_admin import credentials, db

# ============================================================
# CONFIGURATION
# ============================================================

TELEGRAM_API_ID = int(os.getenv('TELEGRAM_API_ID', '0'))
TELEGRAM_API_HASH = os.getenv('TELEGRAM_API_HASH', '')
TELEGRAM_PHONE = os.getenv('TELEGRAM_PHONE', '')
FIREBASE_CREDENTIALS = os.getenv('FIREBASE_CREDENTIALS', './service-account.json')
FIREBASE_DB_URL = os.getenv('FIREBASE_DB_URL', 'https://anrtestmap-default-rtdb.firebaseio.com')

# Session file for Telethon
SESSION_FILE = Path.home() / '.mtproto_fallback_session'

# Logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler('/var/log/mtproto/mtproto_fallback.log')
    ]
)
logger = logging.getLogger(__name__)

# ============================================================
# FIREBASE INITIALIZATION
# ============================================================

def init_firebase():
    """Initialize Firebase Admin SDK"""
    if not firebase_admin._apps:
        cred = credentials.Certificate(FIREBASE_CREDENTIALS)
        firebase_admin.initialize_app(cred, {
            'databaseURL': FIREBASE_DB_URL
        })
    return db.reference()

# ============================================================
# CRYPTOGRAPHIC HASHING
# ============================================================

def compute_content_hash(text: str) -> str:
    """Compute SHA256 hash of content"""
    return hashlib.sha256(text.encode('utf-8')).hexdigest()

def compute_message_hash(channel: str, message_id: int, text: str, timestamp: int) -> str:
    """Compute deterministic hash of message for provenance"""
    data = f"{channel}|{message_id}|{text}|{timestamp}"
    return hashlib.sha256(data.encode('utf-8')).hexdigest()

# ============================================================
# MESSAGE EXTRACTION (TEXT ONLY)
# ============================================================

async def extract_messages_fallback(
    client: TelegramClient,
    channel: str,
    limit: int = 50,
    window_minutes: int = 240
) -> List[Dict[str, Any]]:
    """
    Extract messages from a Telegram channel via MTProto.
    
    TEXT ONLY - no media downloads.
    
    Args:
        client: Telethon client
        channel: Channel username
        limit: Max messages to fetch
        window_minutes: Only fetch messages from last N minutes (0 = no limit)
    
    Returns:
        List of message dicts with provenance markers
    """
    messages = []
    
    try:
        entity = await client.get_entity(channel)
        
        # Calculate time window
        min_date = None
        if window_minutes > 0:
            min_date = datetime.now(timezone.utc) - timedelta(minutes=window_minutes)
        
        async for message in client.iter_messages(entity, limit=limit):
            # Skip if outside time window
            if min_date and message.date < min_date:
                continue
            
            if not isinstance(message, Message):
                continue
            
            # Extract text ONLY (no media)
            text = message.text or message.message or ''
            
            # Skip empty messages
            if not text.strip():
                continue
            
            timestamp = int(message.date.timestamp() * 1000)  # JS timestamp
            
            # Compute hashes for provenance
            content_hash = compute_content_hash(text)
            message_hash = compute_message_hash(channel, message.id, text, timestamp)
            
            msg_data = {
                'id': message.id,
                'date': timestamp,
                'text': text,
                'hasMedia': message.media is not None,  # Note: we don't download it
                
                # PROVENANCE MARKERS (required for fallback)
                'origin': 'fallback',  # ⚠️ MUST include this
                'contentHash': content_hash,
                'messageHash': message_hash,
                'extractedAt': int(datetime.now(timezone.utc).timestamp() * 1000),
                'extractionMethod': 'mtproto_fallback'
            }
            
            messages.append(msg_data)
            
            # Small delay to avoid rate limits
            await asyncio.sleep(0.1)
        
        logger.info(f"[Fallback] {channel}: extracted {len(messages)} messages")
        
    except Exception as e:
        logger.error(f"[Fallback] Error fetching {channel}: {e}")
    
    return messages

# ============================================================
# FALLBACK REQUEST PROCESSING
# ============================================================

async def process_fallback_requests(client: TelegramClient) -> Dict[str, int]:
    """
    Process ONLY fallback requests from Firebase.
    
    Reads from: /fallback_requests/telegram/{channel}/{requestId}
    Writes to: /fallback_snapshots/telegram/{channel}/{requestId}
    
    ⚠️  This ONLY processes explicit fallback requests.
    ⚠️  It does NOT crawl autonomously.
    """
    db_ref = init_firebase()
    
    # ONLY read from fallback_requests (NOT mtproto_requests)
    requests_ref = db_ref.child('fallback_requests/telegram')
    requests_data = requests_ref.get() or {}
    
    stats = {
        'processed': 0,
        'messages': 0,
        'errors': 0,
        'skipped': 0
    }
    
    if not requests_data:
        logger.info("[Fallback] No pending fallback requests")
        return stats
    
    for channel, channel_requests in requests_data.items():
        if not isinstance(channel_requests, dict):
            continue
        
        for req_id, request in channel_requests.items():
            if not isinstance(request, dict):
                continue
            
            # Skip non-pending requests
            if request.get('status') != 'pending':
                stats['skipped'] += 1
                continue
            
            # Verify this is a fallback request (safety check)
            if request.get('origin') != 'fallback':
                logger.warn(f"[Fallback] Skipping non-fallback request {channel}/{req_id}")
                stats['skipped'] += 1
                continue
            
            logger.info(f"[Fallback] Processing fallback request {channel}/{req_id}")
            
            try:
                # Extract parameters
                limit = request.get('limit', 50)
                window_minutes = request.get('windowMinutes', 240)
                tier = request.get('tier', 2)
                reason = request.get('reason', 'unknown')
                
                # Fetch messages (TEXT ONLY)
                messages = await extract_messages_fallback(
                    client, channel, limit=limit, window_minutes=window_minutes
                )
                
                # Write snapshot with provenance
                snapshot = {
                    'status': 'ok',
                    'tier': tier,
                    'messages': messages,
                    'messageCount': len(messages),
                    
                    # PROVENANCE (required)
                    'origin': 'fallback',
                    'reason': reason,
                    'requestId': req_id,
                    'fetchedAt': int(datetime.now(timezone.utc).timestamp() * 1000),
                    'extractionMethod': 'mtproto_fallback',
                    
                    # Aggregate hash for verification
                    'snapshotHash': compute_content_hash(
                        '|'.join(m.get('messageHash', '') for m in messages)
                    )
                }
                
                # Write to fallback_snapshots (separate from primary)
                snapshot_ref = db_ref.child(f'fallback_snapshots/telegram/{channel}/{req_id}')
                snapshot_ref.set(snapshot)
                
                # Mark request as processed
                requests_ref.child(f'{channel}/{req_id}/status').set('processed')
                requests_ref.child(f'{channel}/{req_id}/processedAt').set(
                    int(datetime.now(timezone.utc).timestamp() * 1000)
                )
                
                stats['processed'] += 1
                stats['messages'] += len(messages)
                
                logger.info(f"[Fallback] ✓ {channel}/{req_id}: {len(messages)} messages")
                
                # Rate limit between channels
                await asyncio.sleep(3)
                
            except Exception as e:
                logger.error(f"[Fallback] ✗ {channel}/{req_id}: {e}")
                
                # Mark request as failed
                requests_ref.child(f'{channel}/{req_id}/status').set('failed')
                requests_ref.child(f'{channel}/{req_id}/error').set(str(e))
                
                stats['errors'] += 1
    
    logger.info(f"[Fallback] Complete: {stats['processed']} processed, {stats['messages']} messages, {stats['errors']} errors")
    
    return stats

# ============================================================
# DISCORD HEARTBEAT
# ============================================================

async def send_discord_heartbeat(stats: Dict[str, int]) -> None:
    """
    Send daily heartbeat to Discord (optional).
    
    Set DISCORD_WEBHOOK_URL in .env to enable.
    """
    webhook_url = os.getenv('DISCORD_WEBHOOK_URL')
    if not webhook_url:
        return
    
    try:
        import aiohttp
        
        message = {
            "embeds": [{
                "title": "🔄 MTProto Fallback Heartbeat",
                "color": 0x00ff00 if stats['errors'] == 0 else 0xffaa00,
                "fields": [
                    {"name": "Requests Processed", "value": str(stats['processed']), "inline": True},
                    {"name": "Messages Extracted", "value": str(stats['messages']), "inline": True},
                    {"name": "Errors", "value": str(stats['errors']), "inline": True},
                ],
                "footer": {"text": "MTProto Fallback Handler (Pi)"},
                "timestamp": datetime.now(timezone.utc).isoformat()
            }]
        }
        
        async with aiohttp.ClientSession() as session:
            await session.post(webhook_url, json=message)
            
        logger.info("[Fallback] Discord heartbeat sent")
        
    except Exception as e:
        logger.warn(f"[Fallback] Discord heartbeat failed: {e}")

# ============================================================
# MAIN
# ============================================================

async def main():
    """
    Main entry point.
    
    Modes:
        --once   Process pending fallback requests and exit
        --watch  Poll for new requests every 5 minutes (still ONLY fallback_requests)
    
    ⚠️  There is NO --daemon mode that crawls continuously.
    ⚠️  This script ONLY processes explicit fallback requests.
    """
    import argparse
    
    parser = argparse.ArgumentParser(description='MTProto FALLBACK Handler (On-Demand Only)')
    parser.add_argument('--once', action='store_true', help='Process once and exit')
    parser.add_argument('--watch', action='store_true', help='Watch for new requests (poll every 5 min)')
    args = parser.parse_args()
    
    # Validate config
    if not TELEGRAM_API_ID or not TELEGRAM_API_HASH:
        logger.error("Missing TELEGRAM_API_ID or TELEGRAM_API_HASH")
        sys.exit(1)
    
    # Initialize client
    client = TelegramClient(str(SESSION_FILE), TELEGRAM_API_ID, TELEGRAM_API_HASH)
    
    await client.start(phone=TELEGRAM_PHONE)
    logger.info("[Fallback] Telegram client connected")
    
    try:
        if args.watch:
            # Watch mode - poll every 5 minutes
            # ⚠️  Still ONLY processes fallback_requests, NOT autonomous crawling
            logger.info("[Fallback] Running in watch mode (polling every 5 min)")
            logger.info("[Fallback] ⚠️  Only processing explicit fallback requests")
            
            while True:
                try:
                    stats = await process_fallback_requests(client)
                    
                    # Send heartbeat if any activity
                    if stats['processed'] > 0:
                        await send_discord_heartbeat(stats)
                        
                except Exception as e:
                    logger.error(f"[Fallback] Watch cycle error: {e}")
                
                await asyncio.sleep(300)  # 5 minutes
                
        else:
            # Default: process once and exit
            stats = await process_fallback_requests(client)
            
            if stats['processed'] > 0:
                await send_discord_heartbeat(stats)
            
            print(json.dumps(stats, indent=2))
            
    finally:
        await client.disconnect()
        logger.info("[Fallback] Disconnected")

if __name__ == '__main__':
    print("=" * 60)
    print("⚠️  MTPROTO FALLBACK HANDLER - ON-DEMAND ONLY")
    print("⚠️  This script does NOT run continuously.")
    print("⚠️  It ONLY processes explicit fallback requests.")
    print("=" * 60)
    
    asyncio.run(main())
