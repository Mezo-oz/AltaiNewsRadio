/**
 * POST PARSER - LOCATION EXTRACTION
 *
 * Extracts geographic location hints from post text.
 * Uses a database of known locations for conflict/intelligence monitoring.
 *
 * @module post-parser/location-extractor
 */
import type { PostLocation } from './types';
/**
 * Extract location hints from text.
 *
 * Scans text for known location names and returns coordinates.
 * Returns first match found (priority by database order).
 *
 * @param text - Text to scan for location hints
 * @returns Location with name and coordinates, or undefined
 */
export declare function extractLocationHints(text: string): PostLocation | undefined;
/**
 * Get all location matches from text.
 *
 * @param text - Text to scan
 * @returns Array of all matched locations
 */
export declare function extractAllLocations(text: string): PostLocation[];
/**
 * Check if a location name is in the database.
 */
export declare function isKnownLocation(name: string): boolean;
/**
 * Get coordinates for a known location.
 */
export declare function getLocationCoords(name: string): {
    lat: number;
    lng: number;
} | undefined;
/**
 * Add a custom location to the database (runtime only).
 */
export declare function addLocation(name: string, lat: number, lng: number): void;
//# sourceMappingURL=location-extractor.d.ts.map