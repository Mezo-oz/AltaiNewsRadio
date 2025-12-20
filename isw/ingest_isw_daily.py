import json
import os
import firebase_admin
from firebase_admin import credentials, db

# Read secrets from environment (GitHub Actions)
svc_json = os.environ.get("FIREBASE_SERVICE_ACCOUNT", "")
db_url = os.environ.get("FIREBASE_DB_URL", "")

if not svc_json:
    raise RuntimeError("Missing FIREBASE_SERVICE_ACCOUNT secret")
if not db_url:
    raise RuntimeError("Missing FIREBASE_DB_URL secret")

cred_obj = credentials.Certificate(json.loads(svc_json))
firebase_admin.initialize_app(cred_obj, {"databaseURL": db_url})

with open("isw_daily.json", "r", encoding="utf-8") as f:
    reports = json.load(f)

root = db.reference("osint_packets")
ingested = 0
skipped = 0

for r in reports:
    team = r["team"]
    key = r["id"]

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
        "ingestedAt": int(__import__("time").time() * 1000),
    }

    root.child(team).child(key).set(payload)
    ingested += 1

print(f"Ingested {ingested} new reports, skipped {skipped} existing.")
