"""
Telegram client for fetching posts from War Noir channel.
"""

import os
import asyncio
import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from pathlib import Path

from dotenv import load_dotenv
from telethon import TelegramClient
from telethon.tl.types import Message

load_dotenv()

logger = logging.getLogger(__name__)

API_ID = int(os.getenv('TELEGRAM_API_ID', '0'))
API_HASH = os.getenv('TELEGRAM_API_HASH', '')
CHANNEL = os.getenv('TELEGRAM_CHANNEL', 'war_noir')

SESSION_FILE = Path(__file__).parent / 'war_noir_session'

_client: Optional[TelegramClient] = None
_last_message_id: int = 0


async def init_telegram() -> bool:
    """Initialize Telegram client."""
    global _client

    if not API_ID or not API_HASH:
        logger.error("Missing TELEGRAM_API_ID or TELEGRAM_API_HASH in .env")
        return False

    _client = TelegramClient(str(SESSION_FILE), API_ID, API_HASH)
    await _client.start()

    me = await _client.get_me()
    logger.info(f"Telegram connected as: {me.username or me.phone}")
    return True


async def disconnect_telegram() -> None:
    """Disconnect Telegram client."""
    global _client
    if _client:
        await _client.disconnect()
        _client = None


async def fetch_new_posts(limit: int = 50) -> List[Dict[str, Any]]:
    """
    Fetch new posts from the War Noir channel.

    Returns list of posts with: post_id, text, url, timestamp
    """
    global _last_message_id, _client

    if not _client:
        logger.error("Telegram client not initialized")
        return []

    posts = []

    try:
        entity = await _client.get_entity(CHANNEL)
        channel_username = getattr(entity, 'username', CHANNEL)

        async for message in _client.iter_messages(entity, limit=limit):
            if not isinstance(message, Message):
                continue

            # Skip if already processed
            if _last_message_id and message.id <= _last_message_id:
                break

            # Skip forwarded messages
            if message.fwd_from:
                logger.debug(f"Skipping forwarded message {message.id}")
                continue

            text = message.text or message.message or ''
            if not text.strip():
                continue

            # Skip test messages
            text_lower = text.lower()
            if any(marker in text_lower for marker in ['test', 'testing', 'ignore this', '[test]']):
                logger.debug(f"Skipping test message {message.id}")
                continue

            timestamp = message.date.replace(tzinfo=timezone.utc).isoformat()

            post = {
                'post_id': f"{CHANNEL}_{message.id}",
                'text': text,
                'url': f"https://t.me/{channel_username}/{message.id}",
                'timestamp': timestamp,
                'message_id': message.id
            }
            posts.append(post)

        # Update last seen message ID
        if posts:
            max_id = max(p['message_id'] for p in posts)
            if max_id > _last_message_id:
                _last_message_id = max_id
                _save_last_id(max_id)

        logger.debug(f"Fetched {len(posts)} new posts from {CHANNEL}")

    except Exception as e:
        logger.error(f"Error fetching posts: {e}")

    return posts


def _save_last_id(msg_id: int) -> None:
    """Persist last message ID to disk."""
    try:
        state_file = Path(__file__).parent / 'last_message_id.txt'
        state_file.write_text(str(msg_id))
    except Exception as e:
        logger.warning(f"Failed to save last message ID: {e}")


def _load_last_id() -> int:
    """Load last message ID from disk."""
    try:
        state_file = Path(__file__).parent / 'last_message_id.txt'
        if state_file.exists():
            return int(state_file.read_text().strip())
    except Exception as e:
        logger.warning(f"Failed to load last message ID: {e}")
    return 0


def load_state() -> None:
    """Load persisted state."""
    global _last_message_id
    _last_message_id = _load_last_id()
    if _last_message_id:
        logger.info(f"Resuming from message ID: {_last_message_id}")
