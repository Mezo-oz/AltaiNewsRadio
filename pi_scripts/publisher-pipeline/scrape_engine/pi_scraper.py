"""
PI SCRAPER INTEGRATION
======================

Design for how the Raspberry Pi runs scraping jobs.

Key principles:
- ONE attempt per URL (no retries)
- NO headless browsers
- NO paywall bypassing, NO proxy rotation
- Structured failure reasons
- Timeout enforcement
- Scrapers are "dumb": fetch + extract only (no relevance/meaning logic)

This module provides:
- ScrapeRequest / ScrapeResponse types
- Scrape execution logic (single attempt)
- Failure classification taxonomy
- Simple CLI test mode
"""

from __future__ import annotations

import hashlib
import logging
import re
import time
from dataclasses import dataclass, asdict
from datetime import datetime
from enum import Enum
from typing import Optional, Dict, Any, List, Tuple

import requests
from bs4 import BeautifulSoup

# ============================================================
# LOGGING
# ============================================================

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# TYPES
# ============================================================

class ScrapeFailureReason(str, Enum):
    """Structured failure reasons."""
    BLOCKED = "blocked"              # 401/403, bot detection, access denied, captcha
    NOT_FOUND = "not_found"          # 404/410
    TIMEOUT = "timeout"              # Request timed out
    TOO_SHORT = "too_short"          # Extracted text is too short to be useful
    JS_REQUIRED = "js_required"      # Page likely requires JS rendering
    PARSE_ERROR = "parse_error"      # Could not extract article-like content
    NETWORK_ERROR = "network_error"  # Connection failed / DNS / SSL etc.
    RATE_LIMITED = "rate_limited"    # 429
    SERVER_ERROR = "server_error"    # 5xx
    UNKNOWN = "unknown"


@dataclass
class ScrapeRequest:
    requestId: str
    signalId: str
    publisherId: str
    url: str
    region: str
    timeoutMs: int = 30000

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class ScrapeResponse:
    requestId: str
    signalId: str
    publisherId: str
    url: str

    ok: bool

    # Success fields
    headline: Optional[str] = None
    fullText: Optional[str] = None
    publishedAt: Optional[int] = None  # epoch ms
    articleId: Optional[str] = None

    # Failure fields
    failureReason: Optional[ScrapeFailureReason] = None
    errorMessage: Optional[str] = None
    httpStatus: Optional[int] = None

    # Metadata
    durationMs: int = 0
    contentLength: int = 0  # length of extracted text on success; html length on failure
    scrapedAt: int = 0      # epoch ms

    def to_dict(self) -> Dict[str, Any]:
        data = asdict(self)
        if self.failureReason:
            data["failureReason"] = self.failureReason.value
        return data

# ============================================================
# SCRAPER CONFIGURATION
# ============================================================

USER_AGENT = "AltaiIntelBot/1.0 (research; respects-robots; one-attempt)"
HEADERS = {
    "User-Agent": USER_AGENT,
    "Accept": "text/html,application/xhtml+xml",
    "Accept-Language": "en-US,en;q=0.9",
    "Connection": "close",
}

# Minimum extracted text length to be considered successful
# (You can tune this; 400 is a reasonable default to avoid empty shells)
MIN_CONTENT_LENGTH = 400

# JS-required / blocked pattern detection (compiled regex for speed + correctness)
_JS_REQUIRED_REGEXES = [
    re.compile(r"<noscript\b", re.I),
    re.compile(r"enable javascript", re.I),
    re.compile(r"requires javascript", re.I),
    re.compile(r"please enable.*javascript", re.I),
    re.compile(r"you need to enable javascript", re.I),
    re.compile(r"__NEXT_DATA__", re.I),                 # Next.js shell often indicates JS-heavy
    re.compile(r"window\.__INITIAL_STATE__", re.I),     # SPA state injection
]

_BLOCKED_REGEXES = [
    re.compile(r"access denied", re.I),
    re.compile(r"bot detected", re.I),
    re.compile(r"verify you are human", re.I),
    re.compile(r"captcha", re.I),
    re.compile(r"cloudflare", re.I),
    re.compile(r"attention required", re.I),
    re.compile(r"unusual traffic", re.I),
    re.compile(r"rate limit", re.I),
]

# ============================================================
# CONTENT EXTRACTION
# ============================================================

PUBLISHER_SELECTORS: Dict[str, Dict[str, str]] = {
    "isw": {
        "headline": "h1.page-title, h1.field--name-title, h1",
        "content": "div.field--name-body, article, main",
        "date": "time[datetime], time",
    },
    "csis": {
        "headline": "h1.title, h1",
        "content": "div.body-content, div.field--name-body, article, main",
        "date": "time[datetime], time",
    },
    "rusi": {
        "headline": "h1",
        "content": "div.content-body, div.field--name-body, article, main",
        "date": "time[datetime], time, span.date",
    },
    "_default": {
        "headline": "h1, article h1, .headline, .title",
        "content": "article, .article-body, .post-content, .entry-content, main",
        "date": "time[datetime], time, .date, .published",
    },
}


def get_selectors(publisher_id: str) -> Dict[str, str]:
    return PUBLISHER_SELECTORS.get(publisher_id, PUBLISHER_SELECTORS["_default"])


def clean_text(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r"\s+", " ", text)
    text = re.sub(r"\s*\[\s*\]\s*", "", text)
    text = re.sub(r"Share this article", "", text, flags=re.I)
    text = re.sub(r"Read more:", "", text, flags=re.I)
    return text.strip()


def _try_parse_datetime(dt_str: str) -> Optional[int]:
    """
    Best-effort ISO-ish datetime parsing -> epoch ms.
    Never throws.
    """
    if not dt_str:
        return None
    s = dt_str.strip()
    # Normalize Z
    s = s.replace("Z", "+00:00")
    try:
        dt = datetime.fromisoformat(s)
        return int(dt.timestamp() * 1000)
    except Exception:
        return None


def extract_content(html: str, publisher_id: str) -> Tuple[Optional[str], Optional[str], Optional[int]]:
    soup = BeautifulSoup(html, "html.parser")
    selectors = get_selectors(publisher_id)

    # Remove obvious non-content
    for tag in soup.find_all(["script", "style", "nav", "footer", "aside", "iframe"]):
        tag.decompose()

    # Headline
    headline = None
    h = soup.select_one(selectors["headline"])
    if h:
        headline = clean_text(h.get_text(" ", strip=True))

    # Content
    full_text = None
    content_elem = soup.select_one(selectors["content"])
    if content_elem:
        paragraphs = content_elem.find_all(["p", "h2", "h3", "li"])
        if paragraphs:
            parts = [clean_text(p.get_text(" ", strip=True)) for p in paragraphs]
            parts = [p for p in parts if p]  # drop empties
            full_text = "\n\n".join(parts) if parts else None
        else:
            full_text = clean_text(content_elem.get_text(" ", strip=True))

    # Date
    published_at = None
    date_elem = soup.select_one(selectors["date"])
    if date_elem:
        dt_attr = date_elem.get("datetime")
        if dt_attr:
            published_at = _try_parse_datetime(dt_attr)

    return headline, full_text, published_at

# ============================================================
# FAILURE CLASSIFICATION
# ============================================================

def _matches_any(regexes: List[re.Pattern], text: str) -> Optional[str]:
    for rgx in regexes:
        if rgx.search(text):
            return rgx.pattern
    return None


def classify_failure(
    http_status: Optional[int],
    html: Optional[str],
    error: Optional[Exception],
    extracted_text: Optional[str] = None,
) -> Tuple[ScrapeFailureReason, str]:
    """
    Returns (reason, message). Never throws.
    """
    # 1) HTTP status first (most authoritative)
    if http_status is not None:
        if http_status in (401, 403):
            return ScrapeFailureReason.BLOCKED, f"Access denied ({http_status})"
        if http_status in (404, 410):
            return ScrapeFailureReason.NOT_FOUND, f"Not found ({http_status})"
        if http_status == 429:
            return ScrapeFailureReason.RATE_LIMITED, "Rate limited (429)"
        if 500 <= http_status <= 599:
            return ScrapeFailureReason.SERVER_ERROR, f"Server error ({http_status})"

    # 2) Content-based detection
    if html:
        low = html.lower()
        hit = _matches_any(_BLOCKED_REGEXES, low)
        if hit:
            return ScrapeFailureReason.BLOCKED, f"Blocked pattern matched: {hit}"

        hit = _matches_any(_JS_REQUIRED_REGEXES, html)
        if hit:
            return ScrapeFailureReason.JS_REQUIRED, f"JS-required pattern matched: {hit}"

    # 3) Extracted-text hints (if we got some text but it's suspicious)
    if extracted_text is not None:
        t = extracted_text.strip()
        if len(t) > 0 and len(t) < MIN_CONTENT_LENGTH:
            # check for JS-required hints in extracted text too
            hit = _matches_any(_JS_REQUIRED_REGEXES, t)
            if hit:
                return ScrapeFailureReason.JS_REQUIRED, f"JS-required hint in extracted text: {hit}"
            return ScrapeFailureReason.TOO_SHORT, f"Extracted text too short ({len(t)} chars)"

        if extracted_text is None or len(t) == 0:
            return ScrapeFailureReason.PARSE_ERROR, "No extractable content found"

    # 4) Exception-based
    if error:
        s = str(error).lower()
        if "timeout" in s or "timed out" in s:
            return ScrapeFailureReason.TIMEOUT, str(error)
        # requests often includes these substrings
        if any(k in s for k in ["connection", "dns", "name resolution", "network", "ssl", "proxy"]):
            return ScrapeFailureReason.NETWORK_ERROR, str(error)
        return ScrapeFailureReason.UNKNOWN, str(error)

    return ScrapeFailureReason.UNKNOWN, "Unknown failure"

# ============================================================
# MAIN SCRAPER
# ============================================================

def _stable_article_id(url: str, headline: Optional[str], published_at: Optional[int]) -> str:
    """
    Stable ID: same URL/headline/date -> same articleId across runs.
    """
    base = f"{url}|{headline or ''}|{published_at or ''}"
    return hashlib.sha256(base.encode("utf-8")).hexdigest()[:16]


def execute_scrape(request: ScrapeRequest) -> ScrapeResponse:
    """
    Execute ONE scrape attempt. NO retries.
    """
    start_time = time.time()
    scraped_at = int(time.time() * 1000)

    try:
        resp = requests.get(
            request.url,
            headers=HEADERS,
            timeout=request.timeoutMs / 1000,
            allow_redirects=True,
        )

        duration_ms = int((time.time() - start_time) * 1000)

        # Non-200 -> classify
        if resp.status_code != 200:
            reason, message = classify_failure(resp.status_code, resp.text, None)
            return ScrapeResponse(
                requestId=request.requestId,
                signalId=request.signalId,
                publisherId=request.publisherId,
                url=request.url,
                ok=False,
                failureReason=reason,
                errorMessage=message,
                httpStatus=resp.status_code,
                durationMs=duration_ms,
                contentLength=len(resp.text or ""),
                scrapedAt=scraped_at,
            )

        html = resp.text or ""

        # Early classify blocked/js shells based on HTML
        early_reason, early_message = classify_failure(None, html, None)
        if early_reason in (ScrapeFailureReason.BLOCKED, ScrapeFailureReason.JS_REQUIRED):
            return ScrapeResponse(
                requestId=request.requestId,
                signalId=request.signalId,
                publisherId=request.publisherId,
                url=request.url,
                ok=False,
                failureReason=early_reason,
                errorMessage=early_message,
                httpStatus=resp.status_code,
                durationMs=duration_ms,
                contentLength=len(html),
                scrapedAt=scraped_at,
            )

        # Extract
        headline, full_text, published_at = extract_content(html, request.publisherId)

        # Validate extracted text
        if not full_text or len(full_text.strip()) < MIN_CONTENT_LENGTH:
            reason, message = classify_failure(
                http_status=None,
                html=html,
                error=None,
                extracted_text=full_text or ""
            )
            return ScrapeResponse(
                requestId=request.requestId,
                signalId=request.signalId,
                publisherId=request.publisherId,
                url=request.url,
                ok=False,
                failureReason=reason,
                errorMessage=message,
                httpStatus=resp.status_code,
                durationMs=duration_ms,
                contentLength=len(html),
                scrapedAt=scraped_at,
            )

        # Success
        article_id = _stable_article_id(request.url, headline, published_at)
        return ScrapeResponse(
            requestId=request.requestId,
            signalId=request.signalId,
            publisherId=request.publisherId,
            url=request.url,
            ok=True,
            headline=headline,
            fullText=full_text,
            publishedAt=published_at,
            articleId=article_id,
            durationMs=duration_ms,
            contentLength=len(full_text),
            scrapedAt=scraped_at,
        )

    except requests.Timeout as e:
        duration_ms = int((time.time() - start_time) * 1000)
        return ScrapeResponse(
            requestId=request.requestId,
            signalId=request.signalId,
            publisherId=request.publisherId,
            url=request.url,
            ok=False,
            failureReason=ScrapeFailureReason.TIMEOUT,
            errorMessage=f"Timeout after {request.timeoutMs}ms",
            durationMs=duration_ms,
            scrapedAt=scraped_at,
        )

    except requests.RequestException as e:
        duration_ms = int((time.time() - start_time) * 1000)
        reason, message = classify_failure(None, None, e)
        return ScrapeResponse(
            requestId=request.requestId,
            signalId=request.signalId,
            publisherId=request.publisherId,
            url=request.url,
            ok=False,
            failureReason=reason,
            errorMessage=message,
            durationMs=duration_ms,
            scrapedAt=scraped_at,
        )

    except Exception as e:
        duration_ms = int((time.time() - start_time) * 1000)
        reason, message = classify_failure(None, None, e)
        return ScrapeResponse(
            requestId=request.requestId,
            signalId=request.signalId,
            publisherId=request.publisherId,
            url=request.url,
            ok=False,
            failureReason=reason,
            errorMessage=message,
            durationMs=duration_ms,
            scrapedAt=scraped_at,
        )

# ============================================================
# BATCH PROCESSING (OPTIONAL)
# ============================================================

def process_scrape_batch(requests_list: List[ScrapeRequest], delay_ms: int = 2000) -> List[ScrapeResponse]:
    """
    Process requests sequentially with polite delay.
    """
    responses: List[ScrapeResponse] = []
    for i, req in enumerate(requests_list):
        if i > 0:
            time.sleep(delay_ms / 1000)

        logger.info(f"Scraping [{i+1}/{len(requests_list)}]: {req.url}")
        res = execute_scrape(req)
        responses.append(res)

        if res.ok:
            logger.info(f"  Success: {res.contentLength} chars")
        else:
            reason = res.failureReason.value if res.failureReason else "unknown"
            logger.warning(f"  Failed: {reason}")

    return responses


def compute_batch_stats(responses: List[ScrapeResponse]) -> Dict[str, Any]:
    stats: Dict[str, Any] = {
        "total": len(responses),
        "success": 0,
        "failed": 0,
        "by_failure_reason": {},
        "avg_duration_ms": 0,
        "total_content_length": 0,
        "success_rate": 0.0,
    }

    if not responses:
        return stats

    total_duration = 0
    for r in responses:
        total_duration += r.durationMs
        if r.ok:
            stats["success"] += 1
            stats["total_content_length"] += r.contentLength
        else:
            stats["failed"] += 1
            reason = r.failureReason.value if r.failureReason else "unknown"
            stats["by_failure_reason"][reason] = stats["by_failure_reason"].get(reason, 0) + 1

    stats["avg_duration_ms"] = total_duration // len(responses)
    stats["success_rate"] = stats["success"] / stats["total"]
    return stats

# ============================================================
# CLI
# ============================================================

if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Pi Scraper")
    parser.add_argument("url", nargs="?", help="URL to scrape")
    parser.add_argument("--publisher", default="isw", help="Publisher ID")
    parser.add_argument("--timeout", type=int, default=30000, help="Timeout (ms)")
    args = parser.parse_args()

    if not args.url:
        parser.print_help()
        raise SystemExit(0)

    req = ScrapeRequest(
        requestId="cli-test",
        signalId="cli-signal",
        publisherId=args.publisher,
        url=args.url,
        region="test",
        timeoutMs=args.timeout,
    )

    print(f"Scraping: {args.url}")
    print(f"Publisher: {args.publisher}\n")

    res = execute_scrape(req)

    if res.ok:
        print("SUCCESS")
        print(f"  Headline: {res.headline}")
        print(f"  Content length: {res.contentLength} chars")
        print(f"  Duration: {res.durationMs}ms")
        print(f"  Article ID: {res.articleId}")
        if res.fullText:
            print(f"\n  Preview: {res.fullText[:500]}...")
    else:
        print("FAILED")
        reason = res.failureReason.value if res.failureReason else "unknown"
        print(f"  Reason: {reason}")
        print(f"  Message: {res.errorMessage}")
        print(f"  HTTP Status: {res.httpStatus}")
        print(f"  Duration: {res.durationMs}ms")

