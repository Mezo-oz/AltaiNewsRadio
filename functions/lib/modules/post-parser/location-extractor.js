"use strict";
/**
 * POST PARSER - LOCATION EXTRACTION
 *
 * Extracts geographic location hints from post text.
 * Uses a database of known locations for conflict/intelligence monitoring.
 *
 * @module post-parser/location-extractor
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractLocationHints = extractLocationHints;
exports.extractAllLocations = extractAllLocations;
exports.isKnownLocation = isKnownLocation;
exports.getLocationCoords = getLocationCoords;
exports.addLocation = addLocation;
// ═══════════════════════════════════════════════════════════════════════════════
// LOCATION DATABASE
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Known locations for geolocation hints.
 * Focus on Ukraine/Russia conflict zone and global hotspots.
 */
const LOCATION_DATABASE = {
    // Ukraine - Major Cities
    'kyiv': { lat: 50.4501, lng: 30.5234 },
    'kiev': { lat: 50.4501, lng: 30.5234 },
    'kharkiv': { lat: 49.9935, lng: 36.2304 },
    'odesa': { lat: 46.4825, lng: 30.7233 },
    'odessa': { lat: 46.4825, lng: 30.7233 },
    'lviv': { lat: 49.8397, lng: 24.0297 },
    'dnipro': { lat: 48.4647, lng: 35.0462 },
    'zaporizhzhia': { lat: 47.8388, lng: 35.1396 },
    'mariupol': { lat: 47.0958, lng: 37.5433 },
    'kherson': { lat: 46.6354, lng: 32.6169 },
    'mykolaiv': { lat: 46.9750, lng: 31.9946 },
    'poltava': { lat: 49.5883, lng: 34.5514 },
    'chernihiv': { lat: 51.4982, lng: 31.2893 },
    'sumy': { lat: 50.9077, lng: 34.7981 },
    // Ukraine - Conflict Zone
    'donetsk': { lat: 48.0159, lng: 37.8029 },
    'luhansk': { lat: 48.5740, lng: 39.3078 },
    'bakhmut': { lat: 48.5953, lng: 38.0008 },
    'avdiivka': { lat: 48.1394, lng: 37.7481 },
    'pokrovsk': { lat: 48.2833, lng: 37.1833 },
    'toretsk': { lat: 48.3939, lng: 37.8450 },
    'chasiv yar': { lat: 48.6017, lng: 37.8467 },
    // Crimea
    'crimea': { lat: 45.3453, lng: 34.4997 },
    'sevastopol': { lat: 44.6054, lng: 33.5220 },
    'simferopol': { lat: 44.9521, lng: 34.1024 },
    // Russia - Border Regions
    'kursk': { lat: 51.7304, lng: 36.1926 },
    'belgorod': { lat: 50.5997, lng: 36.5986 },
    'bryansk': { lat: 53.2521, lng: 34.3717 },
    'rostov': { lat: 47.2357, lng: 39.7015 },
    // Russia - Major Cities
    'moscow': { lat: 55.7558, lng: 37.6173 },
    'st petersburg': { lat: 59.9343, lng: 30.3351 },
    // Middle East
    'gaza': { lat: 31.5017, lng: 34.4668 },
    'tel aviv': { lat: 32.0853, lng: 34.7818 },
    'jerusalem': { lat: 31.7683, lng: 35.2137 },
    'beirut': { lat: 33.8938, lng: 35.5018 },
    'damascus': { lat: 33.5138, lng: 36.2765 },
    'tehran': { lat: 35.6892, lng: 51.3890 },
    'baghdad': { lat: 33.3152, lng: 44.3661 },
    // Asia-Pacific
    'taipei': { lat: 25.0330, lng: 121.5654 },
    'beijing': { lat: 39.9042, lng: 116.4074 },
    'pyongyang': { lat: 39.0392, lng: 125.7625 },
    'seoul': { lat: 37.5665, lng: 126.9780 },
};
// ═══════════════════════════════════════════════════════════════════════════════
// EXTRACTION FUNCTION
// ═══════════════════════════════════════════════════════════════════════════════
/**
 * Extract location hints from text.
 *
 * Scans text for known location names and returns coordinates.
 * Returns first match found (priority by database order).
 *
 * @param text - Text to scan for location hints
 * @returns Location with name and coordinates, or undefined
 */
function extractLocationHints(text) {
    if (!text)
        return undefined;
    const lower = text.toLowerCase();
    for (const [name, coords] of Object.entries(LOCATION_DATABASE)) {
        // Word boundary check to avoid false positives
        const regex = new RegExp(`\\b${name}\\b`, 'i');
        if (regex.test(lower)) {
            return Object.assign({ name: name.charAt(0).toUpperCase() + name.slice(1) }, coords);
        }
    }
    return undefined;
}
/**
 * Get all location matches from text.
 *
 * @param text - Text to scan
 * @returns Array of all matched locations
 */
function extractAllLocations(text) {
    if (!text)
        return [];
    const lower = text.toLowerCase();
    const matches = [];
    for (const [name, coords] of Object.entries(LOCATION_DATABASE)) {
        const regex = new RegExp(`\\b${name}\\b`, 'i');
        if (regex.test(lower)) {
            matches.push(Object.assign({ name: name.charAt(0).toUpperCase() + name.slice(1) }, coords));
        }
    }
    return matches;
}
/**
 * Check if a location name is in the database.
 */
function isKnownLocation(name) {
    return name.toLowerCase() in LOCATION_DATABASE;
}
/**
 * Get coordinates for a known location.
 */
function getLocationCoords(name) {
    return LOCATION_DATABASE[name.toLowerCase()];
}
/**
 * Add a custom location to the database (runtime only).
 */
function addLocation(name, lat, lng) {
    LOCATION_DATABASE[name.toLowerCase()] = { lat, lng };
}
//# sourceMappingURL=location-extractor.js.map