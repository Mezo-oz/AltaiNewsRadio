#!/usr/bin/env python3
import asyncio
from pathlib import Path
from telethon import TelegramClient
from dotenv import load_dotenv
import os

load_dotenv(Path(__file__).parent / ".env")

API_ID = int(os.getenv("TELEGRAM_API_ID", "0"))
API_HASH = os.getenv("TELEGRAM_API_HASH", "")
SESSION = Path(__file__).parent / "session" / "forwarder"

async def main():
    client = TelegramClient(str(SESSION), API_ID, API_HASH)
    await client.start()
    
    print("\n=== Your Channels/Groups ===\n")
    
    async for dialog in client.iter_dialogs():
        if dialog.is_channel or dialog.is_group:
            entity = dialog.entity
            username = getattr(entity, "username", None) or "PRIVATE"
            print(f"Name: {dialog.name}")
            print(f"  ID: {entity.id}")
            print(f"  Username: @{username}" if username != "PRIVATE" else f"  Username: PRIVATE")
            print(f"  Type: {Channel if dialog.is_channel else Group}")
            print()
    
    await client.disconnect()

asyncio.run(main())
