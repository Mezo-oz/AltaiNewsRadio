"""
Test suite for geocoder.py

HOW TO RUN:
    pip install pytest pytest-mock          # One-time setup
    pytest test_geocoder.py -v              # Run all tests
    pytest test_geocoder.py -v -k "syria"   # Run tests with "syria" in name
    pytest test_geocoder.py -v -m integration  # Run real API tests (slow, use sparingly)

WHAT THIS TESTS:
    - Country hint correctly constrains Nominatim queries
    - Cache keys include country to prevent cross-contamination
    - Edge cases: unknown countries, empty results, API failures
    - (Optional) Real Nominatim integration for sanity checks
"""

import pytest
from unittest.mock import patch, MagicMock
import json


# =============================================================================
# FIXTURES - Reusable test setup
# =============================================================================

@pytest.fixture
def fresh_geocoder():
    """
    Import geocoder with fresh state for each test.
    
    Why: The geocoder module has global state (_cache, _last_request_time).
    Tests shouldn't affect each other, so we reset between tests.
    """
    # This is a bit of a hack - we're reaching into the module's internals.
    # In production code, you might refactor to make this cleaner.
    import geocoder
    geocoder._cache = {}
    geocoder._last_request_time = 0
    return geocoder


@pytest.fixture
def mock_nominatim_response():
    """
    Factory fixture - call it with lat/lon to get a mock response.
    
    Why a factory? Different tests need different fake locations.
    """
    def _make_response(lat: float, lon: float):
        mock_resp = MagicMock()
        mock_resp.json.return_value = [{'lat': str(lat), 'lon': str(lon)}]
        mock_resp.raise_for_status = MagicMock()
        return mock_resp
    return _make_response


@pytest.fixture
def mock_nominatim_empty():
    """Mock response for 'place not found'."""
    mock_resp = MagicMock()
    mock_resp.json.return_value = []
    mock_resp.raise_for_status = MagicMock()
    return mock_resp


# =============================================================================
# UNIT TESTS - Fast, isolated, no network
# =============================================================================

class TestCountryHintConstraint:
    """Verify that country_hint actually constrains the Nominatim query."""

    def test_syria_hint_adds_countrycode(self, fresh_geocoder, mock_nominatim_response):
        """
        THE BUG FIX TEST: Ensure 'Syria' hint adds 'countrycodes=sy' to request.
        This is what prevents Damascus, Syria from resolving to Damascus, Virginia.
        """
        with patch.object(fresh_geocoder.requests, 'get') as mock_get:
            mock_get.return_value = mock_nominatim_response(33.5138, 36.2765)
            
            fresh_geocoder.geocode_place("Damascus", country_hint="Syria")
            
            # Inspect what was actually sent to Nominatim
            call_kwargs = mock_get.call_args
            params = call_kwargs[1]['params']  # kwargs['params']
            
            assert params['countrycodes'] == 'sy', "Syria should map to 'sy' country code"
            assert params['q'] == 'Damascus'

    def test_ukraine_hint_adds_countrycode(self, fresh_geocoder, mock_nominatim_response):
        """Same test for Ukraine - guards against typos in COUNTRY_CODES dict."""
        with patch.object(fresh_geocoder.requests, 'get') as mock_get:
            mock_get.return_value = mock_nominatim_response(49.9935, 36.2304)
            
            fresh_geocoder.geocode_place("Kharkiv", country_hint="Ukraine")
            
            params = mock_get.call_args[1]['params']
            assert params['countrycodes'] == 'ua'

    def test_no_hint_no_constraint(self, fresh_geocoder, mock_nominatim_response):
        """Without country_hint, request should NOT have countrycodes param."""
        with patch.object(fresh_geocoder.requests, 'get') as mock_get:
            mock_get.return_value = mock_nominatim_response(38.9, -77.0)
            
            fresh_geocoder.geocode_place("Damascus")  # No hint
            
            params = mock_get.call_args[1]['params']
            assert 'countrycodes' not in params, "No hint = no constraint"

    def test_unknown_country_no_constraint(self, fresh_geocoder, mock_nominatim_response):
        """Unknown country hint should gracefully degrade (no constraint, not crash)."""
        with patch.object(fresh_geocoder.requests, 'get') as mock_get:
            mock_get.return_value = mock_nominatim_response(0.0, 0.0)
            
            # "Atlantis" isn't in COUNTRY_CODES
            fresh_geocoder.geocode_place("SomePlace", country_hint="Atlantis")
            
            params = mock_get.call_args[1]['params']
            assert 'countrycodes' not in params


class TestCacheIsolation:
    """
    Verify cache keys include country to prevent cross-contamination.
    
    THE BUG: Without country in cache key, if you query "Damascus" (no hint)
    first and it returns Virginia, then "Damascus" + "Syria" hint would
    return the cached Virginia result instead of querying Nominatim again.
    """

    def test_same_place_different_countries_separate_cache(self, fresh_geocoder, mock_nominatim_response):
        """'Damascus|syria' and 'Damascus|' should be separate cache entries."""
        with patch.object(fresh_geocoder.requests, 'get') as mock_get:
            # First call: Damascus + Syria hint -> returns Syria coords
            mock_get.return_value = mock_nominatim_response(33.5, 36.3)
            result_syria = fresh_geocoder.geocode_place("Damascus", country_hint="Syria")
            
            # Second call: Damascus without hint -> should make NEW request
            mock_get.return_value = mock_nominatim_response(38.9, -77.0)  # Virginia
            result_no_hint = fresh_geocoder.geocode_place("Damascus", country_hint=None)
            
            # Should have made 2 API calls
            assert mock_get.call_count == 2, "Different cache keys = separate API calls"
            
            # And results should differ
            assert result_syria != result_no_hint

    def test_cache_hit_returns_cached_value(self, fresh_geocoder, mock_nominatim_response):
        """Same query twice should only hit API once."""
        with patch.object(fresh_geocoder.requests, 'get') as mock_get:
            mock_get.return_value = mock_nominatim_response(33.5, 36.3)
            
            fresh_geocoder.geocode_place("Aleppo", country_hint="Syria")
            fresh_geocoder.geocode_place("Aleppo", country_hint="Syria")  # Same query
            
            assert mock_get.call_count == 1, "Second call should use cache"


class TestEdgeCases:
    """Handle weird inputs gracefully."""

    def test_place_not_found_returns_none(self, fresh_geocoder, mock_nominatim_empty):
        """Nominatim returns empty list -> we return None."""
        with patch.object(fresh_geocoder.requests, 'get') as mock_get:
            mock_get.return_value = mock_nominatim_empty
            
            result = fresh_geocoder.geocode_place("Nonexistent_Place_12345")
            
            assert result is None

    def test_api_error_returns_none(self, fresh_geocoder):
        """Network error -> return None, don't crash."""
        with patch.object(fresh_geocoder.requests, 'get') as mock_get:
            mock_get.side_effect = Exception("Connection timeout")
            
            result = fresh_geocoder.geocode_place("Anywhere")
            
            assert result is None

    def test_case_insensitive_country_hint(self, fresh_geocoder, mock_nominatim_response):
        """'SYRIA', 'syria', 'Syria' should all work."""
        with patch.object(fresh_geocoder.requests, 'get') as mock_get:
            mock_get.return_value = mock_nominatim_response(33.5, 36.3)
            
            fresh_geocoder.geocode_place("Damascus", country_hint="SYRIA")
            
            params = mock_get.call_args[1]['params']
            assert params['countrycodes'] == 'sy'


# =============================================================================
# INTEGRATION TESTS - Real Nominatim API (use sparingly!)
# =============================================================================

@pytest.mark.integration
@pytest.mark.slow
class TestRealNominatim:
    """
    Actually hit Nominatim. Use sparingly because:
    - Rate limited (1 req/sec)
    - Slow (network latency)
    - Can't run offline
    - Results might change over time
    
    Run with: pytest -v -m integration
    Skip in CI with: pytest -v -m "not integration"
    """

    def test_damascus_syria_real(self, fresh_geocoder):
        """Real API: Damascus + Syria hint returns Syrian coordinates."""
        fresh_geocoder.init_geocoder()  # Load any existing cache
        
        result = fresh_geocoder.geocode_place("Damascus", country_hint="Syria")
        
        assert result is not None, "Damascus, Syria should be found"
        lat, lon = result
        
        # Damascus, Syria is roughly (33.5, 36.3)
        # Use wide bounds to handle minor geocoder variations
        assert 33.0 < lat < 34.0, f"Latitude {lat} not in Syria range"
        assert 35.5 < lon < 37.0, f"Longitude {lon} not in Syria range"

    def test_damascus_no_hint_might_differ(self, fresh_geocoder):
        """
        Without hint, Damascus might resolve to Virginia.
        This test documents the behavior we're protecting against.
        """
        fresh_geocoder.init_geocoder()
        
        result = fresh_geocoder.geocode_place("Damascus")  # No hint!
        
        # We're not asserting WHERE it resolves - just that it resolves somewhere.
        # The point is to compare with test_damascus_syria_real.
        assert result is not None
        print(f"\nDamascus (no hint) resolved to: {result}")


# =============================================================================
# TEST DATA FOR PARAMETERIZED TESTS
# =============================================================================

# If you want to test many country codes at once:
COUNTRY_CODE_TEST_CASES = [
    ("Ukraine", "ua"),
    ("Russia", "ru"),
    ("Syria", "sy"),
    ("Iraq", "iq"),
    ("Mexico", "mx"),
    ("Colombia", "co"),
    ("Lebanon", "lb"),
]

@pytest.mark.parametrize("country,expected_code", COUNTRY_CODE_TEST_CASES)
def test_country_code_mapping(fresh_geocoder, mock_nominatim_response, country, expected_code):
    """Verify all countries in COUNTRY_CODES map correctly."""
    with patch.object(fresh_geocoder.requests, 'get') as mock_get:
        mock_get.return_value = mock_nominatim_response(0.0, 0.0)
        
        fresh_geocoder.geocode_place("TestPlace", country_hint=country)
        
        params = mock_get.call_args[1]['params']
        assert params.get('countrycodes') == expected_code, f"{country} should map to {expected_code}"