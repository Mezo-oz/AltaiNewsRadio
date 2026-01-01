"use strict";
/**
 * CURATED MESSAGE PARSER
 *
 * Parses human-curated news articles posted to the altainewsradio channel.
 * These messages have a specific format that declares origin source,
 * region, and topic for proper attribution and reliability scoring.
 *
 * Supported formats:
 *
 * Format 1 (pipe-delimited):
 * [CURATED]
 * REUTERS | UKRAINE | MILITARY
 * ---
 * Headline
 * Article text...
 *
 * Format 2 (compact pipe):
 * [CURATED] REUTERS | UKRAINE | MILITARY
 * ---
 * Headline
 * Article text...
 *
 * Format 3 (key-value for ISW/analysis):
 * [CURATED]
 * SOURCE: Institute for the Study of War (ISW)
 * ORIGINAL_URL: https://understandingwar.org/...
 * PUBLISHED: 2025-01-14
 * REGION: Ukraine
 * TYPE: Analysis
 *
 * --- BEGIN ISW REPORT ---
 * (full text)
 * --- END ISW REPORT ---
 *
 * Format 4 (minimal - auto-detect source from text):
 * REUTERS | UKRAINE | MILITARY
 * ---
 * Article text...
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.VALID_REGIONS = exports.VALID_TOPICS = exports.ORIGIN_SOURCE_RELIABILITY = void 0;
exports.isCuratedMessage = isCuratedMessage;
exports.parseCuratedMessage = parseCuratedMessage;
// Known origin sources with reliability multipliers
exports.ORIGIN_SOURCE_RELIABILITY = {
    // Tier 1 - Major wire services & established outlets (0.95)
    'REUTERS': 0.95,
    'AP': 0.95,
    'AFP': 0.95,
    'BBC': 0.95,
    'AL JAZEERA': 0.95,
    'FT': 0.95,
    'FINANCIAL TIMES': 0.95,
    'NYT': 0.95,
    'NEW YORK TIMES': 0.95,
    'WSJ': 0.95,
    'WALL STREET JOURNAL': 0.95,
    'GUARDIAN': 0.95,
    'WASHINGTON POST': 0.95,
    // Tier 2 - Regional/specialized (0.85)
    'KYIV INDEPENDENT': 0.85,
    'KYIV POST': 0.85,
    'UKRINFORM': 0.85,
    'MEDUZA': 0.85,
    'HAARETZ': 0.85,
    'TIMES OF ISRAEL': 0.85,
    'FRANCE24': 0.85,
    'DW': 0.85,
    'DEUTSCHE WELLE': 0.85,
    // Tier 3 - Analysis/think tanks (0.80)
    'ISW': 0.80,
    'INSTITUTE FOR THE STUDY OF WAR': 0.80,
    'INSTITUTE FOR THE STUDY OF WAR (ISW)': 0.80,
    'CSIS': 0.80,
    'RUSI': 0.80,
    'CRITICAL THREATS': 0.80,
    // Unknown - default (0.75)
    'UNKNOWN': 0.75
};
// Valid topics for classification
exports.VALID_TOPICS = [
    'MILITARY',
    'DIPLOMACY',
    'POLITICS',
    'HUMANITARIAN',
    'ECONOMY',
    'ENERGY',
    'SANCTIONS',
    'NUCLEAR',
    'CYBER',
    'INTELLIGENCE',
    'ANALYSIS',
    'REPORT',
    'BREAKING',
    'GENERAL'
];
// Valid regions (match system REGION_KEYWORDS)
exports.VALID_REGIONS = [
    'UKRAINE',
    'RUSSIA',
    'ISRAEL',
    'GAZA',
    'PALESTINE',
    'TAIWAN',
    'CHINA',
    'KOREA', // System uses 'korea' for both NK/SK
    'IRAN',
    'YEMEN',
    'SYRIA',
    'LEBANON',
    'IRAQ',
    'AFGHANISTAN',
    'EUROPE',
    'USA',
    'GLOBAL'
];
/**
 * Detect if a message is curated format
 */
function isCuratedMessage(text) {
    // Check for explicit [CURATED] tag
    if (text.trim().startsWith('[CURATED]')) {
        return true;
    }
    // Check for key-value format (SOURCE:, REGION:)
    const keyValuePattern = /^SOURCE:\s*.+/im;
    if (keyValuePattern.test(text)) {
        return true;
    }
    // Check for header pattern: SOURCE | REGION | TOPIC
    const headerPattern = /^[A-Z\s]+\s*\|\s*[A-Z\s]+\s*\|\s*[A-Z\s]+/i;
    const firstLine = text.trim().split('\n')[0];
    if (headerPattern.test(firstLine)) {
        return true;
    }
    return false;
}
/**
 * Parse curated message header and extract metadata
 */
function parseCuratedMessage(text, curatorChannel, channelReliability) {
    const lines = text.trim().split('\n');
    // Check for key-value format (ISW-style)
    const keyValueResult = parseKeyValueFormat(text, curatorChannel, channelReliability);
    if (keyValueResult.metadata) {
        return keyValueResult;
    }
    // Fall back to pipe-delimited format
    return parsePipeFormat(lines, curatorChannel, channelReliability);
}
/**
 * Parse key-value format (ISW-style posts)
 *
 * [CURATED]
 * SOURCE: Institute for the Study of War (ISW)
 * ORIGINAL_URL: https://...
 * PUBLISHED: 2025-01-14
 * REGION: Ukraine
 * TYPE: Analysis
 *
 * --- BEGIN ISW REPORT ---
 * (content)
 * --- END ISW REPORT ---
 */
function parseKeyValueFormat(text, curatorChannel, channelReliability) {
    var _a, _b, _c;
    // Check if this is key-value format
    const sourceMatch = text.match(/^SOURCE:\s*(.+)$/im);
    if (!sourceMatch) {
        return { metadata: null, cleanContent: text, headline: '' };
    }
    // Extract key-value pairs
    const regionMatch = text.match(/^REGION:\s*(.+)$/im);
    const typeMatch = text.match(/^TYPE:\s*(.+)$/im);
    const urlMatch = text.match(/^ORIGINAL_URL:\s*(.+)$/im);
    const publishedMatch = text.match(/^PUBLISHED:\s*(.+)$/im);
    const originSource = sourceMatch[1].trim();
    const originRegion = regionMatch ? regionMatch[1].trim() : 'GLOBAL';
    const originTopic = typeMatch ? typeMatch[1].trim() : 'ANALYSIS';
    const originalUrl = urlMatch ? urlMatch[1].trim() : undefined;
    const publishedDate = publishedMatch ? publishedMatch[1].trim() : undefined;
    // Normalize and get reliability
    const normalizedSource = normalizeOriginSource(originSource.toUpperCase());
    const originSourceReliability = exports.ORIGIN_SOURCE_RELIABILITY[normalizedSource] || exports.ORIGIN_SOURCE_RELIABILITY['UNKNOWN'];
    const combinedReliability = Math.min(0.98, channelReliability * originSourceReliability);
    // Find content between markers or after ---
    let cleanContent = '';
    let headline = '';
    // Check for BEGIN/END markers
    const beginMatch = text.match(/---\s*BEGIN\s+.+\s*---\n([\s\S]*?)(?:---\s*END|$)/i);
    if (beginMatch) {
        cleanContent = beginMatch[1].trim();
        headline = ((_a = cleanContent.split('\n')[0]) === null || _a === void 0 ? void 0 : _a.trim()) || '';
    }
    else {
        // Look for simple --- separator
        const separatorIndex = text.indexOf('\n---\n');
        if (separatorIndex > 0) {
            cleanContent = text.substring(separatorIndex + 5).trim();
            headline = ((_b = cleanContent.split('\n')[0]) === null || _b === void 0 ? void 0 : _b.trim()) || '';
        }
        else {
            // Find where headers end (last KEY: line)
            const lines = text.split('\n');
            let contentStart = 0;
            for (let i = 0; i < lines.length; i++) {
                if (/^[A-Z_]+:\s*.+$/i.test(lines[i]) || lines[i].trim() === '[CURATED]') {
                    contentStart = i + 1;
                }
            }
            const contentLines = lines.slice(contentStart);
            cleanContent = contentLines.join('\n').trim();
            headline = ((_c = contentLines[0]) === null || _c === void 0 ? void 0 : _c.trim()) || '';
        }
    }
    return {
        metadata: {
            isCurated: true,
            curatedVersion: 1,
            originSource: normalizedSource,
            originSourceReliability,
            originRegion: normalizeRegion(originRegion),
            originTopic: normalizeTopic(originTopic),
            curatorChannel,
            combinedReliability,
            originalUrl,
            publishedDate,
            contentType: originTopic.toLowerCase() === 'analysis' ? 'analysis' : 'news'
        },
        cleanContent,
        headline
    };
}
/**
 * Parse pipe-delimited format
 *
 * [CURATED]
 * REUTERS | UKRAINE | MILITARY
 * ---
 * Headline
 * Article text...
 */
function parsePipeFormat(lines, curatorChannel, channelReliability) {
    var _a, _b, _c;
    let headerLine = '';
    let contentStartIndex = 0;
    // Find header line
    if (lines[0].trim().startsWith('[CURATED]')) {
        // Format 1: [CURATED] on its own line
        if (lines[0].trim() === '[CURATED]') {
            headerLine = ((_a = lines[1]) === null || _a === void 0 ? void 0 : _a.trim()) || '';
            contentStartIndex = 2;
        }
        else {
            // Format 2: [CURATED] followed by header on same line
            headerLine = lines[0].replace('[CURATED]', '').trim();
            contentStartIndex = 1;
        }
    }
    else {
        // Format 3: No [CURATED] tag, just header
        headerLine = lines[0].trim();
        contentStartIndex = 1;
    }
    // Parse header: SOURCE | REGION | TOPIC
    const parts = headerLine.split('|').map(p => p.trim().toUpperCase());
    if (parts.length < 2) {
        // Not a valid curated format
        return {
            metadata: null,
            cleanContent: lines.join('\n'),
            headline: lines[0] || ''
        };
    }
    const originSource = parts[0] || 'UNKNOWN';
    const originRegion = parts[1] || 'GLOBAL';
    const originTopic = parts[2] || 'GENERAL';
    // Validate and normalize source
    const normalizedSource = normalizeOriginSource(originSource);
    const originSourceReliability = exports.ORIGIN_SOURCE_RELIABILITY[normalizedSource] || exports.ORIGIN_SOURCE_RELIABILITY['UNKNOWN'];
    // Calculate combined reliability
    const combinedReliability = Math.min(0.98, channelReliability * originSourceReliability);
    // Find content after separator (---)
    let separatorIndex = -1;
    for (let i = contentStartIndex; i < lines.length; i++) {
        if (lines[i].trim().startsWith('---')) {
            separatorIndex = i;
            break;
        }
    }
    // Extract clean content
    let cleanContent;
    let headline;
    if (separatorIndex >= 0) {
        // Content starts after separator
        // Skip any END marker lines
        let contentLines = lines.slice(separatorIndex + 1);
        contentLines = contentLines.filter(l => !l.trim().match(/^---\s*END/i));
        headline = ((_b = contentLines[0]) === null || _b === void 0 ? void 0 : _b.trim()) || '';
        cleanContent = contentLines.join('\n').trim();
    }
    else {
        // No separator - everything after header is content
        const contentLines = lines.slice(contentStartIndex);
        headline = ((_c = contentLines[0]) === null || _c === void 0 ? void 0 : _c.trim()) || '';
        cleanContent = contentLines.join('\n').trim();
    }
    return {
        metadata: {
            isCurated: true,
            curatedVersion: 1,
            originSource: normalizedSource,
            originSourceReliability,
            originRegion: normalizeRegion(originRegion),
            originTopic: normalizeTopic(originTopic),
            curatorChannel,
            combinedReliability
        },
        cleanContent,
        headline
    };
}
/**
 * Normalize origin source name
 */
function normalizeOriginSource(source) {
    const upper = source.toUpperCase().trim();
    // Check exact match first
    if (exports.ORIGIN_SOURCE_RELIABILITY[upper]) {
        return upper;
    }
    // Check aliases
    const aliases = {
        'RUETERS': 'REUTERS',
        'ASSOCIATED PRESS': 'AP',
        'AGENCE FRANCE PRESSE': 'AFP',
        'AL-JAZEERA': 'AL JAZEERA',
        'ALJAZEERA': 'AL JAZEERA',
        'NYTIMES': 'NYT',
        'WAPO': 'WASHINGTON POST',
        'UNDERSTANDINGWAR.ORG': 'ISW',
        'INSTITUTE FOR THE STUDY OF WAR': 'ISW',
        'INSTITUTE FOR THE STUDY OF WAR (ISW)': 'ISW',
        'CRITICALTHREATS.ORG': 'CRITICAL THREATS',
        'CSIS.ORG': 'CSIS',
        'RUSI.ORG': 'RUSI'
    };
    return aliases[upper] || upper;
}
/**
 * Normalize region name
 */
function normalizeRegion(region) {
    const upper = region.toUpperCase().trim();
    // Direct match
    if (exports.VALID_REGIONS.includes(upper)) {
        return upper.toLowerCase();
    }
    // Aliases - map to system REGION_KEYWORDS keys
    const aliases = {
        'PALESTINIAN TERRITORIES': 'gaza',
        'WEST BANK': 'gaza',
        'PALESTINE': 'gaza',
        'PRC': 'china',
        'ROC': 'taiwan',
        'DPRK': 'korea',
        'NORTH KOREA': 'korea',
        'ROK': 'korea',
        'SOUTH KOREA': 'korea',
        'KOREAN PENINSULA': 'korea',
        'UK': 'europe',
        'BRITAIN': 'europe',
        'FRANCE': 'europe',
        'GERMANY': 'europe',
        'US': 'usa',
        'UNITED STATES': 'usa',
        'AMERICA': 'usa',
        'MIDDLE EAST': 'global', // Too broad, use specific country
        'ASIA': 'global',
        'PERSIA': 'iran',
        'HOUTHI': 'yemen',
        'HEZBOLLAH': 'lebanon'
    };
    return aliases[upper] || 'global';
}
/**
 * Normalize topic name
 */
function normalizeTopic(topic) {
    const upper = topic.toUpperCase().trim();
    if (exports.VALID_TOPICS.includes(upper)) {
        return upper.toLowerCase();
    }
    // Aliases
    const aliases = {
        'WAR': 'military',
        'CONFLICT': 'military',
        'COMBAT': 'military',
        'POLITICS': 'politics',
        'POLITICAL': 'politics',
        'DIPLOMATIC': 'diplomacy',
        'FOREIGN POLICY': 'diplomacy',
        'ECONOMIC': 'economy',
        'FINANCE': 'economy',
        'AID': 'humanitarian',
        'REFUGEES': 'humanitarian',
        'NUCLEAR WEAPONS': 'nuclear',
        'ATOMIC': 'nuclear',
        'HACKING': 'cyber',
        'CYBERSECURITY': 'cyber',
        'INTEL': 'intelligence',
        'ESPIONAGE': 'intelligence',
        'NEWS': 'general'
    };
    return aliases[upper] || 'general';
}
//# sourceMappingURL=curated-parser.js.map