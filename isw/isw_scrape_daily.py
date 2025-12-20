import requests
import hashlib
import json
from bs4 import BeautifulSoup
from datetime import datetime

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

def get_article_links(team_url: str) -> list[str]:
    r = requests.get(team_url, headers=HEADERS, timeout=20)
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

        # avoid duplicates and weird partials
        if href.startswith("https://understandingwar.org/research/"):
            links.add(href)

    return sorted(list(links))

def extract_article(url: str) -> dict | None:
    r = requests.get(url, headers=HEADERS, timeout=30)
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

    # Require “real” reports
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

def main():
    all_reports = []

    for team, team_url in TEAMS.items():
        print(f"\n=== {team.upper()} ===")
        links = get_article_links(team_url)
        print(f"Found {len(links)} links on team page")

        for link in links:
            try:
                data = extract_article(link)
                if not data:
                    continue

                uid = hashlib.sha256(link.encode("utf-8")).hexdigest()[:16]
                data["id"] = f"isw-{team}-{uid}"
                data["team"] = team
                all_reports.append(data)

                print(f"✓ {data['title']} ({data['char_count']} chars)")
            except Exception as e:
                print(f"✗ Failed {link}: {e}")

    with open("isw_daily.json", "w", encoding="utf-8") as f:
        json.dump(all_reports, f, ensure_ascii=False, indent=2)

    print(f"\nWrote isw_daily.json with {len(all_reports)} extracted full-text reports")

if __name__ == "__main__":
    main()
