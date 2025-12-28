#!/usr/bin/env python3
"""
ISW Daily Scraper (Hardened)

Fetches ISW reports by team. Gracefully handles section-level 403s.
Always writes attestation, even on partial failure.

Usage:
  python isw_scrape_daily.py

Environment:
  FIREBASE_SERVICE_ACCOUNT - JSON string of service account (for attestation)
  FIREBASE_DB_URL - Firebase RTDB URL
"""

import requests
import hashlib
import json
import os
import sys
import time
from bs4 import BeautifulSoup
from datetime import datetime, timezone
from typing import Optional

# ─────────────────────────────────────────────────────────────────
# CONFIGURATION
# ─────────────────────────────────────────────────────────────────

HEADERS = {
    "User-Agent": "Altai-ISW-Scraper/1.0 (+https://altainewsrad.io)"
}

TEAMS = {
    "russia-ukraine": "https://understandingwar.org/research/?_teams=russia-ukraine",
    "middle-east": "https://understandingwar.org/research/?_teams=middle-east",
    "china-taiwan": "https://understandingwar.org/research/?_teams=china-taiwan",
    "adversary-entente": "https://understandingwar.org/research/?_teams=adversary-entente",
    "future-of-war": "https://understandingwar.org/research/?_teams=future-of-war",
}

REQUEST_TIMEOUT = 30
DELAY_BETWEEN_REQUESTS = 2

# ─────────────────────────────────────────────────────────────────
# SCRAPING FUNCTIONS (with graceful degradation)
# ─────────────────────────────────────────────────────────────────

def get_article_links(team_url: str) -> tuple[list[str], Optional[str]]:
    """
    Fetch article links from a team page.
    
    Returns:
        (list of URLs, error message or None)
    
    GRACEFUL DEGRADATION: Returns empty list + error on failure, doesn't raise.
    """
    try:
        r = requests.get(team_url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "html.parser")

        links = set()
        for a in soup.select("a[href*='/research/']"):
            href = a.get("href")
            if not href:
                continue
            if "/research/" not in href:
                continue
            if href.endswith("/research/"):
                continue

            if href.startswith("/"):
                href = "https://understandingwar.org" + href

            if href.startswith("https://understandingwar.org/research/"):
                links.add(href)

        return sorted(list(links)), None
        
    except requests.exceptions.HTTPError as e:
        error_msg = f"HTTP {e.response.status_code}"
        return [], error_msg
        
    except requests.exceptions.RequestException as e:
        error_msg = f"Request failed: {type(e).__name__}"
        return [], error_msg
        
    except Exception as e:
        error_msg = f"Unexpected error: {type(e).__name__}"
        return [], error_msg


def extract_article(url: str) -> Optional[dict]:
    """
    Extract article content.
    
    Returns:
        Article dict or None on failure.
    
    GRACEFUL DEGRADATION: Returns None on error, doesn't raise.
    """
    try:
        r = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "html.parser")

        article = soup.find("article")
        if not article:
            return None

        paragraphs = article.find_all("p")
        if not paragraphs:
            return None

        text = "\n".join(p.get_text(" ", strip=True) for p in paragraphs)
        text = text.strip()

        # Require "real" reports (1500+ chars)
        if len(text) < 1500:
            return None

        title_el = soup.find("h1")
        title = title_el.get_text(strip=True) if title_el else "ISW Report"

        time_el = soup.find("time")
        date_str = time_el.get("datetime") if time_el and time_el.has_attr("datetime") else ""

        return {
            "url": url,
            "title": title,
            "date": date_str,
            "text": text,
            "char_count": len(text),
            "scraped_at": datetime.utcnow().isoformat() + "Z"
        }
        
    except Exception as e:
        print(f"✗ Article extraction failed ({url}): {e}")
        return None


# ─────────────────────────────────────────────────────────────────
# ATTESTATION (Firebase REST API)
# ─────────────────────────────────────────────────────────────────

def write_attestation(
    articles_ingested: int,
    teams_failed: list[str],
    teams_attempted: int
) -> bool:
    """
    Write daily attestation to Firebase.
    
    Uses REST API to avoid SDK dependency in scraper.
    ALWAYS writes, even on complete failure.
    """
    db_url = os.environ.get("FIREBASE_DB_URL", "https://anrtestmap-default-rtdb.firebaseio.com")
    
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    
    # ─────────────────────────────────────────────
    # CORRECT STATUS LOGIC (per spec)
    # ─────────────────────────────────────────────
    if articles_ingested > 0 and len(teams_failed) == 0:
        status = "success"
    elif articles_ingested > 0:
        status = "low_coverage"
    else:
        status = "failed"
    
    attestation_input = {
        "date": today,
        "articlesIngested": articles_ingested,
        "teamsAttempted": teams_attempted,
        "sectionsFailed": teams_failed,  # Keep field name for Ops compatibility
        "runner": "github-actions",
        "method": "isw_scraper"
    }
    
    # Compute hash
    hash_input = json.dumps(attestation_input, sort_keys=True)
    hash_value = hashlib.sha256(hash_input.encode()).hexdigest()
    
    attestation = {
        **attestation_input,
        "status": status,
        "generatedAt": now_ms,
        "hash": f"sha256:{hash_value}"
    }
    
    # Write via REST API (no auth needed if rules allow, or use token)
    path = f"system/attestations/isw/{today}"
    url = f"{db_url}/{path}.json"
    
    # Try with auth token if available
    headers = {"Content-Type": "application/json"}
    auth_token = os.environ.get("FIREBASE_ACCESS_TOKEN")
    if auth_token:
        headers["Authorization"] = f"Bearer {auth_token}"
    
    try:
        resp = requests.put(url, json=attestation, headers=headers, timeout=30)
        resp.raise_for_status()
        print(f"✓ Attestation written: {status} ({articles_ingested} articles, {len(teams_failed)} teams failed)")
        return True
    except Exception as e:
        print(f"✗ Attestation write failed: {e}")
        return False


def write_heartbeat(articles_ingested: int, status: str, error: Optional[str] = None) -> bool:
    """Write heartbeat for Ops monitoring"""
    db_url = os.environ.get("FIREBASE_DB_URL", "https://anrtestmap-default-rtdb.firebaseio.com")
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    
    heartbeat = {
        "timestamp": now_ms,
        "articlesIngested": articles_ingested,
        "status": status,
        "method": "isw_scraper",
        "runner": "github-actions",
        "expectedIntervalHours": 24,
        "staleAfterMs": 28 * 60 * 60 * 1000,
        "lastError": error
    }
    
    path = "system/ingestion/lastRunByCategory/isw"
    url = f"{db_url}/{path}.json"
    
    headers = {"Content-Type": "application/json"}
    auth_token = os.environ.get("FIREBASE_ACCESS_TOKEN")
    if auth_token:
        headers["Authorization"] = f"Bearer {auth_token}"
    
    try:
        resp = requests.put(url, json=heartbeat, headers=headers, timeout=30)
        resp.raise_for_status()
        return True
    except Exception as e:
        print(f"✗ Heartbeat write failed: {e}")
        return False


# ─────────────────────────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────────────────────────

def main():
    print("=" * 60)
    print("ISW Daily Scraper (Hardened) - Starting")
    print("=" * 60)
    
    all_reports = []
    teams_failed = []
    teams_attempted = len(TEAMS)

    # ─────────────────────────────────────────────
    # STEP 1: Fetch links from each team page
    # GRACEFUL: Continue even if some teams fail
    # ─────────────────────────────────────────────
    for team, team_url in TEAMS.items():
        print(f"\n=== {team.upper()} ===")
        
        links, error = get_article_links(team_url)
        
        if error:
            print(f"✗ Team page failed: {error}")
            teams_failed.append(team)
            continue  # ← KEY: Continue to next team, don't crash
            
        print(f"Found {len(links)} links on team page")
        
        # ─────────────────────────────────────────────
        # STEP 2: Extract articles from links
        # GRACEFUL: Continue even if some articles fail
        # ─────────────────────────────────────────────
        for link in links:
            try:
                data = extract_article(link)
                if not data:
                    continue

                uid = hashlib.sha256(link.encode("utf-8")).hexdigest()[:16]
                data["id"] = f"isw-{team}-{uid}"
                data["team"] = team
                all_reports.append(data)

                print(f"✓ {data['title'][:50]}... ({data['char_count']} chars)")
                
            except Exception as e:
                print(f"✗ Failed {link}: {e}")
                # Continue to next article
            
            time.sleep(DELAY_BETWEEN_REQUESTS)

    # ─────────────────────────────────────────────
    # STEP 3: Write scrape output (even if partial)
    # ─────────────────────────────────────────────
    output_file = "isw_daily.json"
    with open(output_file, "w", encoding="utf-8") as f:
        json.dump(all_reports, f, ensure_ascii=False, indent=2)
    
    print(f"\nWrote {output_file} with {len(all_reports)} extracted full-text reports")

    # ─────────────────────────────────────────────
    # STEP 4: ALWAYS write attestation (finally block equivalent)
    # ─────────────────────────────────────────────
    articles_scraped = len(all_reports)
    
    if articles_scraped > 0 and len(teams_failed) == 0:
        status = "success"
    elif articles_scraped > 0:
        status = "low_coverage"
    else:
        status = "failed"
    
    # Write attestation (best effort)
    write_attestation(articles_scraped, teams_failed, teams_attempted)
    write_heartbeat(articles_scraped, status, "; ".join(teams_failed) if teams_failed else None)
    
    # ─────────────────────────────────────────────
    # Summary
    # ─────────────────────────────────────────────
    print("\n" + "=" * 60)
    print("ISW Daily Scraper - Complete")
    print(f"  Status: {status}")
    print(f"  Articles scraped: {articles_scraped}")
    print(f"  Teams failed: {teams_failed if teams_failed else 'none'}")
    print("=" * 60)
    
    # Exit code for GitHub Actions
    # Note: Exit 0 even on partial success so workflow continues to ingest
    if status == "failed":
        sys.exit(1)
    else:
        sys.exit(0)


if __name__ == "__main__":
    main()