"use strict";
/**
 * ISW Full-Text Extractor
 *
 * CRITICAL: This extracts semantic block text, NOT just <p> tags.
 * Preserves: headers, Key Takeaways, Order of Battle, map captions, all text nodes.
 *
 * Location: src/modules/isw-extractor.ts
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractISWFullText = extractISWFullText;
exports.detectISWRegions = detectISWRegions;
exports.extractISWDateFromUrl = extractISWDateFromUrl;
exports.validateISWExtraction = validateISWExtraction;
/**
 * Normalize whitespace while preserving paragraph breaks
 */
function normalizeWhitespace(text) {
    return text
        // Replace multiple spaces/tabs with single space
        .replace(/[ \t]+/g, ' ')
        // Replace 3+ newlines with 2 (preserve paragraph breaks)
        .replace(/\n{3,}/g, '\n\n')
        // Trim lines
        .split('\n')
        .map(line => line.trim())
        .join('\n')
        // Final trim
        .trim();
}
/**
 * Extract full text from ISW report using semantic block extraction
 *
 * DO NOT use paragraph-only extraction.
 * Clone the content container and extract ALL text nodes.
 */
function extractISWFullText($, rawHtml) {
    const elementsRemoved = [];
    // 1. Find the main content container (try multiple selectors)
    const containerSelectors = [
        'main',
        '.node-content',
        '.field-name-body',
        '.body-content',
        'article',
        '.entry-content',
        '#content',
        '.content'
    ];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let $container = null;
    let containerFound = null;
    for (const selector of containerSelectors) {
        const $candidate = $(selector);
        if ($candidate.length > 0) {
            // Clone to avoid modifying original
            $container = $candidate.clone();
            containerFound = selector;
            break;
        }
    }
    // Fallback to body if no container found
    if (!$container || $container.length === 0) {
        $container = $('body').clone();
        containerFound = 'body (fallback)';
    }
    // 2. Remove ONLY unwanted elements (minimal removal)
    const removeSelectors = [
        'nav',
        'footer',
        'script',
        'style',
        'noscript',
        '.social',
        '.share-buttons',
        '.social-share',
        '.share-links',
        '.sidebar',
        '.related-posts',
        '.comments',
        '.comment-form',
        '.advertisement',
        '.ad-container',
        '.newsletter-signup',
        '.popup',
        '.modal',
        'iframe',
        // ISW-specific noise
        '.block-views-news-block',
        '.block-views-publications-block'
    ];
    for (const selector of removeSelectors) {
        const $elements = $container.find(selector);
        if ($elements.length > 0) {
            elementsRemoved.push(`${selector} (${$elements.length})`);
            $elements.remove();
        }
    }
    // 3. Extract ALL text (not just paragraphs)
    // This preserves:
    // - Section headers (h2, h3, h4)
    // - "Key Takeaways" sections
    // - "Order of Battle" blocks
    // - Map captions
    // - Plain text nodes between elements
    // - List items
    // - Everything
    const fullText = normalizeWhitespace($container.text());
    // 4. Extract title
    const title = $('h1.page-title').text().trim()
        || $('h1').first().text().trim()
        || $('title').text().trim()
        || 'Untitled';
    // 5. Calculate word count
    const wordCount = fullText.split(/\s+/).filter(w => w.length > 0).length;
    // 6. Extract publication date
    let publishedAt = null;
    // Try structured date fields first
    const dateSelectors = [
        '.field-name-post-date',
        '.date-display-single',
        '.post-date',
        'time[datetime]',
        '.published-date',
        'meta[property="article:published_time"]'
    ];
    for (const selector of dateSelectors) {
        const $dateEl = $(selector);
        if ($dateEl.length > 0) {
            const dateStr = $dateEl.attr('datetime') || $dateEl.attr('content') || $dateEl.text().trim();
            if (dateStr) {
                const parsed = new Date(dateStr);
                if (!isNaN(parsed.getTime())) {
                    publishedAt = parsed.getTime();
                    break;
                }
            }
        }
    }
    // 7. Detect regions from content
    const regions = detectISWRegions(title, fullText);
    // 8. Analyze extraction quality
    const lowerText = fullText.toLowerCase();
    const extractionMeta = {
        method: 'isw-fulltext-v2',
        containerFound,
        elementsRemoved,
        hasKeyTakeaways: lowerText.includes('key takeaway'),
        hasOrderOfBattle: lowerText.includes('order of battle') || lowerText.includes('orbat'),
        hasSectionHeaders: /\n[A-Z][A-Za-z\s]+\n/.test(fullText),
        hasMapCaptions: lowerText.includes('click to expand') || lowerText.includes('map:') || lowerText.includes('map thumbnail')
    };
    return {
        fullText,
        rawHtml,
        title,
        wordCount,
        publishedAt,
        regions,
        extractionMeta
    };
}
/**
 * Detect regions from article content
 */
function detectISWRegions(title, fullText) {
    const lowerText = (title + ' ' + fullText).toLowerCase();
    const regions = [];
    const regionKeywords = {
        ukraine: [
            'ukraine', 'ukrainian', 'kyiv', 'kiev', 'zelensky', 'zelenskyy',
            'donbas', 'donbass', 'crimea', 'kharkiv', 'kherson', 'zaporizhzhia',
            'bakhmut', 'avdiivka', 'luhansk', 'donetsk', 'mariupol', 'odesa',
            'pokrovsk', 'kurakhove', 'toretsk', 'chasiv yar'
        ],
        russia: [
            'russia', 'russian', 'putin', 'kremlin', 'moscow', 'shoigu',
            'gerasimov', 'wagner', 'prigozhin', 'russian military'
        ],
        iran: [
            'iran', 'iranian', 'tehran', 'irgc', 'khamenei', 'raisi',
            'quds force', 'islamic revolutionary guard'
        ],
        israel: [
            'israel', 'israeli', 'idf', 'netanyahu', 'tel aviv', 'jerusalem',
            'west bank', 'hezbollah', 'hizballah'
        ],
        gaza: [
            'gaza', 'hamas', 'palestinian', 'palestine', 'rafah', 'khan younis'
        ],
        lebanon: [
            'lebanon', 'lebanese', 'beirut', 'hezbollah', 'hizballah', 'nasrallah'
        ],
        syria: [
            'syria', 'syrian', 'damascus', 'assad', 'idlib', 'aleppo'
        ],
        iraq: [
            'iraq', 'iraqi', 'baghdad', 'kurdish', 'peshmerga', 'militia'
        ],
        yemen: [
            'yemen', 'yemeni', 'houthi', 'sanaa', 'aden'
        ],
        china: [
            'china', 'chinese', 'beijing', 'pla', 'xi jinping', 'prc',
            'south china sea', 'taiwan strait'
        ],
        taiwan: [
            'taiwan', 'taiwanese', 'taipei', 'tsai ing-wen', 'formosa'
        ],
        northkorea: [
            'north korea', 'dprk', 'pyongyang', 'kim jong un', 'korean peninsula'
        ],
        middleeast: [
            'middle east', 'gulf states', 'persian gulf', 'arab'
        ],
        belarus: [
            'belarus', 'belarusian', 'minsk', 'lukashenko'
        ]
    };
    for (const [region, keywords] of Object.entries(regionKeywords)) {
        if (keywords.some(kw => lowerText.includes(kw))) {
            regions.push(region);
        }
    }
    // Consolidate overlapping regions
    if (regions.includes('gaza') || regions.includes('israel') || regions.includes('lebanon')) {
        if (!regions.includes('middleeast')) {
            regions.push('middleeast');
        }
    }
    if (regions.length === 0) {
        regions.push('global');
    }
    return [...new Set(regions)]; // Dedupe
}
/**
 * Extract date from URL patterns like /january-15-2024 or /2024-01-15
 */
function extractISWDateFromUrl(url) {
    // Pattern: month-day-year (e.g., january-15-2024)
    const monthDayYear = url.match(/([a-z]+)-(\d{1,2})-(\d{4})/i);
    if (monthDayYear) {
        const parsed = new Date(`${monthDayYear[1]} ${monthDayYear[2]}, ${monthDayYear[3]}`);
        if (!isNaN(parsed.getTime())) {
            return parsed.getTime();
        }
    }
    // Pattern: year-month-day (e.g., 2024-01-15)
    const yearMonthDay = url.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (yearMonthDay) {
        const parsed = new Date(`${yearMonthDay[1]}-${yearMonthDay[2]}-${yearMonthDay[3]}`);
        if (!isNaN(parsed.getTime())) {
            return parsed.getTime();
        }
    }
    return null;
}
/**
 * Validate extraction quality
 */
function validateISWExtraction(result) {
    const warnings = [];
    const errors = [];
    // Minimum word count check
    if (result.wordCount < 100) {
        errors.push(`Word count too low: ${result.wordCount} (min: 100)`);
    }
    else if (result.wordCount < 500) {
        warnings.push(`Word count below typical ISW length: ${result.wordCount}`);
    }
    // ISW reports should typically have Key Takeaways
    if (!result.extractionMeta.hasKeyTakeaways) {
        warnings.push('Missing "Key Takeaways" section');
    }
    // Check for common extraction failures
    if (result.fullText.includes('JavaScript is required')) {
        errors.push('JavaScript-only content detected - extraction failed');
    }
    if (result.fullText.includes('Access Denied') || result.fullText.includes('403')) {
        errors.push('Access denied - may need different headers');
    }
    // Check for truncation indicators
    if (result.fullText.endsWith('...') || result.fullText.includes('[truncated]')) {
        warnings.push('Possible content truncation detected');
    }
    return {
        valid: errors.length === 0,
        warnings,
        errors
    };
}
//# sourceMappingURL=isw-extractor.js.map