/**
 * SEO META TAGS COMPONENT
 * 
 * Manages document head for SEO in React SPA.
 * Uses vanilla DOM manipulation (no external dependencies).
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 AUDIT: SEO canonical and robots tags
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Usage:
 *   <SeoMeta 
 *     title="Market Analysis"
 *     description="AI-powered geopolitical intelligence"
 *     canonical="https://altai.dev/market/abc"
 *     noIndex={false}
 *   />
 * 
 * For admin/internal pages:
 *   <SeoMeta noIndex={true} />
 * 
 * @module components/SeoMeta
 */

import { useEffect } from 'react';

// ═══════════════════════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════════════════════

const SITE_NAME = 'Altai Intelligence Engine';
const DEFAULT_DESCRIPTION = 'AI-powered geopolitical intelligence forecasting.';
const BASE_URL = 'https://altai.dev'; // Update to production domain

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface SeoMetaProps {
  /** Page title (will be suffixed with site name) */
  title?: string;
  
  /** Page description */
  description?: string;
  
  /** Canonical URL (full URL preferred) */
  canonical?: string;
  
  /** If true, adds noindex,nofollow */
  noIndex?: boolean;
  
  /** Open Graph image URL */
  ogImage?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// NOTE: Favicon links should be in index.html, not dynamically injected.
// See /public/FAVICON_HTML_SNIPPET.html for the required HTML.
// ═══════════════════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export function SeoMeta({
  title,
  description = DEFAULT_DESCRIPTION,
  canonical,
  noIndex = false,
  ogImage
}: SeoMetaProps) {
  
  useEffect(() => {
    // Update document title
    const fullTitle = title ? `${title} | ${SITE_NAME}` : SITE_NAME;
    document.title = fullTitle;
    
    // Helper to set or create meta tag
    const setMeta = (name: string, content: string, property = false) => {
      const attr = property ? 'property' : 'name';
      let meta = document.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement;
      
      if (!meta) {
        meta = document.createElement('meta');
        meta.setAttribute(attr, name);
        document.head.appendChild(meta);
      }
      meta.content = content;
    };
    
    // Helper to set or create link tag
    const setLink = (rel: string, href: string) => {
      let link = document.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement;
      
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      link.href = href;
    };
    
    // Set description
    setMeta('description', description);
    
    // Set robots
    if (noIndex) {
      setMeta('robots', 'noindex, nofollow');
    } else {
      setMeta('robots', 'index, follow');
    }
    
    // Set canonical URL
    if (canonical) {
      // Ensure it's a full URL
      const fullCanonical = canonical.startsWith('http') 
        ? canonical 
        : `${BASE_URL}${canonical}`;
      setLink('canonical', fullCanonical);
    } else {
      // Default to current path
      setLink('canonical', `${BASE_URL}${window.location.pathname}`);
    }
    
    // Open Graph tags
    setMeta('og:title', fullTitle, true);
    setMeta('og:description', description, true);
    setMeta('og:type', 'website', true);
    setMeta('og:site_name', SITE_NAME, true);
    
    if (ogImage) {
      setMeta('og:image', ogImage, true);
    }
    
    // Twitter Card tags
    setMeta('twitter:card', 'summary_large_image');
    setMeta('twitter:title', fullTitle);
    setMeta('twitter:description', description);
    
    // Cleanup function not needed - tags persist intentionally
  }, [title, description, canonical, noIndex, ogImage]);
  
  // This component renders nothing
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PRESET CONFIGURATIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * SEO config for public pages (indexable).
 */
export const SEO_PUBLIC = {
  noIndex: false
} as const;

/**
 * SEO config for admin/internal pages (NOT indexable).
 */
export const SEO_NOINDEX = {
  noIndex: true
} as const;

/**
 * Routes that should NOT be indexed.
 */
export const NOINDEX_ROUTES = [
  '/account',
  '/auth',
  '/admin',
  '/editor',
  '/ops',
  '/internal'
] as const;

/**
 * Check if current route should be noindexed.
 */
export function shouldNoIndex(pathname: string): boolean {
  return NOINDEX_ROUTES.some(route => pathname.startsWith(route));
}

export default SeoMeta;
