# MTProto Worker (Pi) - Target Usage Specification

**CRITICAL: This document specifies how the Pi MTProto worker MUST read and use Firebase request fields.**

## Problem

The Pi worker is receiving requests like:
```json
{
  "sourceKey": "meduza",
  "target": "meduzalive",
  "channel": "meduzalive",
  "tier": 1,
  "status": "pending"
}
```

But producing errors like:
```
No user has "astrapress" as username
```

This means the worker is NOT using the correct field for fetching.

---

## Request Structure (Firebase → Pi)

Path: `/mtproto_requests/telegram/{target}/{timestamp}`

```json
{
  "sourceKey": "meduza",         // Internal registry key - DO NOT USE FOR FETCHING
  "target": "meduzalive",        // ← MUST USE THIS FOR FETCHING
  "channel": "meduzalive",       // Backward compat (same as target)
  "tier": 1,
  "reason": "scheduled_primary",
  "requestedAt": 1735933456789,
  "status": "pending",
  "limit": 50,
  "windowMinutes": 240
}
```

### Field Definitions

| Field | Use | Description |
|-------|-----|-------------|
| `target` | **FETCH WITH THIS** | Real Telegram username or ID |
| `channel` | FETCH (fallback) | Same as target, for backward compatibility |
| `sourceKey` | NEVER FETCH | Internal registry key for tracking only |

---

## Required Pi Worker Changes

### 1. Read Target Correctly

**WRONG:**
```python
# DO NOT DO THIS
channel = request.get('sourceKey')  # WRONG
channel = request_key  # WRONG - using Firebase path key
```

**CORRECT:**
```python
# Use target field explicitly
fetch_target = request.get('target') or request.get('channel')

print(f'[MTProto] Fetch target (raw): {fetch_target}')
```

### 2. Fetch Without Transformation

**WRONG:**
```python
# DO NOT transform the target
await client.get_entity(f'@{fetch_target}')  # WRONG - adds @
await client.get_entity(fetch_target.lower())  # WRONG - changes case
```

**CORRECT:**
```python
# Fetch exactly as-is
await client.get_entity(fetch_target)
```

### 3. Log Before Fetch

Add this log immediately before the MTProto API call:

```python
print(f'[MTProto] Fetch target (raw): {fetch_target}')
print(f'[MTProto] Request object: {json.dumps(request, indent=2)}')
```

---

## Expected Behavior After Fix

### Logs
```
[MTProto] Processing request: meduza
[MTProto] Fetch target (raw): meduzalive
[MTProto] Fetching messages from: meduzalive
[MTProto] Fetched 23 messages
```

### Never See
```
[MTProto] Fetch target (raw): meduza  # Wrong - using sourceKey
[MTProto] Fetch target (raw): @meduzalive  # Wrong - prefixed
```

---

## Snapshot Structure (Pi → Firebase)

Path: `/mtproto_snapshots/telegram/{target}/{timestamp}`

```json
{
  "sourceKey": "meduza",
  "target": "meduzalive",
  "channel": "meduzalive",
  "status": "ok",
  "fetchedAt": 1735933500000,
  "messages": [
    {
      "id": 12345,
      "text": "Message content...",
      "date": 1735933400000,
      "hasMedia": false
    }
  ]
}
```

**CRITICAL:** The `messages` array MUST be populated. If empty or missing, ingestion fails.

---

## Verification Checklist

After updating the Pi worker:

1. [ ] Worker logs show `Fetch target (raw): meduzalive` (not `meduza`)
2. [ ] No "No user has X as username" errors
3. [ ] Snapshots contain `messages` array with content
4. [ ] Firebase path uses `target` value: `/mtproto_snapshots/telegram/meduzalive/*`

---

## Channel Mapping Reference

| sourceKey | target (what to fetch) |
|-----------|------------------------|
| meduza | meduzalive |
| theinsider | theins_ru |
| mediazona | mediazzzona |
| kommersant | kommersant |
| rbc | rbc_news |
| bbc_russian | bbcrussian |
| rferl | radiosvoboda |
| deepstate | DeepStateUA |
| cit | CITeam |
| rybar | rybar |
| dva_majors | dva_majors |
| wargonzo | wargonzo |
| mash | breakingmash |
| shot | shot_shot |
| baza | bazabazon |
| sota | sotaproject |
| butusov | ButusovPlus |
| tass | tass_agency |
| ria | ria_novosti |
| mod_russia | mod_russia |

---

## Python Worker Template

```python
import firebase_admin
from firebase_admin import db
from telethon import TelegramClient

def process_request(request_path, request_data):
    """Process a single MTProto fetch request."""
    
    # CRITICAL: Use target field, NOT sourceKey
    fetch_target = request_data.get('target') or request_data.get('channel')
    source_key = request_data.get('sourceKey', 'unknown')
    
    if not fetch_target:
        print(f'[MTProto] ERROR: No target in request {request_path}')
        return
    
    # Diagnostic log
    print(f'[MTProto] Processing: sourceKey={source_key}, target={fetch_target}')
    print(f'[MTProto] Fetch target (raw): {fetch_target}')
    
    try:
        # Fetch messages - NO TRANSFORMATION
        entity = await client.get_entity(fetch_target)
        messages = await client.get_messages(entity, limit=50)
        
        # Write snapshot
        snapshot = {
            'sourceKey': source_key,
            'target': fetch_target,
            'channel': fetch_target,
            'status': 'ok',
            'fetchedAt': int(time.time() * 1000),
            'messages': [
                {
                    'id': msg.id,
                    'text': msg.text or '',
                    'date': int(msg.date.timestamp() * 1000),
                    'hasMedia': msg.media is not None
                }
                for msg in messages
            ]
        }
        
        # Write to Firebase using TARGET as path key
        db.reference(f'mtproto_snapshots/telegram/{fetch_target}/{int(time.time())}').set(snapshot)
        
        print(f'[MTProto] Success: {len(messages)} messages from {fetch_target}')
        
    except Exception as e:
        print(f'[MTProto] ERROR fetching {fetch_target}: {e}')
        # Write error snapshot
        db.reference(f'mtproto_snapshots/telegram/{fetch_target}/{int(time.time())}').set({
            'sourceKey': source_key,
            'target': fetch_target,
            'status': 'error',
            'error': str(e),
            'fetchedAt': int(time.time() * 1000)
        })
```

---

*Last updated: January 4, 2026*
*Issue: Pi worker using wrong field for Telegram fetching*
