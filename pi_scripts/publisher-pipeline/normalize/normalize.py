"""
NORMALIZATION LAYER
===================

ALL data — signals OR articles — must be normalized into a 
single canonical shape BEFORE usefulness runs.

This layer defines:
1. NormalizedRecord - the unified output format
2. Signal → NormalizedRecord conversion
3. Article → NormalizedRecord conversion
4. Upgrade logic (signal → article)

Both paths flow into:
- Usefulness layer
- Assessment layer
- Forecasting layer

The system MUST work if all scrapes fail.
Signals alone are sufficient for intelligence.
"""

import hashlib
import time
import logging
from dataclasses import dataclass, field, asdict
from typing import Optional, Dict, Any, List, Literal
from enum import Enum

# ============================================================
# LOGGING
# ============================================================

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# TYPES
# ============================================================

class RecordOrigin(str, Enum):
    """Origin of the normalized record."""
    SIGNAL_ONLY = "signal_only"      # Signal without article scrape
    SIGNAL_UPGRADED = "signal_upgraded"  # Signal with successful scrape
    DIRECT_ARTICLE = "direct_article"    # Article ingested directly


class ContentAvailability(str, Enum):
    """Availability of full content."""
    FULL = "full"                 # Full article text available
    PARTIAL = "partial"           # Only headline/snippet
    HEADLINE_ONLY = "headline_only"  # Only headline


@dataclass
class NormalizedRecord:
    """
    Unified record format for all ingested content.
    
    This is the ONLY format that flows to:
    - Usefulness layer
    - Assessment layer  
    - Forecasting layer
    
    Works for both signals (headline only) and articles (full text).
    """
    
    # === IDENTITY ===
    id: str                          # Unique identifier
    origin: RecordOrigin             # How this record was created
    
    # === SOURCE ===
    publisherId: str                 # Publisher registry ID
    publisherName: str               # Human-readable name
    publisherTier: int               # 1, 2, or 3
    url: Optional[str] = None        # Article URL
    
    # === CONTENT ===
    headline: str = ""               # Always present (from signal or article)
    snippet: Optional[str] = None    # Brief excerpt
    fullText: Optional[str] = None   # Full article text (if available)
    contentAvailability: ContentAvailability = ContentAvailability.HEADLINE_ONLY
    
    # === CLASSIFICATION ===
    region: str = "global"
    language: str = "en"
    category: str = "news"           # wire, news, analysis, government
    
    # === TEMPORAL ===
    publishedAt: Optional[int] = None    # When published
    detectedAt: int = 0                  # When signal was detected
    normalizedAt: int = 0                # When this record was created
    
    # === LINEAGE ===
    signalId: Optional[str] = None       # Original signal ID (if from signal)
    articleId: Optional[str] = None      # Article ID (if upgraded)
    signalSourceType: Optional[str] = None  # x, index, rss
    
    # === ENRICHMENT STATUS ===
    scrapeAttempted: bool = False
    scrapeSucceeded: bool = False
    scrapeFailureReason: Optional[str] = None
    
    # === USEFULNESS (attached later) ===
    usefulness: Optional[Dict[str, Any]] = None
    
    # === METADATA ===
    rawSignal: Optional[Dict[str, Any]] = None   # Original signal data
    rawArticle: Optional[Dict[str, Any]] = None  # Original article data
    
    # === SCHEMA ===
    schemaVersion: int = 1
    
    def __post_init__(self):
        if not self.normalizedAt:
            self.normalizedAt = int(time.time() * 1000)
        if not self.detectedAt:
            self.detectedAt = self.normalizedAt
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for Firebase."""
        data = asdict(self)
        data['origin'] = self.origin.value
        data['contentAvailability'] = self.contentAvailability.value
        return data
    
    @property
    def has_full_text(self) -> bool:
        return self.fullText is not None and len(self.fullText) > 100
    
    @property
    def word_count(self) -> int:
        if self.fullText:
            return len(self.fullText.split())
        if self.snippet:
            return len(self.snippet.split())
        return len(self.headline.split())
    
    @property
    def text_for_usefulness(self) -> str:
        """Get best available text for usefulness computation."""
        if self.fullText:
            return self.fullText
        if self.snippet:
            return f"{self.headline}. {self.snippet}"
        return self.headline


# ============================================================
# SIGNAL → NORMALIZED RECORD
# ============================================================

def normalize_signal(
    signal: Dict[str, Any],
    publisher: Dict[str, Any],
) -> NormalizedRecord:
    """
    Convert a signal to a normalized record.
    
    This creates a SIGNAL_ONLY record.
    Can be upgraded later if scraping succeeds.
    """
    headline = signal.get('headline', '') or ''
    snippet = signal.get('snippet')
    
    # Determine content availability
    if snippet and len(snippet) > 50:
        availability = ContentAvailability.PARTIAL
    elif headline:
        availability = ContentAvailability.HEADLINE_ONLY
    else:
        availability = ContentAvailability.HEADLINE_ONLY
    
    record = NormalizedRecord(
        id=signal.get('id', ''),
        origin=RecordOrigin.SIGNAL_ONLY,
        
        publisherId=signal.get('publisherId', ''),
        publisherName=publisher.get('name', signal.get('publisherId', '')),
        publisherTier=publisher.get('reliabilityTier', 2),
        url=signal.get('url'),
        
        headline=headline,
        snippet=snippet,
        fullText=None,
        contentAvailability=availability,
        
        region=signal.get('region', 'global'),
        language=publisher.get('language', 'en'),
        category=publisher.get('category', 'news'),
        
        publishedAt=signal.get('publishedAt'),
        detectedAt=signal.get('detectedAt', int(time.time() * 1000)),
        
        signalId=signal.get('id'),
        signalSourceType=signal.get('sourceType'),
        
        scrapeAttempted=signal.get('scrapeAttempted', False),
        scrapeSucceeded=False,
        
        rawSignal=signal,
    )
    
    return record


# ============================================================
# ARTICLE → NORMALIZED RECORD
# ============================================================

def normalize_article(
    article: Dict[str, Any],
    publisher: Dict[str, Any],
    original_signal: Optional[Dict[str, Any]] = None,
) -> NormalizedRecord:
    """
    Convert an article to a normalized record.
    
    If original_signal is provided, this is an UPGRADE.
    Otherwise, it's a DIRECT_ARTICLE ingestion.
    """
    full_text = article.get('fullText', '') or article.get('content', '') or ''
    headline = article.get('headline', '') or article.get('title', '') or ''
    snippet = article.get('snippet') or article.get('summary')
    
    # Extract snippet from full text if not provided
    if not snippet and full_text:
        # First 280 chars as snippet
        snippet = full_text[:280].rsplit(' ', 1)[0] + "..."
    
    # Determine content availability
    if full_text and len(full_text) > 100:
        availability = ContentAvailability.FULL
    elif snippet:
        availability = ContentAvailability.PARTIAL
    else:
        availability = ContentAvailability.HEADLINE_ONLY
    
    # Determine origin
    if original_signal:
        origin = RecordOrigin.SIGNAL_UPGRADED
        signal_id = original_signal.get('id')
        detected_at = original_signal.get('detectedAt', int(time.time() * 1000))
        signal_source_type = original_signal.get('sourceType')
    else:
        origin = RecordOrigin.DIRECT_ARTICLE
        signal_id = None
        detected_at = int(time.time() * 1000)
        signal_source_type = None
    
    record = NormalizedRecord(
        id=article.get('id', ''),
        origin=origin,
        
        publisherId=article.get('publisherId', publisher.get('id', '')),
        publisherName=publisher.get('name', ''),
        publisherTier=publisher.get('reliabilityTier', 2),
        url=article.get('url'),
        
        headline=headline,
        snippet=snippet,
        fullText=full_text if len(full_text) > 100 else None,
        contentAvailability=availability,
        
        region=article.get('region', publisher.get('region', 'global')),
        language=article.get('language', publisher.get('language', 'en')),
        category=publisher.get('category', 'news'),
        
        publishedAt=article.get('publishedAt'),
        detectedAt=detected_at,
        
        signalId=signal_id,
        articleId=article.get('id'),
        signalSourceType=signal_source_type,
        
        scrapeAttempted=True,
        scrapeSucceeded=True,
        
        rawSignal=original_signal,
        rawArticle=article,
    )
    
    return record


# ============================================================
# UPGRADE LOGIC
# ============================================================

def upgrade_signal_to_article(
    signal_record: NormalizedRecord,
    article: Dict[str, Any],
) -> NormalizedRecord:
    """
    Upgrade a signal-only record with article content.
    
    Preserves:
    - Original signal ID
    - Detection timestamp
    - Signal source type
    - Raw signal data
    
    Adds:
    - Full text
    - Article ID
    - Scrape success status
    """
    full_text = article.get('fullText', '') or article.get('content', '') or ''
    
    # Keep headline from article if available, otherwise use signal's
    headline = article.get('headline', '') or article.get('title', '') or signal_record.headline
    
    # Create upgraded record
    upgraded = NormalizedRecord(
        id=signal_record.id,  # Keep same ID
        origin=RecordOrigin.SIGNAL_UPGRADED,
        
        publisherId=signal_record.publisherId,
        publisherName=signal_record.publisherName,
        publisherTier=signal_record.publisherTier,
        url=signal_record.url or article.get('url'),
        
        headline=headline,
        snippet=signal_record.snippet or article.get('summary'),
        fullText=full_text if len(full_text) > 100 else None,
        contentAvailability=ContentAvailability.FULL if len(full_text) > 100 else ContentAvailability.PARTIAL,
        
        region=signal_record.region,
        language=signal_record.language,
        category=signal_record.category,
        
        publishedAt=article.get('publishedAt') or signal_record.publishedAt,
        detectedAt=signal_record.detectedAt,  # Preserve original detection
        
        signalId=signal_record.signalId,
        articleId=article.get('id'),
        signalSourceType=signal_record.signalSourceType,
        
        scrapeAttempted=True,
        scrapeSucceeded=True,
        
        rawSignal=signal_record.rawSignal,
        rawArticle=article,
    )
    
    logger.info(f"Upgraded signal {signal_record.signalId} → article {article.get('id')}")
    
    return upgraded


def mark_scrape_failed(
    signal_record: NormalizedRecord,
    failure_reason: str,
) -> NormalizedRecord:
    """
    Mark a signal record as having failed scraping.
    
    The record remains usable for intelligence.
    It just doesn't have full text.
    """
    signal_record.scrapeAttempted = True
    signal_record.scrapeSucceeded = False
    signal_record.scrapeFailureReason = failure_reason
    
    # Origin remains SIGNAL_ONLY
    
    logger.debug(f"Marked scrape failed for {signal_record.id}: {failure_reason}")
    
    return signal_record


# ============================================================
# VALIDATION
# ============================================================

def validate_normalized_record(record: NormalizedRecord) -> List[str]:
    """Validate a normalized record."""
    errors = []
    
    if not record.id:
        errors.append("Missing id")
    
    if not record.publisherId:
        errors.append("Missing publisherId")
    
    if not record.headline and not record.fullText:
        errors.append("Must have headline or fullText")
    
    if record.origin == RecordOrigin.SIGNAL_UPGRADED and not record.articleId:
        errors.append("Upgraded record must have articleId")
    
    if record.contentAvailability == ContentAvailability.FULL and not record.fullText:
        errors.append("FULL availability requires fullText")
    
    return errors


def is_valid_record(record: NormalizedRecord) -> bool:
    return len(validate_normalized_record(record)) == 0


# ============================================================
# BATCH PROCESSING
# ============================================================

def normalize_batch(
    items: List[Dict[str, Any]],
    publishers: Dict[str, Dict[str, Any]],
    item_type: Literal['signal', 'article'],
) -> List[NormalizedRecord]:
    """Normalize a batch of signals or articles."""
    records = []
    
    for item in items:
        publisher_id = item.get('publisherId', '')
        publisher = publishers.get(publisher_id, {})
        
        if item_type == 'signal':
            record = normalize_signal(item, publisher)
        else:
            record = normalize_article(item, publisher)
        
        if is_valid_record(record):
            records.append(record)
        else:
            errors = validate_normalized_record(record)
            logger.warning(f"Invalid record {item.get('id')}: {errors}")
    
    return records


def compute_normalization_stats(records: List[NormalizedRecord]) -> Dict[str, Any]:
    """Compute statistics for normalized records."""
    stats = {
        "total": len(records),
        "by_origin": {},
        "by_availability": {},
        "by_region": {},
        "with_full_text": 0,
        "upgraded": 0,
        "scrape_attempted": 0,
        "scrape_succeeded": 0,
    }
    
    for record in records:
        # By origin
        o = record.origin.value
        stats["by_origin"][o] = stats["by_origin"].get(o, 0) + 1
        
        # By availability
        a = record.contentAvailability.value
        stats["by_availability"][a] = stats["by_availability"].get(a, 0) + 1
        
        # By region
        stats["by_region"][record.region] = stats["by_region"].get(record.region, 0) + 1
        
        # Counts
        if record.has_full_text:
            stats["with_full_text"] += 1
        if record.origin == RecordOrigin.SIGNAL_UPGRADED:
            stats["upgraded"] += 1
        if record.scrapeAttempted:
            stats["scrape_attempted"] += 1
        if record.scrapeSucceeded:
            stats["scrape_succeeded"] += 1
    
    return stats


# ============================================================
# CLI
# ============================================================

if __name__ == "__main__":
    print("Normalization Layer Demo\n")
    
    # Mock publisher
    publisher = {
        "id": "isw",
        "name": "Institute for the Study of War",
        "reliabilityTier": 1,
        "region": "europe",
        "category": "analysis",
        "language": "en",
    }
    
    # Signal-only normalization
    signal = {
        "id": "sig123",
        "publisherId": "isw",
        "sourceType": "rss",
        "url": "https://www.understandingwar.org/article123",
        "headline": "Russian Offensive Campaign Assessment",
        "snippet": "Key takeaways from today's assessment...",
        "region": "europe",
        "detectedAt": int(time.time() * 1000),
    }
    
    signal_record = normalize_signal(signal, publisher)
    print(f"Signal-only record:")
    print(f"  ID: {signal_record.id}")
    print(f"  Origin: {signal_record.origin.value}")
    print(f"  Availability: {signal_record.contentAvailability.value}")
    print(f"  Has full text: {signal_record.has_full_text}")
    
    # Upgrade with article
    article = {
        "id": "art456",
        "publisherId": "isw",
        "url": "https://www.understandingwar.org/article123",
        "headline": "Russian Offensive Campaign Assessment, December 21",
        "fullText": "This is the full text of the assessment. " * 50,
        "publishedAt": int(time.time() * 1000),
    }
    
    upgraded_record = upgrade_signal_to_article(signal_record, article)
    print(f"\nUpgraded record:")
    print(f"  ID: {upgraded_record.id}")
    print(f"  Origin: {upgraded_record.origin.value}")
    print(f"  Availability: {upgraded_record.contentAvailability.value}")
    print(f"  Has full text: {upgraded_record.has_full_text}")
    print(f"  Word count: {upgraded_record.word_count}")
    print(f"  Signal ID preserved: {upgraded_record.signalId}")
    print(f"  Article ID: {upgraded_record.articleId}")
    
    # Failed scrape
    failed_record = normalize_signal(signal, publisher)
    mark_scrape_failed(failed_record, "blocked")
    print(f"\nFailed scrape record:")
    print(f"  Scrape attempted: {failed_record.scrapeAttempted}")
    print(f"  Scrape succeeded: {failed_record.scrapeSucceeded}")
    print(f"  Failure reason: {failed_record.scrapeFailureReason}")
    print(f"  Still usable: {is_valid_record(failed_record)}")
