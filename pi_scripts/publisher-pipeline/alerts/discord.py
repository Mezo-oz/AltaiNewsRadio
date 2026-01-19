import os
import json
import requests
import datetime
from pathlib import Path

# -------------------------------------------------------------------
# CONFIG
# -------------------------------------------------------------------
DISCORD_WEBHOOK = os.environ.get(
    "DISCORD_PIPELINE_WEBHOOK",
    "https://discord.com/api/webhooks/1452354703605235977/vc9h-SMIvOsSODdTVVIx06k4Pv70s6veTKEGD8hEEiFI2TH4drHUKH8Np4shaSs8SO69"
)

# Telegram forwarder stats file
TELEGRAM_STATS_PATH = Path("/opt/mtproto_forwarder/stats.json")

# -------------------------------------------------------------------
# STATE PERSISTENCE (Delta Reporting)
# -------------------------------------------------------------------
STATE_PATH = Path("/home/mezooz/publisher-pipeline/state/discord_last.json")
DAILY_STATE_PATH = Path("/home/mezooz/publisher-pipeline/state/daily_report.json")

def _load_last_state() -> dict:
    """Load last run state from disk. Returns empty dict if missing/corrupt."""
    if not STATE_PATH.exists():
        return {}
    try:
        return json.loads(STATE_PATH.read_text())
    except Exception:
        return {}

def _save_state(state: dict):
    """Persist state to disk. Creates directory if needed."""
    try:
        STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
        STATE_PATH.write_text(json.dumps(state))
    except Exception as e:
        # Never crash pipeline for state persistence failure
        print(f"[WARN] Failed to save discord state: {e}")

def compute_deltas(current: dict) -> dict:
    """
    Compute deltas between current values and last saved state.
    Saves current state after computation.
    Returns dict of deltas (None for non-numeric fields).
    """
    last = _load_last_state()
    
    deltas = {}
    for key, value in current.items():
        prev = last.get(key, 0)
        if isinstance(value, (int, float)) and isinstance(prev, (int, float)):
            deltas[key] = value - prev
        else:
            deltas[key] = None
    
    _save_state(current)
    return deltas

# -------------------------------------------------------------------
# CORE SENDER
# -------------------------------------------------------------------
def send_alert(title: str, message: str, level: str = "info"):
    """
    Send a Discord alert.
    level: info | success | warning | critical
    """
    color_map = {
        "info": 3447003,       # blue
        "success": 3066993,    # green
        "warning": 15105570,   # orange
        "critical": 15158332,  # red
    }
    payload = {
        "embeds": [
            {
                "title": title,
                "description": message,
                "color": color_map.get(level, 3447003),
                "timestamp": datetime.datetime.utcnow().isoformat(),
            }
        ]
    }
    try:
        requests.post(DISCORD_WEBHOOK, json=payload, timeout=10)
    except Exception as e:
        # Last-ditch: never crash pipeline because Discord failed
        print(f"[WARN] Discord alert failed: {e}")

# -------------------------------------------------------------------
# SEMANTIC HELPERS (USED BY PIPELINE) — DO NOT MODIFY
# -------------------------------------------------------------------
def pipeline_info(title: str, message: str):
    send_alert(f"ℹ️ {title}", message, level="info")

def pipeline_warning(title: str, message: str):
    send_alert(f"⚠️ {title}", message, level="warning")

def pipeline_critical(title: str, message: str):
    send_alert(f"🚨 {title}", message, level="critical")

def pipeline_success(title: str, message: str):
    send_alert(f"✅ {title}", message, level="success")

# -------------------------------------------------------------------
# DELTA-BASED REPORTING (NEW)
# -------------------------------------------------------------------
def pipeline_delta_report(
    title: str,
    current: dict,
    window_minutes: int = 15,
    level: str = "info"
):
    """
    Delta-based pipeline report showing changes since last run.
    
    Example current:
      {
        "signals": 170,
        "records": 170,
        "scrapes": 5
      }
    
    Output:
      📊 Publisher Run
      Window: last 15 min
      
      Signals: 170 (+12)
      Records: 170 (+12)
      Scrapes: 5 (+1)
    """
    deltas = compute_deltas(current)
    
    # Check if this is the first run (all deltas equal current values)
    last = _load_last_state()
    is_first_run = len(last) == 0 or all(
        deltas.get(k) == current.get(k) 
        for k in current 
        if isinstance(current.get(k), (int, float))
    )
    
    lines = [
        f"**Window:** last {window_minutes} min",
        ""
    ]
    
    if is_first_run:
        lines.insert(0, "_First recorded run_")
        lines.insert(1, "")
    
    for key in current:
        value = current[key]
        delta = deltas.get(key)
        
        if delta is not None:
            sign = "+" if delta >= 0 else ""
            lines.append(f"**{key.capitalize()}:** {value} ({sign}{delta})")
        else:
            lines.append(f"**{key.capitalize()}:** {value}")
    
    send_alert(
        f"📊 {title}",
        "\n".join(lines),
        level=level
    )

# -------------------------------------------------------------------
# DAILY SUMMARY (Unified RSS + Telegram)
# -------------------------------------------------------------------

def _load_telegram_stats() -> dict:
    """Load Telegram forwarder stats. Returns empty dict if unavailable."""
    if not TELEGRAM_STATS_PATH.exists():
        return {}
    try:
        return json.loads(TELEGRAM_STATS_PATH.read_text())
    except Exception:
        return {}

def _should_send_daily_report() -> bool:
    """Check if daily report should be sent (once per day at first run after midnight)."""
    today = datetime.date.today().isoformat()

    if not DAILY_STATE_PATH.exists():
        return True

    try:
        state = json.loads(DAILY_STATE_PATH.read_text())
        last_date = state.get("last_report_date", "")
        return last_date != today
    except Exception:
        return True

def _mark_daily_report_sent():
    """Mark that daily report was sent today."""
    try:
        DAILY_STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
        DAILY_STATE_PATH.write_text(json.dumps({
            "last_report_date": datetime.date.today().isoformat(),
            "sent_at": datetime.datetime.utcnow().isoformat()
        }))
    except Exception as e:
        print(f"[WARN] Failed to save daily report state: {e}")

def send_daily_summary(rss_stats: dict):
    """
    Send unified daily summary combining RSS pipeline and Telegram stats.
    Only sends once per day.
    """
    if not _should_send_daily_report():
        return False

    # Load Telegram stats
    tg_stats = _load_telegram_stats()

    # Build message
    lines = [
        "**RSS Pipeline (24h)**",
        f"  Signals: {rss_stats.get('signals', 0)}",
        f"  Records: {rss_stats.get('records', 0)}",
        f"  Scrapes: {rss_stats.get('scrapes', 0)}",
        "",
        "**Telegram Forwarder (24h)**",
        f"  Forwarded: {tg_stats.get('forwarded_today', 'N/A')}",
        f"  OSINT Packets: {tg_stats.get('osint_packets_today', 'N/A')}",
        f"  Errors: {tg_stats.get('errors_today', 'N/A')}",
        f"  Last Channel: {tg_stats.get('last_channel', 'N/A')}",
    ]

    # Determine color based on errors
    tg_errors = tg_stats.get('errors_today', 0)
    level = "success" if tg_errors == 0 else "warning"

    send_alert(
        "📊 Daily Pipeline Summary",
        "\n".join(lines),
        level=level
    )

    _mark_daily_report_sent()
    return True
