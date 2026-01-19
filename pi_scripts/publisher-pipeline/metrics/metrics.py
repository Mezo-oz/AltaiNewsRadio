"""
METRICS AND AUDIT LOGGING
=========================

Logging and metrics for the publisher pipeline.

Tracks:
- Scrape success rate per publisher
- Blocked publishers
- Signal-only vs article ratios
- Usefulness weight distributions

Future use:
- Source reliability learning
- Publisher pruning
- Performance optimization
"""

import time
import logging
from dataclasses import dataclass, asdict, field
from typing import Dict, Any, List, Optional
from datetime import datetime, timezone
from collections import defaultdict
import json

# ============================================================
# LOGGING
# ============================================================

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# METRIC TYPES
# ============================================================

@dataclass
class PublisherMetrics:
    """Metrics for a single publisher."""
    publisherId: str
    
    # Signal counts
    signalsReceived: int = 0
    signalsFromX: int = 0
    signalsFromIndex: int = 0
    signalsFromRss: int = 0
    
    # Scrape counts
    scrapeAttempts: int = 0
    scrapeSuccesses: int = 0
    scrapeBlocked: int = 0
    scrapeTimeout: int = 0
    scrapeJsRequired: int = 0
    scrapeOtherFailures: int = 0
    
    # Content stats
    articlesProduced: int = 0
    totalContentLength: int = 0
    avgContentLength: int = 0
    
    # Timing
    avgScrapeDurationMs: int = 0
    totalScrapeDurationMs: int = 0
    
    # Usefulness distribution
    usefulnessHigh: int = 0
    usefulnessMedium: int = 0
    usefulnessLow: int = 0
    usefulnessZero: int = 0
    
    # Period
    periodStart: int = 0
    periodEnd: int = 0
    
    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)
    
    @property
    def scrape_success_rate(self) -> float:
        if self.scrapeAttempts == 0:
            return 0.0
        return self.scrapeSuccesses / self.scrapeAttempts
    
    @property
    def article_yield_rate(self) -> float:
        if self.signalsReceived == 0:
            return 0.0
        return self.articlesProduced / self.signalsReceived


@dataclass
class DailyMetrics:
    """Aggregate metrics for a day."""
    date: str  # YYYY-MM-DD
    
    # Totals
    totalSignals: int = 0
    totalScrapeAttempts: int = 0
    totalScrapeSuccesses: int = 0
    totalArticles: int = 0
    
    # By source type
    signalsBySourceType: Dict[str, int] = field(default_factory=dict)
    
    # By region
    signalsByRegion: Dict[str, int] = field(default_factory=dict)
    
    # By publisher
    topPublishers: Dict[str, int] = field(default_factory=dict)
    
    # Failures
    failuresByReason: Dict[str, int] = field(default_factory=dict)
    
    # Publishers with issues
    blockedPublishers: List[str] = field(default_factory=list)
    highFailurePublishers: List[str] = field(default_factory=list)
    
    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# ============================================================
# METRICS COLLECTOR
# ============================================================

class MetricsCollector:
    """
    Collects and aggregates metrics.
    
    In production, this would write to Firebase.
    """
    
    def __init__(self):
        self._publisher_metrics: Dict[str, PublisherMetrics] = {}
        self._daily_metrics: Dict[str, DailyMetrics] = {}
        self._events: List[Dict[str, Any]] = []
    
    def _get_publisher_metrics(self, publisher_id: str) -> PublisherMetrics:
        if publisher_id not in self._publisher_metrics:
            self._publisher_metrics[publisher_id] = PublisherMetrics(
                publisherId=publisher_id,
                periodStart=int(time.time() * 1000),
            )
        return self._publisher_metrics[publisher_id]
    
    def _get_daily_metrics(self, date: str) -> DailyMetrics:
        if date not in self._daily_metrics:
            self._daily_metrics[date] = DailyMetrics(date=date)
        return self._daily_metrics[date]
    
    def _today(self) -> str:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")
    
    # === SIGNAL EVENTS ===
    
    def record_signal(
        self,
        publisher_id: str,
        source_type: str,
        region: str,
    ):
        """Record a signal received."""
        pm = self._get_publisher_metrics(publisher_id)
        pm.signalsReceived += 1
        
        if source_type == 'x':
            pm.signalsFromX += 1
        elif source_type == 'index':
            pm.signalsFromIndex += 1
        elif source_type == 'rss':
            pm.signalsFromRss += 1
        
        dm = self._get_daily_metrics(self._today())
        dm.totalSignals += 1
        dm.signalsBySourceType[source_type] = dm.signalsBySourceType.get(source_type, 0) + 1
        dm.signalsByRegion[region] = dm.signalsByRegion.get(region, 0) + 1
        dm.topPublishers[publisher_id] = dm.topPublishers.get(publisher_id, 0) + 1
    
    # === SCRAPE EVENTS ===
    
    def record_scrape_attempt(
        self,
        publisher_id: str,
        success: bool,
        failure_reason: Optional[str],
        duration_ms: int,
        content_length: int = 0,
    ):
        """Record a scrape attempt."""
        pm = self._get_publisher_metrics(publisher_id)
        pm.scrapeAttempts += 1
        pm.totalScrapeDurationMs += duration_ms
        
        if success:
            pm.scrapeSuccesses += 1
            pm.articlesProduced += 1
            pm.totalContentLength += content_length
        else:
            if failure_reason == 'blocked':
                pm.scrapeBlocked += 1
            elif failure_reason == 'timeout':
                pm.scrapeTimeout += 1
            elif failure_reason == 'js_required':
                pm.scrapeJsRequired += 1
            else:
                pm.scrapeOtherFailures += 1
        
        # Update averages
        if pm.scrapeAttempts > 0:
            pm.avgScrapeDurationMs = pm.totalScrapeDurationMs // pm.scrapeAttempts
        if pm.articlesProduced > 0:
            pm.avgContentLength = pm.totalContentLength // pm.articlesProduced
        
        # Daily metrics
        dm = self._get_daily_metrics(self._today())
        dm.totalScrapeAttempts += 1
        if success:
            dm.totalScrapeSuccesses += 1
            dm.totalArticles += 1
        else:
            dm.failuresByReason[failure_reason or 'unknown'] = \
                dm.failuresByReason.get(failure_reason or 'unknown', 0) + 1
    
    # === USEFULNESS EVENTS ===
    
    def record_usefulness(
        self,
        publisher_id: str,
        effective_weight: float,
    ):
        """Record usefulness weight for a record."""
        pm = self._get_publisher_metrics(publisher_id)
        
        if effective_weight >= 0.7:
            pm.usefulnessHigh += 1
        elif effective_weight >= 0.4:
            pm.usefulnessMedium += 1
        elif effective_weight > 0:
            pm.usefulnessLow += 1
        else:
            pm.usefulnessZero += 1
    
    # === AGGREGATION ===
    
    def finalize_period(self):
        """Finalize metrics for the current period."""
        now = int(time.time() * 1000)
        
        for pm in self._publisher_metrics.values():
            pm.periodEnd = now
        
        # Identify problem publishers
        dm = self._get_daily_metrics(self._today())
        
        for pub_id, pm in self._publisher_metrics.items():
            if pm.scrapeBlocked > 3:
                if pub_id not in dm.blockedPublishers:
                    dm.blockedPublishers.append(pub_id)
            
            if pm.scrape_success_rate < 0.3 and pm.scrapeAttempts >= 5:
                if pub_id not in dm.highFailurePublishers:
                    dm.highFailurePublishers.append(pub_id)
    
    def get_publisher_report(self, publisher_id: str) -> Dict[str, Any]:
        """Get report for a publisher."""
        pm = self._get_publisher_metrics(publisher_id)
        return {
            **pm.to_dict(),
            'scrapeSuccessRate': pm.scrape_success_rate,
            'articleYieldRate': pm.article_yield_rate,
        }
    
    def get_daily_report(self, date: Optional[str] = None) -> Dict[str, Any]:
        """Get daily report."""
        date = date or self._today()
        dm = self._get_daily_metrics(date)
        
        success_rate = 0
        if dm.totalScrapeAttempts > 0:
            success_rate = dm.totalScrapeSuccesses / dm.totalScrapeAttempts
        
        return {
            **dm.to_dict(),
            'scrapeSuccessRate': success_rate,
        }
    
    def get_summary(self) -> Dict[str, Any]:
        """Get overall summary."""
        total_signals = sum(pm.signalsReceived for pm in self._publisher_metrics.values())
        total_attempts = sum(pm.scrapeAttempts for pm in self._publisher_metrics.values())
        total_successes = sum(pm.scrapeSuccesses for pm in self._publisher_metrics.values())
        total_articles = sum(pm.articlesProduced for pm in self._publisher_metrics.values())
        
        return {
            'totalPublishers': len(self._publisher_metrics),
            'totalSignals': total_signals,
            'totalScrapeAttempts': total_attempts,
            'totalScrapeSuccesses': total_successes,
            'totalArticles': total_articles,
            'overallScrapeSuccessRate': total_successes / total_attempts if total_attempts > 0 else 0,
            'articleYieldRate': total_articles / total_signals if total_signals > 0 else 0,
        }
    
    def export_all(self) -> Dict[str, Any]:
        """Export all metrics."""
        return {
            'exportedAt': int(time.time() * 1000),
            'summary': self.get_summary(),
            'publishers': {
                pub_id: self.get_publisher_report(pub_id)
                for pub_id in self._publisher_metrics
            },
            'daily': {
                date: dm.to_dict()
                for date, dm in self._daily_metrics.items()
            },
        }


# ============================================================
# AUDIT EVENTS
# ============================================================

@dataclass
class AuditEvent:
    """Audit event for tracking decisions."""
    eventType: str           # signal_received, scrape_decision, scrape_result, etc.
    timestamp: int
    publisherId: str
    signalId: Optional[str] = None
    articleId: Optional[str] = None
    decision: Optional[str] = None
    reason: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None
    
    def to_dict(self) -> Dict[str, Any]:
        return {k: v for k, v in asdict(self).items() if v is not None}


class AuditLogger:
    """
    Structured audit logging.
    
    Creates audit trail for all pipeline decisions.
    """
    
    def __init__(self, output_path: Optional[str] = None):
        self.events: List[AuditEvent] = []
        self.output_path = output_path
    
    def log_event(
        self,
        event_type: str,
        publisher_id: str,
        signal_id: Optional[str] = None,
        article_id: Optional[str] = None,
        decision: Optional[str] = None,
        reason: Optional[str] = None,
        metadata: Optional[Dict[str, Any]] = None,
    ):
        """Log an audit event."""
        event = AuditEvent(
            eventType=event_type,
            timestamp=int(time.time() * 1000),
            publisherId=publisher_id,
            signalId=signal_id,
            articleId=article_id,
            decision=decision,
            reason=reason,
            metadata=metadata,
        )
        
        self.events.append(event)
        logger.debug(f"Audit: {event_type} - {publisher_id} - {decision or ''}")
    
    def log_signal_received(self, publisher_id: str, signal_id: str, source_type: str):
        self.log_event(
            "signal_received",
            publisher_id=publisher_id,
            signal_id=signal_id,
            metadata={"sourceType": source_type},
        )
    
    def log_scrape_decision(
        self,
        publisher_id: str,
        signal_id: str,
        should_scrape: bool,
        reason: str,
    ):
        self.log_event(
            "scrape_decision",
            publisher_id=publisher_id,
            signal_id=signal_id,
            decision="attempt" if should_scrape else "skip",
            reason=reason,
        )
    
    def log_scrape_result(
        self,
        publisher_id: str,
        signal_id: str,
        success: bool,
        article_id: Optional[str] = None,
        failure_reason: Optional[str] = None,
    ):
        self.log_event(
            "scrape_result",
            publisher_id=publisher_id,
            signal_id=signal_id,
            article_id=article_id,
            decision="success" if success else "failed",
            reason=failure_reason,
        )
    
    def log_signal_upgraded(self, publisher_id: str, signal_id: str, article_id: str):
        self.log_event(
            "signal_upgraded",
            publisher_id=publisher_id,
            signal_id=signal_id,
            article_id=article_id,
        )
    
    def export(self) -> List[Dict[str, Any]]:
        return [e.to_dict() for e in self.events]
    
    def save(self, path: Optional[str] = None):
        path = path or self.output_path
        if path:
            with open(path, 'w') as f:
                json.dump(self.export(), f, indent=2)


# ============================================================
# GLOBAL INSTANCES
# ============================================================

_metrics = MetricsCollector()
_audit = AuditLogger()


def get_metrics() -> MetricsCollector:
    return _metrics


def get_audit() -> AuditLogger:
    return _audit


# ============================================================
# CLI
# ============================================================

if __name__ == "__main__":
    print("Metrics Demo\n")
    
    # Simulate some events
    metrics = get_metrics()
    audit = get_audit()
    
    # Signals
    for i in range(10):
        metrics.record_signal("isw", "rss", "europe")
        audit.log_signal_received("isw", f"sig-{i}", "rss")
    
    for i in range(5):
        metrics.record_signal("reuters", "x", "global")
        audit.log_signal_received("reuters", f"sig-r-{i}", "x")
    
    # Scrapes
    metrics.record_scrape_attempt("isw", True, None, 1500, 5000)
    metrics.record_scrape_attempt("isw", True, None, 2000, 4500)
    metrics.record_scrape_attempt("isw", False, "timeout", 30000)
    
    metrics.record_scrape_attempt("reuters", False, "blocked", 500)
    metrics.record_scrape_attempt("reuters", False, "blocked", 600)
    
    # Usefulness
    metrics.record_usefulness("isw", 0.85)
    metrics.record_usefulness("isw", 0.65)
    metrics.record_usefulness("reuters", 0.45)
    
    # Finalize
    metrics.finalize_period()
    
    # Reports
    print("ISW Report:")
    isw_report = metrics.get_publisher_report("isw")
    print(f"  Signals: {isw_report['signalsReceived']}")
    print(f"  Scrape success rate: {isw_report['scrapeSuccessRate']:.1%}")
    print(f"  Article yield: {isw_report['articleYieldRate']:.1%}")
    
    print("\nReuters Report:")
    reuters_report = metrics.get_publisher_report("reuters")
    print(f"  Signals: {reuters_report['signalsReceived']}")
    print(f"  Scrape success rate: {reuters_report['scrapeSuccessRate']:.1%}")
    
    print("\nDaily Report:")
    daily = metrics.get_daily_report()
    print(f"  Total signals: {daily['totalSignals']}")
    print(f"  Blocked publishers: {daily['blockedPublishers']}")
    
    print("\nSummary:")
    summary = metrics.get_summary()
    print(f"  Publishers: {summary['totalPublishers']}")
    print(f"  Total signals: {summary['totalSignals']}")
    print(f"  Overall scrape success: {summary['overallScrapeSuccessRate']:.1%}")
