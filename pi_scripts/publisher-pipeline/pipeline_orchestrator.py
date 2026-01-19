"""
PIPELINE ORCHESTRATOR
=====================

Publisher Signal → Scrape → Intelligence pipeline.

HARD GUARANTEES:
- Signals are first-class
- Pipeline completes even if ALL scrapes fail
- Scraping is optional enrichment
- Zero silent failures
- Cron overlap safe
"""

import time
import logging
import json
import os
import sys
from typing import List, Optional, Tuple

from alerts.discord import (
    pipeline_warning,
    pipeline_critical,
    send_daily_summary,
)

# Ensure project root on path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from registry.publisher_registry import PUBLISHERS, get_publisher
from signals.publisher_signal import PublisherSignal, create_rss_signal
from scrape_engine.scrape_decision import decide_scrape
from scrape_engine.pi_scraper import ScrapeRequest, execute_scrape
from normalize.normalize import normalize_signal, normalize_article, mark_scrape_failed
from metrics.metrics import get_metrics, get_audit

# ============================================================
# CONFIG
# ============================================================

LOCK_PATH = "/tmp/publisher_pipeline.lock"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# CRON LOCKING
# ============================================================

def acquire_lock():
    if os.path.exists(LOCK_PATH):
        pipeline_warning(
            "Pipeline overlap prevented",
            "Previous run still active — exiting safely"
        )
        raise SystemExit(2)

    with open(LOCK_PATH, "w") as f:
        f.write(str(os.getpid()))

def release_lock():
    try:
        os.remove(LOCK_PATH)
    except FileNotFoundError:
        pass

# ============================================================
# PIPELINE
# ============================================================

class PipelineOrchestrator:
    def __init__(self, dry_run: bool = False):
        self.dry_run = dry_run
        self.metrics = get_metrics()
        self.audit = get_audit()

    # --------------------------------------------------------
    # STAGE 1 — RSS SIGNAL INGESTION
    # --------------------------------------------------------

    def ingest_rss_signals(self, publishers):
        import feedparser
        signals = []

        for publisher in publishers:
            if not publisher.rssUrls:
                continue

            for feed_url in publisher.rssUrls:
                try:
                    feed = feedparser.parse(feed_url)
                    for entry in feed.entries[:20]:
                        signal = create_rss_signal(
                            publisher_id=publisher.id,
                            region=publisher.region,
                            article_url=entry.get("link", ""),
                            feed_url=feed_url,
                            headline=entry.get("title", ""),
                            snippet=(entry.get("summary") or "")[:280],
                        )
                        signals.append(signal)
                        self.metrics.record_signal(publisher.id, "rss", publisher.region)
                        self.audit.log_signal_received(publisher.id, signal.id, "rss")
                except Exception as e:
                    logger.warning(f"RSS failed for {publisher.id}: {e}")

        return signals

    # --------------------------------------------------------
    # STAGE 2 — SCRAPE DECISION
    # --------------------------------------------------------

    def decide_scrapes(self, signals):
        to_scrape, skipped = [], []

        for signal in signals:
            publisher = get_publisher(signal.publisherId)
            if not publisher:
                skipped.append(signal)
                continue

            decision = decide_scrape(
                signal_id=signal.id,
                publisher_id=signal.publisherId,
                url=signal.url,
                publisher_policy = {
                    "allowAttempt": publisher.scrapePolicy.allowAttempt,
                    "knownBlocked": publisher.scrapePolicy.knownBlocked,
                    "hasPaywall": publisher.scrapePolicy.hasPaywall,
                }
                ,
            )

            self.audit.log_scrape_decision(
                publisher_id=signal.publisherId,
                signal_id=signal.id,
                should_scrape=decision.shouldAttempt,
                reason=decision.reason,
            )

            (to_scrape if decision.shouldAttempt else skipped).append(signal)

        return to_scrape, skipped

    # --------------------------------------------------------
    # STAGE 3 — EXECUTE SCRAPES (OPTIONAL)
    # --------------------------------------------------------

    def execute_scrapes(self, signals):
        if self.dry_run:
            return [], signals

        success, failed = [], []

        for signal in signals:
            request = ScrapeRequest(
                requestId=f"req-{signal.id}",
                signalId=signal.id,
                publisherId=signal.publisherId,
                url=signal.url,
                region=signal.region,
            )

            response = execute_scrape(request)

            self.metrics.record_scrape_attempt(
                publisher_id=signal.publisherId,
                success=response.ok,
                failure_reason=response.failureReason.value if response.failureReason else None,
                duration_ms=response.durationMs,
                content_length=response.contentLength,
            )

            self.audit.log_scrape_result(
                publisher_id=signal.publisherId,
                signal_id=signal.id,
                success=response.ok,
                article_id=response.articleId,
                failure_reason=response.failureReason.value if response.failureReason else None,
            )

            if response.ok:
                success.append((signal, response))
            else:
                failed.append(signal)

            time.sleep(2)

        return success, failed

    # --------------------------------------------------------
    # STAGE 4 — NORMALIZATION
    # --------------------------------------------------------

    def normalize_records(self, successful, failed, skipped):
        records = []
        publishers = {p.id: p.to_dict() for p in PUBLISHERS.values()}

        for signal, response in successful:
            record = normalize_article(
                article={
                    "id": response.articleId,
                    "publisherId": signal.publisherId,
                    "url": signal.url,
                    "headline": response.headline,
                    "fullText": response.fullText,
                    "publishedAt": response.publishedAt,
                },
                publisher=publishers.get(signal.publisherId),
                original_signal=signal.to_dict(),
            )
            records.append(record)

        for signal in failed + skipped:
            record = normalize_signal(
                signal=signal.to_dict(),
                publisher=publishers.get(signal.publisherId),
            )
            if signal in failed:
                mark_scrape_failed(record, "scrape_failed")
            records.append(record)

        return records

    # --------------------------------------------------------
    # STAGE 5 — USEFULNESS (BRIDGE STUB)
    # --------------------------------------------------------

    def apply_usefulness(self, records):
        try:
            from normalize.usefulness_bridge import apply_usefulness_stub
        except ImportError:
            pipeline_warning(
                "Usefulness bridge missing",
                "Passing records without usefulness metadata"
            )
            return records

        for r in records:
            apply_usefulness_stub(r)

        return records

    # --------------------------------------------------------
    # RUN
    # --------------------------------------------------------

    def run(self, publisher_ids: Optional[List[str]] = None):
        start = time.time()

        publishers = (
            [p for p in PUBLISHERS.values() if p.id in publisher_ids]
            if publisher_ids else list(PUBLISHERS.values())
        )

        signals = self.ingest_rss_signals(publishers)
        to_scrape, skipped = self.decide_scrapes(signals)
        successful, failed = self.execute_scrapes(to_scrape)
        records = self.normalize_records(successful, failed, skipped)
        records = self.apply_usefulness(records)

        duration = int((time.time() - start) * 1000)

        summary = {
            "completedAt": int(time.time() * 1000),
            "signals": len(signals),
            "scrape_attempts": len(to_scrape),
            "scrape_success": len(successful),
            "records": len(records),
            "durationMs": duration,
        }

        # Daily summary (once per day, includes Telegram stats)
        send_daily_summary({
            "signals": len(signals),
            "records": len(records),
            "scrapes": len(successful)
        })

        if to_scrape and not successful:
            pipeline_warning(
                "Scraping degraded",
                f"0/{len(to_scrape)} scrapes succeeded"
            )

        if not signals:
            pipeline_critical(
                "Pipeline produced ZERO signals",
                "Check cron, network, or publisher registry"
            )

        return summary

# ============================================================
# CLI
# ============================================================

if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--publishers", nargs="+")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--output", help="Write summary JSON")
    args = parser.parse_args()

    acquire_lock()

    try:
        orchestrator = PipelineOrchestrator(dry_run=args.dry_run)
        summary = orchestrator.run(args.publishers)

        if args.output:
            with open(args.output, "w") as f:
                json.dump(summary, f, indent=2)

    except Exception as e:
        pipeline_critical("Pipeline crash", str(e))
        raise
    finally:
        release_lock()
