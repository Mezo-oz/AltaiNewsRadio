/**
 * POST PARSER - GENERIC URL PLATFORM
 * 
 * Parses any URL using Open Graph metadata.
 * Fallback for URLs that aren't Telegram or Twitter.
 * 
 * @module post-parser/platforms/generic
 */

import type { ParsedPost } from '../types';
import { extractLocationHints } from '../location-extractor';

// ═══════════════════════════════════════════════════════════════════════════════
// META TAG EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract meta tag content from HTML.
 * 
 * Tries multiple patterns:
 * - <meta property="og:title" content="...">
 * - <meta name="title" content="...">
 * - <meta content="..." property="og:title">
 */
export function extractMeta(html: string, property: string): string | undefined {
  // Try og: prefix
  const ogMatch = html.match(
    new RegExp(`<meta[^>]*property=["']og:${property}["'][^>]*content=["']([^"']+)["']`, 'i')
  );
  if (ogMatch) return ogMatch[1];
  
  // Try name attribute
  const nameMatch = html.match(
    new RegExp(`<meta[^>]*name=["']${property}["'][^>]*content=["']([^"']+)["']`, 'i')
  );
  if (nameMatch) return nameMatch[1];
  
  // Try reverse order (content before property)
  const reverseMatch = html.match(
    new RegExp(`<meta[^>]*content=["']([^"']+)["'][^>]*(?:property|name)=["'](?:og:)?${property}["']`, 'i')
  );
  if (reverseMatch) return reverseMatch[1];
  
  return undefined;
}

/**
 * Extract HTML <title> tag content.
 */
export function extractHtmlTitle(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match ? match[1].trim() : undefined;
}

/**
 * Extract article content from HTML.
 */
function extractArticleText(html: string): string {
  const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  if (!articleMatch) return '';
  
  return articleMatch[1]
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 1000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PARSER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Parse any URL using Open Graph metadata.
 * 
 * @param url - Any URL to parse
 * @returns Parsed post data
 */
export async function parseGeneric(url: string): Promise<ParsedPost> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch URL: ${response.status}`);
  }
  
  const html = await response.text();
  
  // Extract Open Graph metadata
  const ogTitle = extractMeta(html, 'title') || extractHtmlTitle(html);
  const ogDescription = extractMeta(html, 'description');
  const ogImage = extractMeta(html, 'image');
  const ogSiteName = extractMeta(html, 'site_name');
  const ogUrl = extractMeta(html, 'url') || url;
  
  // Try to extract article text
  const articleText = extractArticleText(html);
  
  // Extract location from description or article
  const location = extractLocationHints(ogDescription || articleText);
  
  return {
    platform: 'generic',
    url: ogUrl,
    author: ogSiteName,
    title: ogTitle || 'Untitled',
    text: articleText || ogDescription,
    description: ogDescription,
    thumbnailUrl: ogImage,
    mediaUrls: ogImage ? [ogImage] : [],
    location
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if URL is valid.
 */
export function isValidUrl(url: string): boolean {
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}
