"""
PUBLISHER SIGNAL LAYER
======================

Signals are FIRST-CLASS citizens.
This layer ingests signals from publishers, NOT articles.

Signal sources:
1. X posts from official publisher accounts
2. Site index pages (list pages only)
3. RSS metadata (title + URL only)

This layer does NOT:
- Scrape full articles
- Extract content
- Determine truth

It ONLY:
- Detects that something happened
- Records when it happened
- Notes who reported it
- Provides a URL for potential enrichment

Signals are usable for intelligence even without full article text.
"""

import hashlib
import time
import logging
import re
from dataclasses import dataclass, field, asdict
from typing import List, Optional, Dict, Any, Literal
from datetime import datetime
from enum import Enum

# ============================================================
# LOGGING
# ============================================================

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# TYPES
# ============================================================

class SignalSourceType(str, Enum):
    X = "x"           # X (Twitter) post
    INDEX = "index"   # Site index/list page
    RSS = "rss"       # RSS feed metadata


class SignalStrength(str, Enum):
    HIGH = "high"       # Breaking news, primary source
    MEDIUM = "medium"   # Standard news, secondary confirmation
    LOW = "low"         # Routine, background noise


@dataclass
class PublisherSignal:
    """
    A signal from a publisher indicating something happened.
    
    This is NOT an article. It's a pointer + context.
    Signals can drive intelligence even without full article scraping.
    """
    
    # === IDENTITY ===
    id: str                          # Unique hash of (url + publisherId + detectedAt)
    publisherId: str                 # Reference to publisher registry
    
    # === SOURCE ===
    sourceType: SignalSourceType     # x, index, or rss
    url: Optional[str] = None        # Article URL (if available)
    sourceUrl: Optional[str] = None  # Where we found this (index page, RSS feed)
    
    # === CONTENT ===
    headline: Optional[str] = None   # Title/headline
    snippet: Optional[str] = None    # Brief excerpt (NOT full text)
    
    # === CLASSIFICATION ===
    region: str = "global"           # From publisher registry
    signalStrength: SignalStrength = SignalStrength.MEDIUM
    
    # === TEMPORAL ===
    detectedAt: int = 0              # When we found this signal (Unix ms)
    publishedAt: Optional[int] = None  # When publisher says it was published
    
    # === ENRICHMENT STATUS ===
    scrapeAttempted: bool = False    # Have we tried to scrape?
    scrapeSucceeded: bool = False    # Did scraping work?
    articleId: Optional[str] = None  # Link to article if upgraded
    
    # === METADATA ===
    xPostId: Optional[str] = None    # X post ID if from X
    xHandle: Optional[str] = None    # X handle if from X
    rawData: Optional[Dict[str, Any]] = None  # Original data for debugging
    
    # === SCHEMA ===
    schemaVersion: int = 1
    
    def __post_init__(self):
        if not self.id:
            self.id = self.generate_id()
        if not self.detectedAt:
            self.detectedAt = int(time.time() * 1000)
    
    def generate_id(self) -> str:
        """Generate deterministic ID."""
        key = f"{self.url or ''}:{self.publisherId}:{self.detectedAt}"
        return hashlib.sha256(key.encode()).hexdigest()[:16]
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for Firebase."""
        data = asdict(self)
        data['sourceType'] = self.sourceType.value
        data['signalStrength'] = self.signalStrength.value
        return data
    
    @property
    def has_url(self) -> bool:
        return self.url is not None and len(self.url) > 0
    
    @property
    def is_upgraded(self) -> bool:
        return self.articleId is not None


# ============================================================
# SIGNAL FACTORIES
# ============================================================

def create_x_signal(
    publisher_id: str,
    region: str,
    x_handle: str,
    post_id: str,
    text: str,
    url: Optional[str],
    posted_at: Optional[int],
    signal_strength: SignalStrength = SignalStrength.MEDIUM,
) -> PublisherSignal:
    """Create signal from X post."""
    
    # Extract headline from post text (first sentence or 100 chars)
    headline = text.split('.')[0][:100] if text else None
    
    return PublisherSignal(
        id="",
        publisherId=publisher_id,
        sourceType=SignalSourceType.X,
        url=url,
        sourceUrl=f"https://x.com/{x_handle}/status/{post_id}",
        headline=headline,
        snippet=text[:280] if text else None,
        region=region,
        signalStrength=signal_strength,
        detectedAt=int(time.time() * 1000),
        publishedAt=posted_at,
        xPostId=post_id,
        xHandle=x_handle,
    )


def create_index_signal(
    publisher_id: str,
    region: str,
    article_url: str,
    index_url: str,
    headline: str,
    snippet: Optional[str] = None,
    signal_strength: SignalStrength = SignalStrength.MEDIUM,
) -> PublisherSignal:
    """Create signal from site index page."""
    
    return PublisherSignal(
        id="",
        publisherId=publisher_id,
        sourceType=SignalSourceType.INDEX,
        url=article_url,
        sourceUrl=index_url,
        headline=headline,
        snippet=snippet,
        region=region,
        signalStrength=signal_strength,
        detectedAt=int(time.time() * 1000),
    )


def create_rss_signal(
    publisher_id: str,
    region: str,
    article_url: str,
    feed_url: str,
    headline: str,
    published_at: Optional[int] = None,
    snippet: Optional[str] = None,
    signal_strength: SignalStrength = SignalStrength.MEDIUM,
) -> PublisherSignal:
    """Create signal from RSS feed."""
    
    return PublisherSignal(
        id="",
        publisherId=publisher_id,
        sourceType=SignalSourceType.RSS,
        url=article_url,
        sourceUrl=feed_url,
        headline=headline,
        snippet=snippet[:280] if snippet else None,
        region=region,
        signalStrength=signal_strength,
        detectedAt=int(time.time() * 1000),
        publishedAt=published_at,
    )


# ============================================================
# SIGNAL STRENGTH DETERMINATION
# ============================================================

# Keywords that indicate high-strength signals
HIGH_STRENGTH_KEYWORDS = {
    'breaking', 'urgent', 'just in', 'alert', 'confirmed',
    'killed', 'strike', 'attack', 'explosion', 'missile',
    'troops', 'invasion', 'war', 'declared', 'emergency',
}

# Keywords that indicate low-strength signals
LOW_STRENGTH_KEYWORDS = {
    'opinion', 'analysis', 'editorial', 'commentary', 'review',
    'podcast', 'newsletter', 'subscribe', 'watch', 'listen',
}


def determine_signal_strength(
    headline: Optional[str],
    snippet: Optional[str],
    publisher_tier: int,
) -> SignalStrength:
    """
    Determine signal strength from content and publisher.
    
    NOT ML-based. Simple keyword + tier heuristics.
    """
    text = f"{headline or ''} {snippet or ''}".lower()
    
    # Check for high-strength indicators
    high_matches = sum(1 for kw in HIGH_STRENGTH_KEYWORDS if kw in text)
    
    # Check for low-strength indicators
    low_matches = sum(1 for kw in LOW_STRENGTH_KEYWORDS if kw in text)
    
    # Tier 1 publishers get boost
    if publisher_tier == 1:
        high_matches += 1
    elif publisher_tier == 3:
        low_matches += 1
    
    # Determine strength
    if high_matches >= 2:
        return SignalStrength.HIGH
    elif low_matches >= 2:
        return SignalStrength.LOW
    elif high_matches > low_matches:
        return SignalStrength.HIGH
    elif low_matches > high_matches:
        return SignalStrength.LOW
    else:
        return SignalStrength.MEDIUM


# ============================================================
# SIGNAL DEDUPLICATION
# ============================================================

def compute_signal_fingerprint(signal: PublisherSignal) -> str:
    """
    Compute fingerprint for deduplication.
    
    Two signals are duplicates if they have the same:
    - URL, OR
    - Publisher + similar headline
    """
    if signal.url:
        # URL-based fingerprint
        return hashlib.sha256(signal.url.encode()).hexdigest()[:16]
    
    if signal.headline:
        # Headline-based fingerprint (normalized)
        normalized = re.sub(r'\W+', '', signal.headline.lower())
        key = f"{signal.publisherId}:{normalized[:50]}"
        return hashlib.sha256(key.encode()).hexdigest()[:16]
    
    # Fallback to ID
    return signal.id


def deduplicate_signals(
    new_signals: List[PublisherSignal],
    existing_fingerprints: set,
) -> List[PublisherSignal]:
    """
    Remove duplicate signals.
    
    Returns only signals not in existing_fingerprints.
    """
    unique = []
    seen = set(existing_fingerprints)
    
    for signal in new_signals:
        fp = compute_signal_fingerprint(signal)
        if fp not in seen:
            unique.append(signal)
            seen.add(fp)
    
    return unique


# ============================================================
# SIGNAL VALIDATION
# ============================================================

def validate_signal(signal: PublisherSignal) -> List[str]:
    """
    Validate a signal.
    
    Returns list of errors (empty if valid).
    """
    errors = []
    
    if not signal.publisherId:
        errors.append("Missing publisherId")
    
    if not signal.headline and not signal.url:
        errors.append("Signal must have headline or URL")
    
    if signal.detectedAt < 1577836800000:  # Before 2020
        errors.append(f"Invalid detectedAt: {signal.detectedAt}")
    
    if signal.url and not signal.url.startswith('http'):
        errors.append(f"Invalid URL: {signal.url}")
    
    return errors


def is_valid_signal(signal: PublisherSignal) -> bool:
    """Check if signal is valid."""
    return len(validate_signal(signal)) == 0


# ============================================================
# SIGNAL STATISTICS
# ============================================================

def compute_signal_stats(signals: List[PublisherSignal]) -> Dict[str, Any]:
    """Compute statistics over a batch of signals."""
    stats = {
        "total": len(signals),
        "by_source_type": {},
        "by_strength": {},
        "by_region": {},
        "by_publisher": {},
        "with_url": 0,
        "with_headline": 0,
    }
    
    for signal in signals:
        # By source type
        st = signal.sourceType.value
        stats["by_source_type"][st] = stats["by_source_type"].get(st, 0) + 1
        
        # By strength
        ss = signal.signalStrength.value
        stats["by_strength"][ss] = stats["by_strength"].get(ss, 0) + 1
        
        # By region
        stats["by_region"][signal.region] = stats["by_region"].get(signal.region, 0) + 1
        
        # By publisher
        stats["by_publisher"][signal.publisherId] = stats["by_publisher"].get(signal.publisherId, 0) + 1
        
        # Content presence
        if signal.url:
            stats["with_url"] += 1
        if signal.headline:
            stats["with_headline"] += 1
    
    return stats


# ============================================================
# CLI
# ============================================================

if __name__ == "__main__":
    # Demo signal creation
    print("Creating demo signals...\n")
    
    # X signal
    x_signal = create_x_signal(
        publisher_id="reuters",
        region="global",
        x_handle="Reuters",
        post_id="1234567890",
        text="BREAKING: Major development reported in ongoing conflict zone",
        url="https://www.reuters.com/world/article123",
        posted_at=int(time.time() * 1000),
        signal_strength=SignalStrength.HIGH,
    )
    print(f"X Signal: {x_signal.headline}")
    print(f"  ID: {x_signal.id}")
    print(f"  Strength: {x_signal.signalStrength.value}")
    
    # Index signal
    index_signal = create_index_signal(
        publisher_id="isw",
        region="europe",
        article_url="https://www.understandingwar.org/backgrounder/russian-offensive-assessment",
        index_url="https://www.understandingwar.org/",
        headline="Russian Offensive Campaign Assessment, December 21, 2025",
        snippet="Key takeaways from today's assessment...",
    )
    print(f"\nIndex Signal: {index_signal.headline}")
    print(f"  ID: {index_signal.id}")
    
    # RSS signal
    rss_signal = create_rss_signal(
        publisher_id="bbc",
        region="europe",
        article_url="https://www.bbc.com/news/world-12345",
        feed_url="http://feeds.bbci.co.uk/news/world/rss.xml",
        headline="Analysis: What the latest developments mean",
        signal_strength=SignalStrength.LOW,
    )
    print(f"\nRSS Signal: {rss_signal.headline}")
    print(f"  ID: {rss_signal.id}")
    print(f"  Strength: {rss_signal.signalStrength.value}")
    
    # Stats
    signals = [x_signal, index_signal, rss_signal]
    stats = compute_signal_stats(signals)
    print(f"\nSignal Stats:")
    print(f"  Total: {stats['total']}")
    print(f"  By source: {stats['by_source_type']}")
    print(f"  By strength: {stats['by_strength']}")
