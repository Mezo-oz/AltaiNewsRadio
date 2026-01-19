"""
PUBLISHER REGISTRY
==================

SOURCE OF TRUTH for all monitored publishers.

This defines WHO we watch, not HOW we scrape.
Scrapers are dumb executors. Registry controls policy.

Each publisher has:
- Identity (id, name, region, category)
- Signal sources (xHandles, indexUrls, rssUrls)
- Scrape policy (allowAttempt, maxAttempts, timeoutMs)

CRITICAL: Adding a publisher here does NOT guarantee scraping.
It only means we WATCH for their signals.
"""

from dataclasses import dataclass, field, asdict
from typing import List, Optional, Dict, Any, Literal
from enum import Enum
import json


# ============================================================
# TYPES
# ============================================================

class PublisherCategory(str, Enum):
    WIRE = "wire"           # Reuters, AP, AFP
    NEWS = "news"           # BBC, Al Jazeera, NYT
    ANALYSIS = "analysis"   # ISW, CSIS, RUSI
    GOVERNMENT = "government"  # UK MoD, DoD, State Dept


class ReliabilityTier(int, Enum):
    TIER_1 = 1  # Most reliable (wire services, primary analysis)
    TIER_2 = 2  # Reliable (quality news, government)
    TIER_3 = 3  # Use with caution (regional, partisan)


@dataclass
class ScrapePolicy:
    """Policy for scraping this publisher's content."""
    allowAttempt: bool = False      # Whether to attempt scraping at all
    maxAttempts: int = 1            # ALWAYS 1. No retries.
    timeoutMs: int = 30000          # 30 second timeout
    
    # Scrape-friendliness indicators (informational)
    knownBlocked: bool = False      # Publisher actively blocks scrapers
    requiresJs: bool = False        # Requires JavaScript rendering
    hasPaywall: bool = False        # Has paywall (don't attempt)


@dataclass
class Publisher:
    """
    A publisher we monitor for intelligence signals.
    
    This is the authoritative definition of a source.
    """
    # === IDENTITY ===
    id: str                         # Unique identifier (lowercase, hyphenated)
    name: str                       # Human-readable name
    region: str                     # Primary region: global, europe, middle-east, asia, americas
    category: PublisherCategory     # wire, news, analysis, government
    reliabilityTier: ReliabilityTier
    
    # === SIGNAL SOURCES ===
    # X (Twitter) handles - PREFERRED for event detection
    xHandles: List[str] = field(default_factory=list)
    
    # Site index URLs - list/section pages, NOT homepages
    indexUrls: List[str] = field(default_factory=list)
    
    # RSS URLs - for metadata only (title + URL)
    rssUrls: List[str] = field(default_factory=list)
    
    # === SCRAPE POLICY ===
    scrapePolicy: ScrapePolicy = field(default_factory=ScrapePolicy)
    
    # === METADATA ===
    homepage: str = ""              # Publisher homepage (reference only)
    language: str = "en"            # Primary language
    notes: str = ""                 # Internal notes
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for Firebase."""
        data = asdict(self)
        data['category'] = self.category.value
        data['reliabilityTier'] = self.reliabilityTier.value
        return data
    
    @property
    def has_x_signals(self) -> bool:
        return len(self.xHandles) > 0
    
    @property
    def has_index_signals(self) -> bool:
        return len(self.indexUrls) > 0
    
    @property
    def has_rss_signals(self) -> bool:
        return len(self.rssUrls) > 0
    
    @property
    def is_scrapeable(self) -> bool:
        """Can we attempt to scrape this publisher?"""
        policy = self.scrapePolicy
        return (
            policy.allowAttempt and
            not policy.knownBlocked and
            not policy.requiresJs and
            not policy.hasPaywall
        )


# ============================================================
# PUBLISHER REGISTRY
# ============================================================

# Default scrape policies
SCRAPE_ALLOWED = ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000)
SCRAPE_BLOCKED = ScrapePolicy(allowAttempt=False, knownBlocked=True)
SCRAPE_PAYWALL = ScrapePolicy(allowAttempt=False, hasPaywall=True)
SCRAPE_JS_REQUIRED = ScrapePolicy(allowAttempt=False, requiresJs=True)


PUBLISHERS: Dict[str, Publisher] = {
    
    # ================================================================
    # GLOBAL / WIRE SERVICES
    # ================================================================
    
    "reuters": Publisher(
        id="reuters",
        name="Reuters",
        region="global",
        category=PublisherCategory.WIRE,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["Reuters", "ReutersWorld", "ReutersUK"],
        indexUrls=[
            "https://www.reuters.com/world/",
            "https://www.reuters.com/world/europe/",
            "https://www.reuters.com/world/middle-east/",
            "https://www.reuters.com/world/asia-pacific/",
        ],
        rssUrls=["https://www.reutersagency.com/feed/"],
        scrapePolicy=SCRAPE_BLOCKED,  # Reuters blocks scrapers
        homepage="https://www.reuters.com",
        notes="Wire service. X + index signals only. Do NOT scrape.",
    ),
    
    "ap": Publisher(
        id="ap",
        name="Associated Press",
        region="global",
        category=PublisherCategory.WIRE,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["AP", "AP_Politics", "APDefense"],
        indexUrls=[
            "https://apnews.com/world-news",
            "https://apnews.com/hub/russia-ukraine",
            "https://apnews.com/hub/israel-hamas-war",
        ],
        rssUrls=[],  # AP RSS is unreliable
        scrapePolicy=SCRAPE_BLOCKED,
        homepage="https://apnews.com",
        notes="Wire service. X + index only.",
    ),
    
    "afp": Publisher(
        id="afp",
        name="Agence France-Presse",
        region="global",
        category=PublisherCategory.WIRE,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["AFP", "AFPphoto"],
        indexUrls=[],
        rssUrls=[],
        scrapePolicy=SCRAPE_BLOCKED,
        homepage="https://www.afp.com",
        notes="Wire service. X signals primarily.",
    ),
    
    # ================================================================
    # EUROPE / UKRAINE FOCUS
    # ================================================================
    
    "bbc": Publisher(
        id="bbc",
        name="BBC News",
        region="europe",
        category=PublisherCategory.NEWS,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["BBCWorld", "BBCBreaking", "BBCNews"],
        indexUrls=[
            "https://www.bbc.com/news/world",
            "https://www.bbc.com/news/world/europe",
        ],
        rssUrls=["http://feeds.bbci.co.uk/news/world/rss.xml"],
        scrapePolicy=SCRAPE_BLOCKED,  # BBC blocks scrapers
        homepage="https://www.bbc.com/news",
        notes="X signals + RSS metadata. Do NOT scrape.",
    ),
    
    "uk-mod": Publisher(
        id="uk-mod",
        name="UK Ministry of Defence",
        region="europe",
        category=PublisherCategory.GOVERNMENT,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["DefenceHQ", "BWallaceMP"],
        indexUrls=[
            "https://www.gov.uk/government/organisations/ministry-of-defence",
        ],
        rssUrls=["https://www.gov.uk/government/organisations/ministry-of-defence.atom"],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000),
        homepage="https://www.gov.uk/government/organisations/ministry-of-defence",
        notes="Gov.uk is scrape-friendly. Good for intelligence updates.",
    ),
    
    "isw": Publisher(
        id="isw",
        name="Institute for the Study of War",
        region="europe",
        category=PublisherCategory.ANALYSIS,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["TheStudyofWar"],
        indexUrls=[
            "https://www.understandingwar.org/backgrounder/russian-offensive-campaign-assessment",
        ],
        rssUrls=["https://www.understandingwar.org/rss.xml"],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=45000),
        homepage="https://www.understandingwar.org",
        notes="Primary Ukraine analysis. Scrape-friendly. High priority.",
    ),
    
    "rusi": Publisher(
        id="rusi",
        name="Royal United Services Institute",
        region="europe",
        category=PublisherCategory.ANALYSIS,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["RIKISL"],
        indexUrls=["https://rusi.org/explore-our-research/publications/commentary"],
        rssUrls=["https://rusi.org/rss.xml"],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000),
        homepage="https://rusi.org",
        notes="UK defense think tank. Scrape-friendly.",
    ),
    
    # ================================================================
    # MIDDLE EAST
    # ================================================================
    
    "al-jazeera": Publisher(
        id="al-jazeera",
        name="Al Jazeera",
        region="middle-east",
        category=PublisherCategory.NEWS,
        reliabilityTier=ReliabilityTier.TIER_2,
        xHandles=["AJEnglish", "AJENews"],
        indexUrls=[
            "https://www.aljazeera.com/middle-east/",
            "https://www.aljazeera.com/news/",
        ],
        rssUrls=["https://www.aljazeera.com/xml/rss/all.xml"],
        scrapePolicy=SCRAPE_JS_REQUIRED,
        homepage="https://www.aljazeera.com",
        notes="Good Middle East coverage. Heavy JS, X signals preferred.",
    ),
    
    "times-of-israel": Publisher(
        id="times-of-israel",
        name="Times of Israel",
        region="middle-east",
        category=PublisherCategory.NEWS,
        reliabilityTier=ReliabilityTier.TIER_2,
        xHandles=["TimesofIsrael"],
        indexUrls=[
            "https://www.timesofisrael.com/",
            "https://www.timesofisrael.com/topic/israel-hamas-war/",
        ],
        rssUrls=[],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000),
        homepage="https://www.timesofisrael.com",
        notes="Israel-focused. Generally scrape-friendly.",
    ),
    
    "al-monitor": Publisher(
        id="al-monitor",
        name="Al-Monitor",
        region="middle-east",
        category=PublisherCategory.ANALYSIS,
        reliabilityTier=ReliabilityTier.TIER_2,
        xHandles=["AlMonitor"],
        indexUrls=[
            "https://www.al-monitor.com/originals",
        ],
        rssUrls=["https://www.al-monitor.com/rss"],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000),
        homepage="https://www.al-monitor.com",
        notes="Middle East analysis. Good for regional context.",
    ),
    
    # ================================================================
    # ASIA-PACIFIC
    # ================================================================
    
    "scmp": Publisher(
        id="scmp",
        name="South China Morning Post",
        region="asia",
        category=PublisherCategory.NEWS,
        reliabilityTier=ReliabilityTier.TIER_2,
        xHandles=["SCMPNews"],
        indexUrls=[
            "https://www.scmp.com/news/china",
            "https://www.scmp.com/news/asia",
        ],
        rssUrls=["https://www.scmp.com/rss/91/feed"],
        scrapePolicy=SCRAPE_PAYWALL,
        homepage="https://www.scmp.com",
        notes="China/Asia focus. Has paywall. X + RSS signals only.",
    ),
    
    # ================================================================
    # AMERICAS / US
    # ================================================================
    
    "pbs": Publisher(
        id="pbs",
        name="PBS NewsHour",
        region="americas",
        category=PublisherCategory.NEWS,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["NewsHour", "PBSForeignAffrs"],
        indexUrls=[
            "https://www.pbs.org/newshour/world",
        ],
        rssUrls=["https://www.pbs.org/newshour/feeds/rss/world"],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000),
        homepage="https://www.pbs.org/newshour",
        notes="US public broadcasting. Generally scrape-friendly.",
    ),
    
    "npr": Publisher(
        id="npr",
        name="NPR",
        region="americas",
        category=PublisherCategory.NEWS,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["NPR", "naborskichris"],
        indexUrls=[
            "https://www.npr.org/sections/world/",
        ],
        rssUrls=["https://feeds.npr.org/1004/rss.xml"],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000),
        homepage="https://www.npr.org",
        notes="US public radio. Generally scrape-friendly.",
    ),
    
    "csis": Publisher(
        id="csis",
        name="Center for Strategic and International Studies",
        region="americas",
        category=PublisherCategory.ANALYSIS,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["CSIS"],
        indexUrls=[
            "https://www.csis.org/analysis",
        ],
        rssUrls=["https://www.csis.org/analysis/feed"],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000),
        homepage="https://www.csis.org",
        notes="DC think tank. High-quality analysis. Scrape-friendly.",
    ),
    
    "dod": Publisher(
        id="dod",
        name="US Department of Defense",
        region="americas",
        category=PublisherCategory.GOVERNMENT,
        reliabilityTier=ReliabilityTier.TIER_1,
        xHandles=["DeptofDefense", "PentagonPresSec"],
        indexUrls=[
            "https://www.defense.gov/News/",
        ],
        rssUrls=["https://www.defense.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=1"],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000),
        homepage="https://www.defense.gov",
        notes="Official US DoD. Public affairs releases.",
    ),
    
    "the-intercept": Publisher(
        id="the-intercept",
        name="The Intercept",
        region="americas",
        category=PublisherCategory.NEWS,
        reliabilityTier=ReliabilityTier.TIER_2,
        xHandles=["theintercept"],
        indexUrls=[
            "https://theintercept.com/",
        ],
        rssUrls=["https://theintercept.com/feed/?rss"],
        scrapePolicy=ScrapePolicy(allowAttempt=True, maxAttempts=1, timeoutMs=30000),
        homepage="https://theintercept.com",
        notes="Investigative journalism. Scrape-friendly.",
    ),
}


# ============================================================
# REGISTRY FUNCTIONS
# ============================================================

def get_publisher(publisher_id: str) -> Optional[Publisher]:
    """Get a publisher by ID."""
    return PUBLISHERS.get(publisher_id)


def get_publishers_by_region(region: str) -> List[Publisher]:
    """Get all publishers for a region."""
    return [p for p in PUBLISHERS.values() if p.region == region]


def get_publishers_by_category(category: PublisherCategory) -> List[Publisher]:
    """Get all publishers of a category."""
    return [p for p in PUBLISHERS.values() if p.category == category]


def get_scrapeable_publishers() -> List[Publisher]:
    """Get all publishers that allow scraping."""
    return [p for p in PUBLISHERS.values() if p.is_scrapeable]


def get_x_publishers() -> List[Publisher]:
    """Get all publishers with X handles."""
    return [p for p in PUBLISHERS.values() if p.has_x_signals]


def get_all_x_handles() -> Dict[str, str]:
    """Get mapping of X handle -> publisher ID."""
    handles = {}
    for p in PUBLISHERS.values():
        for handle in p.xHandles:
            handles[handle.lower()] = p.id
    return handles


def get_registry_stats() -> Dict[str, Any]:
    """Get registry statistics."""
    return {
        "total_publishers": len(PUBLISHERS),
        "by_region": {
            region: len(get_publishers_by_region(region))
            for region in ["global", "europe", "middle-east", "asia", "americas"]
        },
        "by_category": {
            cat.value: len(get_publishers_by_category(cat))
            for cat in PublisherCategory
        },
        "scrapeable": len(get_scrapeable_publishers()),
        "with_x_handles": len(get_x_publishers()),
        "total_x_handles": len(get_all_x_handles()),
    }


def export_registry() -> Dict[str, Dict]:
    """Export registry for Firebase."""
    return {p_id: p.to_dict() for p_id, p in PUBLISHERS.items()}


# ============================================================
# CLI
# ============================================================

if __name__ == "__main__":
    import argparse
    
    parser = argparse.ArgumentParser(description="Publisher Registry")
    parser.add_argument("--list", action="store_true", help="List all publishers")
    parser.add_argument("--region", help="Filter by region")
    parser.add_argument("--scrapeable", action="store_true", help="Show only scrapeable")
    parser.add_argument("--stats", action="store_true", help="Show statistics")
    parser.add_argument("--export", help="Export to JSON file")
    parser.add_argument("--x-handles", action="store_true", help="List all X handles")
    
    args = parser.parse_args()
    
    if args.stats:
        stats = get_registry_stats()
        print("\nPublisher Registry Statistics:")
        print(f"  Total publishers: {stats['total_publishers']}")
        print(f"  Scrapeable: {stats['scrapeable']}")
        print(f"  With X handles: {stats['with_x_handles']}")
        print(f"  Total X handles: {stats['total_x_handles']}")
        print("\n  By region:")
        for region, count in stats['by_region'].items():
            print(f"    {region}: {count}")
        print("\n  By category:")
        for cat, count in stats['by_category'].items():
            print(f"    {cat}: {count}")
    
    elif args.x_handles:
        handles = get_all_x_handles()
        print(f"\nX Handles ({len(handles)}):")
        for handle, pub_id in sorted(handles.items()):
            print(f"  @{handle} → {pub_id}")
    
    elif args.list or args.region or args.scrapeable:
        publishers = list(PUBLISHERS.values())
        
        if args.region:
            publishers = [p for p in publishers if p.region == args.region]
        
        if args.scrapeable:
            publishers = [p for p in publishers if p.is_scrapeable]
        
        print(f"\nPublishers ({len(publishers)}):")
        for p in publishers:
            scrape = "✓" if p.is_scrapeable else "✗"
            x = f"@{p.xHandles[0]}" if p.xHandles else ""
            print(f"  [{scrape}] {p.id}: {p.name} ({p.region}) {x}")
    
    elif args.export:
        data = export_registry()
        with open(args.export, 'w') as f:
            json.dump(data, f, indent=2)
        print(f"Exported {len(data)} publishers to {args.export}")
    
    else:
        parser.print_help()
