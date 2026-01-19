"""
SCRAPE DECISION ENGINE
======================

Deterministic decision layer for scraping.

Given a PublisherSignal, decides:
1. Should we attempt to scrape?
2. If no, why not?

CRITICAL RULES:
- ONE attempt only
- NO retries
- NEVER block pipeline
- Failures downgrade signal, never delete

Decision factors:
1. Publisher policy (allowAttempt)
2. URL presence and format
3. Recent failure history
4. Rate limiting

This is NOT about "can we scrape" (technical).
This is about "should we scrape" (policy).
"""

import time
import logging
import re
from dataclasses import dataclass, asdict
from typing import Optional, Dict, Any, List, Tuple
from enum import Enum

# ============================================================
# LOGGING
# ============================================================

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# TYPES
# ============================================================

class ScrapeDecision(str, Enum):
    ATTEMPT = "attempt"           # Proceed with scrape
    SKIP_NO_URL = "skip_no_url"   # No URL to scrape
    SKIP_POLICY = "skip_policy"   # Publisher doesn't allow
    SKIP_BLOCKED = "skip_blocked" # Known to be blocked
    SKIP_PAYWALL = "skip_paywall" # Paywall detected
    SKIP_RECENT_FAIL = "skip_recent_fail"  # Failed recently
    SKIP_RATE_LIMIT = "skip_rate_limit"    # Too many attempts


@dataclass
class ScrapeDecisionResult:
    """Result of scrape decision."""
    decision: ScrapeDecision
    shouldAttempt: bool
    reason: str
    publisherId: str
    url: Optional[str]
    signalId: str
    decidedAt: int
    
    def to_dict(self) -> Dict[str, Any]:
        data = asdict(self)
        data['decision'] = self.decision.value
        return data


class ScrapeResult(str, Enum):
    """Result of a scrape attempt."""
    SUCCESS = "success"
    BLOCKED = "blocked"           # 403, bot detection
    NOT_FOUND = "not_found"       # 404
    TIMEOUT = "timeout"           # Timed out
    TOO_SHORT = "too_short"       # Content too short
    JS_REQUIRED = "js_required"   # Needs JavaScript
    PARSE_ERROR = "parse_error"   # Couldn't extract content
    NETWORK_ERROR = "network_error"  # Connection failed
    UNKNOWN = "unknown"           # Other failure


@dataclass
class ScrapeAttemptRecord:
    """Record of a scrape attempt."""
    signalId: str
    publisherId: str
    url: str
    attemptedAt: int
    result: ScrapeResult
    durationMs: int
    errorMessage: Optional[str] = None
    articleId: Optional[str] = None  # If successful
    
    def to_dict(self) -> Dict[str, Any]:
        data = asdict(self)
        data['result'] = self.result.value
        return data


# ============================================================
# FAILURE TRACKING
# ============================================================

# In-memory failure tracking (would be Redis/Firebase in production)
_failure_history: Dict[str, List[Tuple[int, ScrapeResult]]] = {}
_rate_limits: Dict[str, List[int]] = {}

# Configuration
FAILURE_WINDOW_MS = 3600000  # 1 hour
FAILURE_THRESHOLD = 3        # Failures before skip
RATE_LIMIT_WINDOW_MS = 60000  # 1 minute
RATE_LIMIT_MAX = 5           # Max attempts per window


def record_failure(publisher_id: str, result: ScrapeResult):
    """Record a scrape failure."""
    if publisher_id not in _failure_history:
        _failure_history[publisher_id] = []
    
    _failure_history[publisher_id].append((int(time.time() * 1000), result))
    
    # Prune old entries
    cutoff = int(time.time() * 1000) - FAILURE_WINDOW_MS
    _failure_history[publisher_id] = [
        (ts, r) for ts, r in _failure_history[publisher_id]
        if ts > cutoff
    ]


def get_recent_failures(publisher_id: str) -> int:
    """Get count of recent failures for publisher."""
    if publisher_id not in _failure_history:
        return 0
    
    cutoff = int(time.time() * 1000) - FAILURE_WINDOW_MS
    return sum(1 for ts, _ in _failure_history[publisher_id] if ts > cutoff)


def record_attempt(publisher_id: str):
    """Record a scrape attempt for rate limiting."""
    if publisher_id not in _rate_limits:
        _rate_limits[publisher_id] = []
    
    _rate_limits[publisher_id].append(int(time.time() * 1000))
    
    # Prune old entries
    cutoff = int(time.time() * 1000) - RATE_LIMIT_WINDOW_MS
    _rate_limits[publisher_id] = [
        ts for ts in _rate_limits[publisher_id] if ts > cutoff
    ]


def get_recent_attempts(publisher_id: str) -> int:
    """Get count of recent attempts for publisher."""
    if publisher_id not in _rate_limits:
        return 0
    
    cutoff = int(time.time() * 1000) - RATE_LIMIT_WINDOW_MS
    return sum(1 for ts in _rate_limits[publisher_id] if ts > cutoff)


# ============================================================
# URL VALIDATION
# ============================================================

# URLs that are never worth scraping
SKIP_URL_PATTERNS = [
    r'/video/',
    r'/live/',
    r'/podcast/',
    r'/newsletter/',
    r'/subscribe',
    r'/login',
    r'/register',
    r'\.(pdf|mp3|mp4|jpg|png|gif)$',
    r'/tag/',
    r'/category/',
    r'/author/',
]


def is_scrapeable_url(url: str) -> bool:
    """Check if URL is worth attempting to scrape."""
    if not url:
        return False
    
    if not url.startswith('http'):
        return False
    
    url_lower = url.lower()
    for pattern in SKIP_URL_PATTERNS:
        if re.search(pattern, url_lower):
            return False
    
    return True


# ============================================================
# DECISION ENGINE
# ============================================================

def decide_scrape(
    signal_id: str,
    publisher_id: str,
    url: Optional[str],
    publisher_policy: Dict[str, Any],
) -> ScrapeDecisionResult:
    """
    Decide whether to attempt scraping.
    
    This is DETERMINISTIC. Same inputs always give same output
    (modulo time-based failure tracking).
    
    Args:
        signal_id: Signal ID
        publisher_id: Publisher ID
        url: Article URL (may be None)
        publisher_policy: Publisher's scrape policy from registry
    
    Returns:
        ScrapeDecisionResult with decision and reason
    """
    now = int(time.time() * 1000)
    
    # 1. Check URL presence
    if not url:
        return ScrapeDecisionResult(
            decision=ScrapeDecision.SKIP_NO_URL,
            shouldAttempt=False,
            reason="No URL provided in signal",
            publisherId=publisher_id,
            url=None,
            signalId=signal_id,
            decidedAt=now,
        )
    
    # 2. Check URL format
    if not is_scrapeable_url(url):
        return ScrapeDecisionResult(
            decision=ScrapeDecision.SKIP_NO_URL,
            shouldAttempt=False,
            reason=f"URL not scrapeable: {url}",
            publisherId=publisher_id,
            url=url,
            signalId=signal_id,
            decidedAt=now,
        )
    
    # 3. Check publisher policy
    if not publisher_policy.get('allowAttempt', False):
        return ScrapeDecisionResult(
            decision=ScrapeDecision.SKIP_POLICY,
            shouldAttempt=False,
            reason="Publisher does not allow scraping",
            publisherId=publisher_id,
            url=url,
            signalId=signal_id,
            decidedAt=now,
        )
    
    # 4. Check if known blocked
    if publisher_policy.get('knownBlocked', False):
        return ScrapeDecisionResult(
            decision=ScrapeDecision.SKIP_BLOCKED,
            shouldAttempt=False,
            reason="Publisher known to block scrapers",
            publisherId=publisher_id,
            url=url,
            signalId=signal_id,
            decidedAt=now,
        )
    
    # 5. Check paywall
    if publisher_policy.get('hasPaywall', False):
        return ScrapeDecisionResult(
            decision=ScrapeDecision.SKIP_PAYWALL,
            shouldAttempt=False,
            reason="Publisher has paywall",
            publisherId=publisher_id,
            url=url,
            signalId=signal_id,
            decidedAt=now,
        )
    
    # 6. Check recent failure history
    recent_failures = get_recent_failures(publisher_id)
    if recent_failures >= FAILURE_THRESHOLD:
        return ScrapeDecisionResult(
            decision=ScrapeDecision.SKIP_RECENT_FAIL,
            shouldAttempt=False,
            reason=f"Publisher has {recent_failures} recent failures",
            publisherId=publisher_id,
            url=url,
            signalId=signal_id,
            decidedAt=now,
        )
    
    # 7. Check rate limiting
    recent_attempts = get_recent_attempts(publisher_id)
    if recent_attempts >= RATE_LIMIT_MAX:
        return ScrapeDecisionResult(
            decision=ScrapeDecision.SKIP_RATE_LIMIT,
            shouldAttempt=False,
            reason=f"Rate limit: {recent_attempts} attempts in window",
            publisherId=publisher_id,
            url=url,
            signalId=signal_id,
            decidedAt=now,
        )
    
    # 8. All checks passed - attempt scrape
    record_attempt(publisher_id)
    
    return ScrapeDecisionResult(
        decision=ScrapeDecision.ATTEMPT,
        shouldAttempt=True,
        reason="All checks passed",
        publisherId=publisher_id,
        url=url,
        signalId=signal_id,
        decidedAt=now,
    )


# ============================================================
# RESULT HANDLING
# ============================================================

def handle_scrape_result(
    signal_id: str,
    publisher_id: str,
    url: str,
    result: ScrapeResult,
    duration_ms: int,
    error_message: Optional[str] = None,
    article_id: Optional[str] = None,
) -> ScrapeAttemptRecord:
    """
    Handle result of a scrape attempt.
    
    - Records failures for future decisions
    - Creates attempt record for audit
    - Does NOT delete or retry
    """
    record = ScrapeAttemptRecord(
        signalId=signal_id,
        publisherId=publisher_id,
        url=url,
        attemptedAt=int(time.time() * 1000),
        result=result,
        durationMs=duration_ms,
        errorMessage=error_message,
        articleId=article_id,
    )
    
    # Track failures
    if result != ScrapeResult.SUCCESS:
        record_failure(publisher_id, result)
        logger.warning(f"Scrape failed: {publisher_id} - {result.value} - {url}")
    else:
        logger.info(f"Scrape succeeded: {publisher_id} - {url}")
    
    return record


# ============================================================
# BATCH PROCESSING
# ============================================================

def process_signal_batch(
    signals: List[Dict[str, Any]],
    publisher_registry: Dict[str, Dict[str, Any]],
) -> Tuple[List[ScrapeDecisionResult], Dict[str, int]]:
    """
    Process a batch of signals and decide which to scrape.
    
    Args:
        signals: List of signal dicts with id, publisherId, url
        publisher_registry: Registry of publishers with policies
    
    Returns:
        (decisions, stats)
    """
    decisions = []
    stats = {d.value: 0 for d in ScrapeDecision}
    
    for signal in signals:
        publisher_id = signal.get('publisherId', '')
        publisher = publisher_registry.get(publisher_id, {})
        policy = publisher.get('scrapePolicy', {})
        
        decision = decide_scrape(
            signal_id=signal.get('id', ''),
            publisher_id=publisher_id,
            url=signal.get('url'),
            publisher_policy=policy,
        )
        
        decisions.append(decision)
        stats[decision.decision.value] += 1
    
    return decisions, stats


# ============================================================
# CLI
# ============================================================

if __name__ == "__main__":
    print("Scrape Decision Engine Demo\n")
    
    # Mock publisher policies
    policies = {
        "isw": {"allowAttempt": True, "maxAttempts": 1, "timeoutMs": 30000},
        "reuters": {"allowAttempt": False, "knownBlocked": True},
        "scmp": {"allowAttempt": False, "hasPaywall": True},
    }
    
    # Test decisions
    tests = [
        ("sig1", "isw", "https://www.understandingwar.org/article123"),
        ("sig2", "reuters", "https://www.reuters.com/article123"),
        ("sig3", "scmp", "https://www.scmp.com/article123"),
        ("sig4", "isw", None),
        ("sig5", "isw", "https://www.understandingwar.org/video/123"),
    ]
    
    print("Decisions:")
    for sig_id, pub_id, url in tests:
        decision = decide_scrape(sig_id, pub_id, url, policies.get(pub_id, {}))
        print(f"  {sig_id} ({pub_id}): {decision.decision.value}")
        print(f"    Reason: {decision.reason}")
        print()
    
    # Simulate failures
    print("\nSimulating failures for ISW...")
    for i in range(4):
        record_failure("isw", ScrapeResult.BLOCKED)
    
    decision = decide_scrape("sig6", "isw", "https://www.understandingwar.org/new", policies["isw"])
    print(f"After 4 failures: {decision.decision.value}")
    print(f"  Reason: {decision.reason}")
