#!/usr/bin/env python3
"""
ISW Daily Ingestion (Hardened)

Reads scraped ISW data and ingests into Firebase.
Handles empty/partial input gracefully.

Usage:
  python ingest_isw_daily.py

Environment:
  FIREBASE_SERVICE_ACCOUNT - JSON string of service account
  FIREBASE_DB_URL - Firebase RTDB URL
"""

import json
import os
import sys
import time
import firebase_admin
from firebase_admin import credentials, db

# ─────────────────────────────────────────────────────────────────
# INITIALIZATION
# ─────────────────────────────────────────────────────────────────

def init_firebase():
    """Initialize Firebase Admin SDK"""
    svc_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "")
    db_url = os.environ.get("FIREBASE_DB_URL", "")

    if not svc_json:
        print("ERROR: Missing FIREBASE_SERVICE_ACCOUNT secret")
        return False
    if not db_url:
        print("ERROR: Missing FIREBASE_DB_URL secret")
        return False

    try:
        cred_obj = credentials.Certificate(json.loads(svc_json))
        firebase_admin.initialize_app(cred_obj, {"databaseURL": db_url})
        return True
    except Exception as e:
        print(f"ERROR: Firebase init failed: {e}")
        return False


# ─────────────────────────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────────────────────────

def main():
    print("=" * 60)
    print("ISW Daily Ingestion (Hardened) - Starting")
    print("=" * 60)
    
    # ─────────────────────────────────────────────
    # STEP 1: Initialize Firebase
    # ─────────────────────────────────────────────
    if not init_firebase():
        print("FATAL: Cannot proceed without Firebase")
        sys.exit(1)
    
    # ─────────────────────────────────────────────
    # STEP 2: Load scraped data
    # GRACEFUL: Handle missing/empty file
    # ─────────────────────────────────────────────
    input_file = "isw_daily.json"
    
    if not os.path.exists(input_file):
        print(f"WARNING: {input_file} not found - nothing to ingest")
        print("Ingested 0 new reports, skipped 0 existing.")
        sys.exit(0)  # ← Graceful exit, not crash
    
    try:
        with open(input_file, "r", encoding="utf-8") as f:
            reports = json.load(f)
    except json.JSONDecodeError as e:
        print(f"ERROR: Invalid JSON in {input_file}: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"ERROR: Failed to read {input_file}: {e}")
        sys.exit(1)
    
    if not reports:
        print(f"WARNING: {input_file} is empty - nothing to ingest")
        print("Ingested 0 new reports, skipped 0 existing.")
        sys.exit(0)  # ← Graceful exit, not crash
    
    print(f"Loaded {len(reports)} reports from {input_file}")
    
    # ─────────────────────────────────────────────
    # STEP 3: Ingest with deduplication
    # GRACEFUL: Continue even if individual writes fail
    # ─────────────────────────────────────────────
    root = db.reference("osint_packets")
    ingested = 0
    skipped = 0
    failed = 0

    for r in reports:
        team = r.get("team", "unknown")
        key = r.get("id", "")
        
        if not key:
            print(f"WARNING: Report missing ID, skipping")
            failed += 1
            continue

        try:
            # Dedup: skip if already exists
            exists = root.child(team).child(key).get()
            if exists:
                skipped += 1
                continue

            payload = {
                "source": "ISW",
                "team": team,
                "title": r.get("title", ""),
                "fullReport": r.get("text", ""),
                "url": r.get("url", ""),
                "timestamp": r.get("date", "") or r.get("scraped_at", ""),
                "scrapedAt": r.get("scraped_at", ""),
                "charCount": r.get("char_count", 0),
                "method": "isw_daily_github_actions",
                "ingestedAt": int(time.time() * 1000),
            }

            root.child(team).child(key).set(payload)
            ingested += 1
            
        except Exception as e:
            print(f"ERROR: Failed to ingest {key}: {e}")
            failed += 1
            # Continue to next report

    # ─────────────────────────────────────────────
    # Summary
    # ─────────────────────────────────────────────
    print("\n" + "=" * 60)
    print("ISW Daily Ingestion - Complete")
    print(f"  Ingested: {ingested}")
    print(f"  Skipped (existing): {skipped}")
    print(f"  Failed: {failed}")
    print("=" * 60)
    
    print(f"Ingested {ingested} new reports, skipped {skipped} existing.")
    
    # Exit 0 even if some failed - partial success is acceptable
    sys.exit(0)


if __name__ == "__main__":
    main()