/**
 * POST PARSER - TWITTER/X PLATFORM
 * 
 * Parses Twitter/X posts using oEmbed API.
 * 
 * @module post-parser/platforms/twitter
 */

import type { ParsedPost } from '../types';
import { extractLocationHints } from '../location-extractor';

// ═══════════════════════════════════════════════════════════════════════════════
// URL NORMALIZATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Normalize Twitter URL.
 * Converts x.com to twitter.com for consistent handling.
 */
export function normalizeTwitterUrl(url: string): string {
  return url.replace('x.com', 'twitter.com');
}

/**
 * Extract username and tweet ID from Twitter URL.
 */
export function parseTwitterUrl(url: string): { username: string; tweetId: string } | null {
  const normalized = normalizeTwitterUrl(url);
  const match = normalized.match(/twitter\.com\/([^\/]+)\/status\/(\d+)/i);
  
  if (!match) return null;
  
  return {
    username: match[1],
    tweetId: match[2]
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// HTML HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract text from Twitter oEmbed HTML.
 */
function extractText(html: string): string {
  const textMatch = html.match(/<p[^>]*>([\s\S]*?)<\/p>/i);
  if (!textMatch) return '';
  
  return textMatch[1]
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<a[^>]*>([^<]*)<\/a>/gi, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();
}

// ═══════════════════════════════════════════════════════════════════════════════
// NITTER FALLBACK (for media)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Try to fetch media URLs from Nitter (Twitter frontend).
 * This is a fallback since oEmbed doesn't include media.
 */
async function fetchNitterMedia(
  username: string, 
  tweetId: string
): Promise<{ thumbnailUrl?: string; mediaUrls: string[] }> {
  try {
    const nitterUrl = `https://nitter.net/${username}/status/${tweetId}`;
    const response = await fetch(nitterUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    
    if (!response.ok) {
      return { mediaUrls: [] };
    }
    
    const html = await response.text();
    const mediaUrls: string[] = [];
    
    // Extract images
    const imgMatches = html.matchAll(/<img[^>]*src="([^"]*\/media\/[^"]+)"/gi);
    for (const m of imgMatches) {
      if (m[1]) {
        const mediaUrl = m[1].startsWith('http') ? m[1] : `https://nitter.net${m[1]}`;
        mediaUrls.push(mediaUrl);
      }
    }
    
    return {
      thumbnailUrl: mediaUrls[0],
      mediaUrls
    };
  } catch {
    return { mediaUrls: [] };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN PARSER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Parse a Twitter/X post.
 * 
 * Uses oEmbed API for text, Nitter fallback for media.
 * 
 * @param url - Twitter post URL
 * @returns Parsed post data
 */
export async function parseTwitter(url: string): Promise<ParsedPost> {
  const parsed = parseTwitterUrl(url);
  if (!parsed) {
    throw new Error('Invalid Twitter URL format');
  }
  
  const { username, tweetId } = parsed;
  const normalized = normalizeTwitterUrl(url);
  
  // Fetch oEmbed data (no auth required)
  const oembedUrl = `https://publish.twitter.com/oembed?url=${encodeURIComponent(normalized)}&omit_script=true`;
  
  const response = await fetch(oembedUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }
  });
  
  if (!response.ok) {
    throw new Error(`Failed to fetch Twitter post: ${response.status}`);
  }
  
  const data = await response.json() as {
    html?: string;
    author_name?: string;
  };
  
  // Extract text from oEmbed HTML
  const text = extractText(data.html || '');
  
  // Try to get media via Nitter
  const { thumbnailUrl, mediaUrls } = await fetchNitterMedia(username, tweetId);
  
  const title = text.substring(0, 100) || `Tweet from @${username}`;
  const location = extractLocationHints(text);
  
  return {
    platform: 'twitter',
    url: `https://twitter.com/${username}/status/${tweetId}`,
    channel: username,
    author: data.author_name || username,
    title,
    text,
    description: text.substring(0, 500),
    thumbnailUrl,
    mediaUrls,
    location
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// VALIDATION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Check if URL is a Twitter/X post URL.
 */
export function isTwitterUrl(url: string): boolean {
  return /(?:twitter\.com|x\.com)\/[^\/]+\/status\/\d+/i.test(url);
}
