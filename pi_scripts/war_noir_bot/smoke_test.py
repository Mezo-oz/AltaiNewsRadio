#!/usr/bin/env python3
"""
Smoke tests for War Noir Bot
"""

import sys
import json

# Test results
results = []

def test(name, passed, details=""):
    status = "✅ PASS" if passed else "❌ FAIL"
    results.append((name, passed, details))
    print(f"{status}: {name}")
    if details and not passed:
        print(f"       {details}")

# ===========================================================================
# 1. TEST: Location extraction - coordinates
# ===========================================================================
from location_extractor import extract_coordinates, extract_location_names, extract_country

coords = extract_coordinates("Strike at 48.4647, 35.0462 in Dnipro")
test("Coords extraction (decimal)", coords == (48.4647, 35.0462), f"Got: {coords}")

coords_dms = extract_coordinates("Position: 48°27'53\"N 35°02'46\"E")
test("Coords extraction (DMS)", coords_dms is not None, f"Got: {coords_dms}")

no_coords = extract_coordinates("Fighting in Kyiv today")
test("Coords extraction (none)", no_coords is None, f"Got: {no_coords}")

# ===========================================================================
# 2. TEST: Location extraction - place names
# ===========================================================================
places = extract_location_names("Heavy fighting near #Bakhmut and Avdiivka")
test("Place extraction (hashtag)", "Bakhmut" in places, f"Got: {places}")

places2 = extract_location_names("Explosions reported in Kyiv")
test("Place extraction (capitalized)", "Kyiv" in places2, f"Got: {places2}")

# ===========================================================================
# 3. TEST: Country extraction
# ===========================================================================
country = extract_country("#Ukraine: Strikes on Kharkiv")
test("Country extraction (hashtag)", country == "Ukraine", f"Got: {country}")

country2 = extract_country("Russian forces attacked in Syria")
test("Country extraction (text)", country2 in ["Russia", "Syria"], f"Got: {country2}")

no_country = extract_country("Weather report for today")
test("Country extraction (none)", no_country is None, f"Got: {no_country}")

# ===========================================================================
# 4. TEST: Geocoder - cache and failure handling
# ===========================================================================
from geocoder import init_geocoder, geocode_place, get_country_centroid

init_geocoder()

# Test cache hit (should be fast if already cached)
result = geocode_place("Kyiv")
test("Geocoder (valid place)", result is not None, f"Got: {result}")

# Test negative result (should return None, not crash)
result_bad = geocode_place("asdfghjklqwertyuiop12345")
test("Geocoder (invalid place)", result_bad is None, f"Got: {result_bad}")

# Test centroid fallback
centroid = get_country_centroid("Ukraine")
test("Country centroid", centroid is not None, f"Got: {centroid}")

# ===========================================================================
# 5. TEST: Firebase - error handling
# ===========================================================================
from firebase_client import init_firebase, is_post_seen, mark_post_seen, write_marker

init_firebase()

# Test is_post_seen with non-existent post (should return False)
seen = is_post_seen("__smoke_test_nonexistent__")
test("Firebase is_post_seen (new)", seen == False, f"Got: {seen}")

# Test mark and check
mark_post_seen("__smoke_test_12345__")
seen2 = is_post_seen("__smoke_test_12345__")
test("Firebase mark_post_seen", seen2 == True, f"Got: {seen2}")

# Test write_marker
marker_id = write_marker(
    country="test",
    lat=50.0,
    lon=30.0,
    title="Smoke test marker",
    tg_link="https://t.me/test/1",
    event_time="2026-01-12T00:00:00Z",
    confidence=0.5,
    marker_type="test",
    post_id="smoke_test_marker",
    full_text="This is a smoke test"
)
test("Firebase write_marker", marker_id is not None, f"Got: {marker_id}")

# ===========================================================================
# 6. TEST: Full process_post flow
# ===========================================================================
from bot import process_post

# Test with coordinates
post_coords = {
    'post_id': '__smoke_test_coords__',
    'text': '#Ukraine: Strike at 48.4647, 35.0462 near Dnipro',
    'url': 'https://t.me/test/100',
    'timestamp': '2026-01-12T00:00:00Z'
}
# Clear seen status first
from firebase_admin import db
db.reference(f'seen_posts/war_noir/__smoke_test_coords__').delete()
result1 = process_post(post_coords)
test("Process post (with coords)", result1 == True, f"Got: {result1}")

# Test with place name only
post_place = {
    'post_id': '__smoke_test_place__',
    'text': '#Syria: Fighting in Damascus',
    'url': 'https://t.me/test/101',
    'timestamp': '2026-01-12T00:00:00Z'
}
db.reference(f'seen_posts/war_noir/__smoke_test_place__').delete()
result2 = process_post(post_place)
test("Process post (with place)", result2 == True, f"Got: {result2}")

# Test with country only (centroid fallback)
post_country = {
    'post_id': '__smoke_test_country__',
    'text': '#Mexico: Cartel activity reported',
    'url': 'https://t.me/test/102',
    'timestamp': '2026-01-12T00:00:00Z'
}
db.reference(f'seen_posts/war_noir/__smoke_test_country__').delete()
result3 = process_post(post_country)
test("Process post (country fallback)", result3 == True, f"Got: {result3}")

# Test with no location (should skip)
post_none = {
    'post_id': '__smoke_test_none__',
    'text': 'Just some random text with no location',
    'url': 'https://t.me/test/103',
    'timestamp': '2026-01-12T00:00:00Z'
}
db.reference(f'seen_posts/war_noir/__smoke_test_none__').delete()
result4 = process_post(post_none)
test("Process post (no location - skip)", result4 == False, f"Got: {result4}")

# Test duplicate detection
result5 = process_post(post_coords)  # Already processed above
test("Process post (duplicate skip)", result5 == False, f"Got: {result5}")

# ===========================================================================
# CLEANUP
# ===========================================================================
print("\nCleaning up test data...")
db.reference('seen_posts/war_noir/__smoke_test_12345__').delete()
db.reference('seen_posts/war_noir/__smoke_test_coords__').delete()
db.reference('seen_posts/war_noir/__smoke_test_place__').delete()
db.reference('seen_posts/war_noir/__smoke_test_country__').delete()
db.reference('seen_posts/war_noir/__smoke_test_none__').delete()
db.reference('features/test_smoke_test_marker').delete()
db.reference('features/ukraine_ukraine_strike_at_48_4647_35_0462_near_dnipro').delete()
db.reference('features/syria_syria_fighting_in_damascus').delete()
db.reference('features/mexico_mexico_cartel_activity_reported').delete()

# ===========================================================================
# SUMMARY
# ===========================================================================
print("\n" + "=" * 60)
passed = sum(1 for _, p, _ in results if p)
total = len(results)
print(f"SMOKE TEST RESULTS: {passed}/{total} passed")
if passed < total:
    print("\nFailed tests:")
    for name, p, details in results:
        if not p:
            print(f"  - {name}: {details}")
    sys.exit(1)
else:
    print("All tests passed!")
    sys.exit(0)
