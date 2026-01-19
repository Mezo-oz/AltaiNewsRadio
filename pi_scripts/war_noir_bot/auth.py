#!/usr/bin/env python3
import asyncio
from telegram_client import init_telegram

asyncio.run(init_telegram())
print("Session saved!")
