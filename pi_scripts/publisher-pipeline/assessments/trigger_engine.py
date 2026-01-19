"""
ASSESSMENT TRIGGER ENGINE
=========================

Decides whether a new assessment should run for a given market.

This is a GATING layer only:
- Does NOT run assessments
- Does NOT mutate state
- Does NOT use ML
- IS explainable
- IS configurable

Called by the assessment scheduler before each potential assessment.

Trigger conditions:
1. INFORMATION VOLUME - new normalized records >= threshold
2. MARKET MOVEMENT - Polymarket price moved >= threshold
3. DIVERGENCE - model vs market probability gap >= threshold
4. TIME DECAY - too long since last assessment (fallback only)
"""

import time
import logging
from dataclasses import dataclass, field, asdict
from typing import List, Dict, Any, Optional, Callable, Protocol
from enum import Enum

# ============================================================
# LOGGING
# ============================================================

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ============================================================
# TRIGGER TYPES
# ============================================================

class TriggerType(str, Enum):
    """Types of assessment triggers."""
    INFORMATION_VOLUME = "information_volume"
    MARKET_MOVEMENT = "market_movement"
    DIVERGENCE = "divergence"
    TIME_DECAY = "time_decay"


# ============================================================
# CONFIGURATION
# ============================================================

@dataclass
class TriggerThresholds:
    """
    Configurable thresholds for assessment triggers.
    
    Can be set globally or overridden per market.
    """
    
    # INFORMATION VOLUME: new records needed to trigger
    min_new_records: int = 8
    
    # MARKET MOVEMENT: absolute price change in percentage points
    # e.g., 7 means 0.50 → 0.57 OR 0.50 → 0.43
    market_delta_pp: float = 7.0
    
    # DIVERGENCE: gap between model and market in percentage points
    divergence_pp: float = 10.0
    
    # TIME DECAY: max days without assessment (fallback)
    max_days_stale: int = 7
    
    # COOLDOWN: minimum time between assessments (prevents rapid fire)
    min_hours_between: float = 1.0
    
    # MARKET MOVEMENT LOOKBACK CAP: max days to look back for price comparison
    # Prevents very old assessments from creating artificial deltas
    max_lookback_days: int = 7
    
    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# Default global thresholds
DEFAULT_THRESHOLDS = TriggerThresholds()

# Per-market overrides (market_id → thresholds)
MARKET_THRESHOLDS: Dict[str, TriggerThresholds] = {
    # Example: high-stakes markets get tighter triggers
    # "us-presidential-election-2024": TriggerThresholds(
    #     min_new_records=5,
    #     market_delta_pp=5.0,
    #     divergence_pp=8.0,
    # ),
}


def get_thresholds(market_id: str) -> TriggerThresholds:
    """Get thresholds for a market (with fallback to defaults)."""
    return MARKET_THRESHOLDS.get(market_id, DEFAULT_THRESHOLDS)


# ============================================================
# DATA ACCESS PROTOCOLS
# ============================================================

class MarketDataProvider(Protocol):
    """
    Protocol for market data access.
    
    Implementations must provide these methods.
    The trigger engine doesn't care where data comes from.
    """
    
    def get_last_assessment_timestamp(self, market_id: str) -> Optional[int]:
        """Get timestamp (ms) of last assessment, or None if never assessed."""
        ...
    
    def count_new_records(self, market_id: str, since_timestamp: int) -> int:
        """Count normalized records ingested since timestamp."""
        ...
    
    def get_current_market_price(self, market_id: str) -> Optional[float]:
        """Get current Polymarket price (0-1)."""
        ...
    
    def get_market_price_at(self, market_id: str, timestamp: int) -> Optional[float]:
        """Get Polymarket price at a specific timestamp."""
        ...
    
    def get_last_model_probability(self, market_id: str) -> Optional[float]:
        """Get last model-generated probability (0-1)."""
        ...
    
    def is_market_open(self, market_id: str) -> bool:
        """Check if market is still open for trading."""
        ...


# ============================================================
# TRIGGER RESULT
# ============================================================

@dataclass
class TriggerResult:
    """Result of a single trigger evaluation."""
    trigger_type: TriggerType
    fired: bool
    reason: str
    value: Optional[float] = None       # The actual value
    threshold: Optional[float] = None   # The threshold it was compared to
    weight: float = 1.0                 # For future prioritization (no behavior change yet)


@dataclass
class AssessmentDecision:
    """
    Complete decision about whether to run an assessment.
    
    This is the return value of shouldAssess().
    """
    should_run: bool
    reasons: List[str]
    triggers_fired: List[TriggerType]
    debug: Dict[str, Any] = field(default_factory=dict)
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "shouldRun": self.should_run,
            "reasons": self.reasons,
            "triggersFired": [t.value for t in self.triggers_fired],
            "debug": self.debug,
        }


# ============================================================
# INDIVIDUAL TRIGGER EVALUATORS
# ============================================================

def evaluate_information_volume(
    new_record_count: int,
    threshold: int,
) -> TriggerResult:
    """
    TRIGGER 1: Information Volume
    
    Fire if we have enough new normalized records since last assessment.
    This indicates new information has arrived worth analyzing.
    """
    fired = new_record_count >= threshold
    
    return TriggerResult(
        trigger_type=TriggerType.INFORMATION_VOLUME,
        fired=fired,
        reason=f"new_records={new_record_count} >= {threshold}" if fired 
               else f"new_records={new_record_count} < {threshold}",
        value=float(new_record_count),
        threshold=float(threshold),
    )


def evaluate_market_movement(
    current_price: Optional[float],
    previous_price: Optional[float],
    threshold_pp: float,
) -> TriggerResult:
    """
    TRIGGER 2: Market Movement
    
    Fire if Polymarket price has moved significantly since last assessment.
    Uses absolute percentage points (pp), NOT percent change.
    
    Example: 0.50 → 0.57 = 7pp (fires at 7pp threshold)
    """
    if current_price is None or previous_price is None:
        return TriggerResult(
            trigger_type=TriggerType.MARKET_MOVEMENT,
            fired=False,
            reason="price_data_unavailable",
            value=None,
            threshold=threshold_pp,
        )
    
    # Calculate absolute delta in percentage points
    delta_pp = abs(current_price - previous_price) * 100
    fired = delta_pp >= threshold_pp
    
    return TriggerResult(
        trigger_type=TriggerType.MARKET_MOVEMENT,
        fired=fired,
        reason=f"market_delta={delta_pp:.1f}pp >= {threshold_pp}pp" if fired
               else f"market_delta={delta_pp:.1f}pp < {threshold_pp}pp",
        value=delta_pp,
        threshold=threshold_pp,
    )


def evaluate_divergence(
    model_probability: Optional[float],
    market_probability: Optional[float],
    threshold_pp: float,
) -> TriggerResult:
    """
    TRIGGER 3: Model-Market Divergence
    
    Fire if our model's probability diverges significantly from market.
    This suggests either:
    - We have information the market doesn't
    - We need to update our model
    
    Either way, worth reassessing.
    """
    if model_probability is None or market_probability is None:
        return TriggerResult(
            trigger_type=TriggerType.DIVERGENCE,
            fired=False,
            reason="probability_data_unavailable",
            value=None,
            threshold=threshold_pp,
        )
    
    # Calculate absolute divergence in percentage points
    divergence_pp = abs(model_probability - market_probability) * 100
    fired = divergence_pp >= threshold_pp
    
    return TriggerResult(
        trigger_type=TriggerType.DIVERGENCE,
        fired=fired,
        reason=f"divergence={divergence_pp:.1f}pp >= {threshold_pp}pp" if fired
               else f"divergence={divergence_pp:.1f}pp < {threshold_pp}pp",
        value=divergence_pp,
        threshold=threshold_pp,
    )


def evaluate_time_decay(
    last_assessment_timestamp: Optional[int],
    current_timestamp: int,
    max_days: int,
    market_open: bool,
) -> TriggerResult:
    """
    TRIGGER 4: Time Decay (Fallback)
    
    Fire if too long since last assessment, BUT only if market is still open.
    This is a safety net - ensures we don't go stale on open markets.
    
    Should NOT fire for closed markets (no point reassessing).
    """
    if not market_open:
        return TriggerResult(
            trigger_type=TriggerType.TIME_DECAY,
            fired=False,
            reason="market_closed",
            value=None,
            threshold=float(max_days),
        )
    
    if last_assessment_timestamp is None:
        # Never assessed - definitely should run
        return TriggerResult(
            trigger_type=TriggerType.TIME_DECAY,
            fired=True,
            reason="never_assessed",
            value=None,
            threshold=float(max_days),
        )
    
    # Calculate days since last assessment
    ms_since = current_timestamp - last_assessment_timestamp
    days_since = ms_since / (1000 * 60 * 60 * 24)
    fired = days_since >= max_days
    
    return TriggerResult(
        trigger_type=TriggerType.TIME_DECAY,
        fired=fired,
        reason=f"days_stale={days_since:.1f} >= {max_days}" if fired
               else f"days_stale={days_since:.1f} < {max_days}",
        value=days_since,
        threshold=float(max_days),
    )


# ============================================================
# COOLDOWN CHECK
# ============================================================

def check_cooldown(
    last_assessment_timestamp: Optional[int],
    current_timestamp: int,
    min_hours: float,
) -> bool:
    """
    Check if enough time has passed since last assessment.
    
    Returns True if we're past cooldown (assessment allowed).
    Returns False if too recent (assessment blocked).
    
    This prevents rapid-fire assessments even if triggers fire.
    """
    if last_assessment_timestamp is None:
        return True  # Never assessed, no cooldown
    
    ms_since = current_timestamp - last_assessment_timestamp
    hours_since = ms_since / (1000 * 60 * 60)
    
    return hours_since >= min_hours


# ============================================================
# MAIN FUNCTION
# ============================================================

def should_assess(
    market_id: str,
    data_provider: MarketDataProvider,
    thresholds: Optional[TriggerThresholds] = None,
    current_timestamp: Optional[int] = None,
) -> AssessmentDecision:
    """
    Decide whether a new assessment should run for a market.
    
    This is the main entry point for the trigger engine.
    
    Args:
        market_id: Market identifier
        data_provider: Implementation of MarketDataProvider protocol
        thresholds: Optional custom thresholds (defaults to market or global)
        current_timestamp: Optional timestamp for testing (defaults to now)
    
    Returns:
        AssessmentDecision with shouldRun, reasons, and debug info
    
    Logic:
        1. Check cooldown (blocks all if too recent)
        2. Evaluate all triggers
        3. Fire if ANY trigger fires
        4. Return full explanation
    """
    # Get configuration
    if thresholds is None:
        thresholds = get_thresholds(market_id)
    
    if current_timestamp is None:
        current_timestamp = int(time.time() * 1000)
    
    # Gather data
    last_assessment_ts = data_provider.get_last_assessment_timestamp(market_id)
    market_open = data_provider.is_market_open(market_id)
    
    # Initialize debug info
    debug = {
        "marketId": market_id,
        "timestamp": current_timestamp,
        "lastAssessment": last_assessment_ts,
        "marketOpen": market_open,
        "thresholds": thresholds.to_dict(),
        "triggers": {},
    }
    
    # ========================================
    # COOLDOWN CHECK (blocks everything)
    # ========================================
    
    past_cooldown = check_cooldown(
        last_assessment_ts,
        current_timestamp,
        thresholds.min_hours_between,
    )
    
    if not past_cooldown:
        hours_since = 0
        if last_assessment_ts:
            hours_since = (current_timestamp - last_assessment_ts) / (1000 * 60 * 60)
        
        debug["cooldownBlocked"] = True
        debug["hoursSinceLastAssessment"] = round(hours_since, 2)
        
        return AssessmentDecision(
            should_run=False,
            reasons=[f"cooldown: {hours_since:.1f}h < {thresholds.min_hours_between}h"],
            triggers_fired=[],
            debug=debug,
        )
    
    # ========================================
    # GATHER DATA FOR TRIGGERS
    # ========================================
    
    # Count new records since last assessment
    since_ts = last_assessment_ts or 0
    new_record_count = data_provider.count_new_records(market_id, since_ts)
    
    # Get prices
    # For market movement: cap lookback to prevent artificial deltas from old assessments
    max_lookback_ms = thresholds.max_lookback_days * 24 * 60 * 60 * 1000
    price_lookback_ts = max(since_ts, current_timestamp - max_lookback_ms)
    
    current_price = data_provider.get_current_market_price(market_id)
    previous_price = data_provider.get_market_price_at(market_id, price_lookback_ts) if last_assessment_ts else None
    
    # Get model probability
    model_prob = data_provider.get_last_model_probability(market_id)
    
    debug["data"] = {
        "newRecordCount": new_record_count,
        "currentPrice": current_price,
        "previousPrice": previous_price,
        "modelProbability": model_prob,
        "priceLookbackTs": price_lookback_ts,  # For transparency
    }
    
    # ========================================
    # EVALUATE ALL TRIGGERS
    # ========================================
    
    trigger_results: List[TriggerResult] = []
    
    # 1. Information Volume
    info_trigger = evaluate_information_volume(
        new_record_count,
        thresholds.min_new_records,
    )
    trigger_results.append(info_trigger)
    debug["triggers"]["information_volume"] = {
        "fired": info_trigger.fired,
        "value": info_trigger.value,
        "threshold": info_trigger.threshold,
        "weight": info_trigger.weight,
    }
    
    # 2. Market Movement
    market_trigger = evaluate_market_movement(
        current_price,
        previous_price,
        thresholds.market_delta_pp,
    )
    trigger_results.append(market_trigger)
    debug["triggers"]["market_movement"] = {
        "fired": market_trigger.fired,
        "value": market_trigger.value,
        "threshold": market_trigger.threshold,
        "weight": market_trigger.weight,
    }
    
    # 3. Divergence
    divergence_trigger = evaluate_divergence(
        model_prob,
        current_price,
        thresholds.divergence_pp,
    )
    trigger_results.append(divergence_trigger)
    debug["triggers"]["divergence"] = {
        "fired": divergence_trigger.fired,
        "value": divergence_trigger.value,
        "threshold": divergence_trigger.threshold,
        "weight": divergence_trigger.weight,
    }
    
    # 4. Time Decay (fallback)
    time_trigger = evaluate_time_decay(
        last_assessment_ts,
        current_timestamp,
        thresholds.max_days_stale,
        market_open,
    )
    trigger_results.append(time_trigger)
    debug["triggers"]["time_decay"] = {
        "fired": time_trigger.fired,
        "value": time_trigger.value,
        "threshold": time_trigger.threshold,
        "weight": time_trigger.weight,
    }
    
    # ========================================
    # AGGREGATE RESULTS
    # ========================================
    
    fired_triggers = [t for t in trigger_results if t.fired]
    
    should_run = len(fired_triggers) > 0
    reasons = [t.reason for t in fired_triggers]
    trigger_types = [t.trigger_type for t in fired_triggers]
    
    # Log decision
    if should_run:
        logger.info(f"Assessment triggered for {market_id}: {reasons}")
    else:
        logger.debug(f"Assessment not triggered for {market_id}")
    
    return AssessmentDecision(
        should_run=should_run,
        reasons=reasons,
        triggers_fired=trigger_types,
        debug=debug,
    )


# ============================================================
# STUB DATA PROVIDER (for testing)
# ============================================================

class StubMarketDataProvider:
    """
    Stub implementation for testing.
    
    In production, this would read from Firebase/database.
    """
    
    def __init__(
        self,
        last_assessment_ts: Optional[int] = None,
        new_record_count: int = 0,
        current_price: Optional[float] = None,
        previous_price: Optional[float] = None,
        model_probability: Optional[float] = None,
        market_open: bool = True,
    ):
        self._last_assessment_ts = last_assessment_ts
        self._new_record_count = new_record_count
        self._current_price = current_price
        self._previous_price = previous_price
        self._model_probability = model_probability
        self._market_open = market_open
    
    def get_last_assessment_timestamp(self, market_id: str) -> Optional[int]:
        return self._last_assessment_ts
    
    def count_new_records(self, market_id: str, since_timestamp: int) -> int:
        return self._new_record_count
    
    def get_current_market_price(self, market_id: str) -> Optional[float]:
        return self._current_price
    
    def get_market_price_at(self, market_id: str, timestamp: int) -> Optional[float]:
        return self._previous_price
    
    def get_last_model_probability(self, market_id: str) -> Optional[float]:
        return self._model_probability
    
    def is_market_open(self, market_id: str) -> bool:
        return self._market_open


# ============================================================
# TESTS
# ============================================================

def run_tests():
    """Verify trigger logic with test cases."""
    
    now = int(time.time() * 1000)
    one_hour_ago = now - (1 * 60 * 60 * 1000)
    one_day_ago = now - (24 * 60 * 60 * 1000)
    eight_days_ago = now - (8 * 24 * 60 * 60 * 1000)
    
    print("=" * 60)
    print("ASSESSMENT TRIGGER ENGINE TESTS")
    print("=" * 60)
    
    # Test 1: Information volume trigger
    print("\n1. INFORMATION VOLUME TRIGGER")
    provider = StubMarketDataProvider(
        last_assessment_ts=one_day_ago,
        new_record_count=10,  # >= 8
        current_price=0.50,
        previous_price=0.50,
        model_probability=0.50,
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    assert result.should_run == True
    assert TriggerType.INFORMATION_VOLUME in result.triggers_fired
    print(f"   ✓ Fired: {result.reasons}")
    
    # Test 2: Market movement trigger
    print("\n2. MARKET MOVEMENT TRIGGER")
    provider = StubMarketDataProvider(
        last_assessment_ts=one_day_ago,
        new_record_count=2,
        current_price=0.58,   # 8pp change
        previous_price=0.50,
        model_probability=0.55,
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    assert result.should_run == True
    assert TriggerType.MARKET_MOVEMENT in result.triggers_fired
    print(f"   ✓ Fired: {result.reasons}")
    
    # Test 3: Divergence trigger
    print("\n3. DIVERGENCE TRIGGER")
    provider = StubMarketDataProvider(
        last_assessment_ts=one_day_ago,
        new_record_count=2,
        current_price=0.50,
        previous_price=0.50,
        model_probability=0.62,  # 12pp divergence
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    assert result.should_run == True
    assert TriggerType.DIVERGENCE in result.triggers_fired
    print(f"   ✓ Fired: {result.reasons}")
    
    # Test 4: Time decay trigger
    print("\n4. TIME DECAY TRIGGER")
    provider = StubMarketDataProvider(
        last_assessment_ts=eight_days_ago,  # 8 days ago
        new_record_count=2,
        current_price=0.50,
        previous_price=0.50,
        model_probability=0.50,
        market_open=True,
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    assert result.should_run == True
    assert TriggerType.TIME_DECAY in result.triggers_fired
    print(f"   ✓ Fired: {result.reasons}")
    
    # Test 5: Time decay should NOT fire for closed market
    print("\n5. TIME DECAY - CLOSED MARKET")
    provider = StubMarketDataProvider(
        last_assessment_ts=eight_days_ago,
        new_record_count=2,
        current_price=0.50,
        previous_price=0.50,
        model_probability=0.50,
        market_open=False,  # Closed
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    assert result.should_run == False
    assert TriggerType.TIME_DECAY not in result.triggers_fired
    print(f"   ✓ Not fired (market closed)")
    
    # Test 6: Cooldown blocks all
    print("\n6. COOLDOWN BLOCKS")
    provider = StubMarketDataProvider(
        last_assessment_ts=now - (30 * 60 * 1000),  # 30 minutes ago
        new_record_count=100,  # Would normally trigger
        current_price=0.80,    # Would normally trigger
        previous_price=0.50,
        model_probability=0.20,  # Would normally trigger
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    assert result.should_run == False
    assert "cooldown" in result.reasons[0]
    print(f"   ✓ Blocked: {result.reasons}")
    
    # Test 7: No triggers fire
    print("\n7. NO TRIGGERS FIRE")
    provider = StubMarketDataProvider(
        last_assessment_ts=one_day_ago,
        new_record_count=3,     # < 8
        current_price=0.52,     # 2pp change < 7pp
        previous_price=0.50,
        model_probability=0.55, # 3pp divergence < 10pp
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    assert result.should_run == False
    assert len(result.triggers_fired) == 0
    print(f"   ✓ Not fired (no conditions met)")
    
    # Test 8: Multiple triggers
    print("\n8. MULTIPLE TRIGGERS")
    provider = StubMarketDataProvider(
        last_assessment_ts=one_day_ago,
        new_record_count=15,    # >= 8
        current_price=0.60,     # 10pp change >= 7pp
        previous_price=0.50,
        model_probability=0.75, # 15pp divergence >= 10pp
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    assert result.should_run == True
    assert len(result.triggers_fired) >= 3
    print(f"   ✓ Fired: {result.reasons}")
    
    # Test 9: Never assessed
    print("\n9. NEVER ASSESSED")
    provider = StubMarketDataProvider(
        last_assessment_ts=None,  # Never assessed
        new_record_count=0,
        current_price=0.50,
        previous_price=None,
        model_probability=None,
        market_open=True,
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    assert result.should_run == True
    assert TriggerType.TIME_DECAY in result.triggers_fired
    print(f"   ✓ Fired: {result.reasons}")
    
    # Test 10: Lookback cap for market movement
    print("\n10. MARKET MOVEMENT LOOKBACK CAP")
    # Assessment was 30 days ago, but lookback capped to 7 days
    # Price 30 days ago: 0.20, Price 7 days ago: 0.48, Price now: 0.50
    # Without cap: 30pp delta (would fire)
    # With cap: 2pp delta (should NOT fire)
    thirty_days_ago = now - (30 * 24 * 60 * 60 * 1000)
    provider = StubMarketDataProvider(
        last_assessment_ts=thirty_days_ago,
        new_record_count=2,      # < 8, won't trigger
        current_price=0.50,
        previous_price=0.48,     # This is what we get at capped lookback (7 days ago)
        model_probability=0.50,  # No divergence
        market_open=True,
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    # Market movement should NOT fire because we're comparing to 7-day price, not 30-day
    # Only time decay should fire (30 days > 7 day threshold)
    assert TriggerType.MARKET_MOVEMENT not in result.triggers_fired
    assert TriggerType.TIME_DECAY in result.triggers_fired
    # Verify the lookback was capped in debug
    assert result.debug["data"]["priceLookbackTs"] > thirty_days_ago
    print(f"   ✓ Lookback capped, market_delta not inflated")
    print(f"     priceLookbackTs capped from {thirty_days_ago} to {result.debug['data']['priceLookbackTs']}")
    
    # Test 11: Weight field present
    print("\n11. WEIGHT FIELD PRESENT")
    provider = StubMarketDataProvider(
        last_assessment_ts=one_day_ago,
        new_record_count=10,
        current_price=0.50,
        previous_price=0.50,
        model_probability=0.50,
    )
    result = should_assess("test-market", provider, current_timestamp=now)
    # Check weight is in debug output
    assert "weight" in result.debug["triggers"]["information_volume"]
    assert result.debug["triggers"]["information_volume"]["weight"] == 1.0
    print(f"   ✓ Weight field present in all triggers (default=1.0)")
    
    print("\n" + "=" * 60)
    print("ALL TESTS PASSED")
    print("=" * 60)


# ============================================================
# CLI
# ============================================================

if __name__ == "__main__":
    import argparse
    import json
    
    parser = argparse.ArgumentParser(description="Assessment Trigger Engine")
    parser.add_argument("--test", action="store_true", help="Run tests")
    parser.add_argument("--demo", action="store_true", help="Run demo scenario")
    
    args = parser.parse_args()
    
    if args.test:
        run_tests()
    elif args.demo:
        # Demo with realistic scenario
        now = int(time.time() * 1000)
        
        print("DEMO: Market with significant new information\n")
        
        provider = StubMarketDataProvider(
            last_assessment_ts=now - (2 * 24 * 60 * 60 * 1000),  # 2 days ago
            new_record_count=12,
            current_price=0.65,
            previous_price=0.58,
            model_probability=0.72,
            market_open=True,
        )
        
        result = should_assess("ukraine-ceasefire-2025", provider, current_timestamp=now)
        
        print(json.dumps(result.to_dict(), indent=2))
    else:
        parser.print_help()

