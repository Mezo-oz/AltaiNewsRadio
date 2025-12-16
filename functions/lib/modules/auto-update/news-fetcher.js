"use strict";
/**
 * News Fetching and Event Extraction
 * Monitors multiple sources for world events that may require data updates
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchNewsAPI = fetchNewsAPI;
exports.fetchGDELT = fetchGDELT;
exports.fetchBingNews = fetchBingNews;
exports.classifyEventType = classifyEventType;
exports.filterSignificantNews = filterSignificantNews;
exports.deduplicateNews = deduplicateNews;
exports.fetchAllNews = fetchAllNews;
exports.isTrustedSource = isTrustedSource;
exports.filterTrustedSources = filterTrustedSources;
exports.countTrustedSources = countTrustedSources;
const node_fetch_1 = __importDefault(require("node-fetch"));
// ============================================================================
// REGION-SPECIFIC SEARCH TERMS
// ============================================================================
const REGION_SEARCH_TERMS = {
    'russia': [
        'Putin', 'Kremlin', 'Russian government', 'Russian military',
        'Shoigu', 'Gerasimov', 'Russian defense', 'Russian foreign minister'
    ],
    'ukraine': [
        'Zelensky', 'Ukraine government', 'Ukrainian military', 'Syrskyi',
        'Ukraine war', 'Kyiv government', 'Ukrainian defense'
    ],
    'china': [
        'Xi Jinping', 'Chinese government', 'CCP', 'PLA', 'Beijing government',
        'Chinese military', 'Li Qiang', 'Politburo'
    ],
    'taiwan': [
        'Taiwan government', 'Taipei', 'Taiwan military', 'Taiwan president',
        'Cross-strait', 'Taiwan defense'
    ],
    'iran': [
        'Khamenei', 'Iranian government', 'IRGC', 'Tehran', 'Iranian military',
        'Iran nuclear', 'Quds Force'
    ],
    'israel': [
        'Netanyahu', 'Israeli government', 'IDF', 'Israel defense',
        'Israeli military', 'Knesset', 'Israeli cabinet'
    ],
    'gaza': [
        'Hamas', 'Gaza', 'Sinwar', 'Palestinian', 'Gaza war', 'Gaza ceasefire'
    ],
    'yemen': [
        'Houthi', 'Yemen', 'Ansar Allah', 'Red Sea', 'Yemen war',
        'Saudi Yemen', 'Abdul-Malik al-Houthi'
    ],
    'venezuela': [
        'Maduro', 'Venezuela', 'Caracas', 'Venezuelan government',
        'Venezuela election', 'PSUV'
    ],
    'indiapak': [
        'India Pakistan', 'Kashmir', 'Modi Pakistan', 'Pakistan India',
        'Line of Control', 'India military', 'Pakistan military', 'COAS Pakistan'
    ],
    'thailand_cambodia': [
        'Thailand Cambodia', 'Thai Cambodian', 'Preah Vihear', 'Bangkok Phnom Penh',
        'Thai border', 'Cambodia border', 'Hun Manet', 'Anutin'
    ],
};
// Event type keywords for classification
const EVENT_TYPE_KEYWORDS = {
    'leader_change': ['appointed', 'elected', 'resigned', 'replaced', 'new president', 'new prime minister', 'sworn in', 'takes office'],
    'death': ['died', 'death', 'killed', 'assassinated', 'passed away', 'obituary'],
    'election': ['election', 'voted', 'ballot', 'polls', 'electoral'],
    'coup': ['coup', 'military takeover', 'seized power', 'overthrow'],
    'war': ['war', 'invasion', 'offensive', 'attack', 'military operation', 'bombing', 'airstrike'],
    'ceasefire': ['ceasefire', 'truce', 'peace deal', 'armistice', 'peace agreement', 'peace talks'],
    'treaty': ['treaty', 'agreement signed', 'pact', 'accord'],
    'sanctions': ['sanctions', 'embargo', 'economic restrictions'],
    'military_action': ['strike', 'raid', 'military operation', 'troops deployed', 'missile'],
    'political_crisis': ['crisis', 'protests', 'unrest', 'demonstrations', 'political turmoil'],
    'economic_crisis': ['economic crisis', 'currency collapse', 'default', 'inflation spike', 'economic emergency'],
    'territorial_change': ['captured', 'annexed', 'territory', 'border change', 'occupation'],
    'organization_change': ['new leader', 'commander', 'chief', 'appointed head'],
};
// ============================================================================
// NEWS FETCHING
// ============================================================================
/**
 * Fetch news from NewsAPI (requires API key)
 */
async function fetchNewsAPI(region, apiKey, hours = 24) {
    const terms = REGION_SEARCH_TERMS[region] || [region];
    const query = terms.slice(0, 3).join(' OR ');
    const fromDate = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
    try {
        const response = await (0, node_fetch_1.default)(`https://newsapi.org/v2/everything?` +
            `q=${encodeURIComponent(query)}&` +
            `from=${fromDate}&` +
            `sortBy=relevancy&` +
            `language=en&` +
            `apiKey=${apiKey}`);
        const data = await response.json();
        if (data.status !== 'ok') {
            console.error('NewsAPI error:', data);
            return [];
        }
        return data.articles.map((article) => {
            var _a;
            return ({
                title: article.title,
                description: article.description || '',
                source: ((_a = article.source) === null || _a === void 0 ? void 0 : _a.name) || 'Unknown',
                url: article.url,
                publishedAt: article.publishedAt,
            });
        });
    }
    catch (error) {
        console.error('Error fetching from NewsAPI:', error);
        return [];
    }
}
/**
 * Fetch news from GDELT (free, no API key required)
 */
async function fetchGDELT(region, hours = 24) {
    const terms = REGION_SEARCH_TERMS[region] || [region];
    const query = terms[0]; // GDELT works best with single terms
    try {
        const response = await (0, node_fetch_1.default)(`https://api.gdeltproject.org/api/v2/doc/doc?` +
            `query=${encodeURIComponent(query)}&` +
            `mode=artlist&` +
            `maxrecords=50&` +
            `format=json&` +
            `timespan=${hours}h`);
        const data = await response.json();
        if (!data.articles) {
            return [];
        }
        return data.articles.map((article) => ({
            title: article.title,
            description: article.seendate || '',
            source: article.domain || 'Unknown',
            url: article.url,
            publishedAt: article.seendate,
        }));
    }
    catch (error) {
        console.error('Error fetching from GDELT:', error);
        return [];
    }
}
/**
 * Fetch news from Bing News API (requires API key)
 */
async function fetchBingNews(region, apiKey, count = 30) {
    const terms = REGION_SEARCH_TERMS[region] || [region];
    const query = terms.slice(0, 2).join(' ');
    try {
        const response = await (0, node_fetch_1.default)(`https://api.bing.microsoft.com/v7.0/news/search?` +
            `q=${encodeURIComponent(query)}&` +
            `count=${count}&` +
            `freshness=Day`, {
            headers: {
                'Ocp-Apim-Subscription-Key': apiKey,
            },
        });
        const data = await response.json();
        if (!data.value) {
            return [];
        }
        return data.value.map((article) => {
            var _a, _b;
            return ({
                title: article.name,
                description: article.description || '',
                source: ((_b = (_a = article.provider) === null || _a === void 0 ? void 0 : _a[0]) === null || _b === void 0 ? void 0 : _b.name) || 'Unknown',
                url: article.url,
                publishedAt: article.datePublished,
            });
        });
    }
    catch (error) {
        console.error('Error fetching from Bing News:', error);
        return [];
    }
}
// ============================================================================
// EVENT CLASSIFICATION
// ============================================================================
/**
 * Classify what type of event a news item represents
 */
function classifyEventType(title, description) {
    const text = `${title} ${description}`.toLowerCase();
    for (const [eventType, keywords] of Object.entries(EVENT_TYPE_KEYWORDS)) {
        for (const keyword of keywords) {
            if (text.includes(keyword.toLowerCase())) {
                return eventType;
            }
        }
    }
    return 'other';
}
/**
 * Filter news items that are likely to require data updates
 */
function filterSignificantNews(news) {
    const significantTypes = [
        'leader_change', 'death', 'election', 'coup', 'war', 'ceasefire',
        'treaty', 'military_action', 'territorial_change', 'organization_change'
    ];
    return news.filter(item => {
        const eventType = classifyEventType(item.title, item.description);
        return significantTypes.includes(eventType);
    });
}
/**
 * Deduplicate news items by similarity
 */
function deduplicateNews(news) {
    const seen = new Set();
    const unique = [];
    for (const item of news) {
        // Create a simplified key from title words
        const key = item.title
            .toLowerCase()
            .split(/\s+/)
            .slice(0, 5)
            .sort()
            .join('_');
        if (!seen.has(key)) {
            seen.add(key);
            unique.push(item);
        }
    }
    return unique;
}
// ============================================================================
// AGGREGATED FETCH
// ============================================================================
/**
 * Fetch news from all available sources for a region
 */
async function fetchAllNews(region, config) {
    const hours = config.hours || 24;
    const allNews = [];
    // Always try GDELT (free)
    const gdeltNews = await fetchGDELT(region, hours);
    allNews.push(...gdeltNews);
    // Try NewsAPI if key provided
    if (config.newsApiKey) {
        const newsApiNews = await fetchNewsAPI(region, config.newsApiKey, hours);
        allNews.push(...newsApiNews);
    }
    // Try Bing if key provided
    if (config.bingApiKey) {
        const bingNews = await fetchBingNews(region, config.bingApiKey);
        allNews.push(...bingNews);
    }
    // Deduplicate and filter
    const unique = deduplicateNews(allNews);
    const significant = filterSignificantNews(unique);
    console.log(`Fetched ${allNews.length} total, ${unique.length} unique, ${significant.length} significant news items for ${region}`);
    return significant;
}
// ============================================================================
// TRUSTED SOURCES
// ============================================================================
const TRUSTED_SOURCES = [
    'reuters.com',
    'apnews.com',
    'bbc.com',
    'bbc.co.uk',
    'aljazeera.com',
    'theguardian.com',
    'nytimes.com',
    'washingtonpost.com',
    'ft.com',
    'economist.com',
    'foreignaffairs.com',
    'state.gov',
    'gov.uk',
    'un.org',
    'nato.int',
    'understandingwar.org',
    'crisisgroup.org',
];
/**
 * Check if a source is trusted
 */
function isTrustedSource(url) {
    const domain = new URL(url).hostname.replace('www.', '');
    return TRUSTED_SOURCES.some(trusted => domain.includes(trusted));
}
/**
 * Filter news to only trusted sources
 */
function filterTrustedSources(news) {
    return news.filter(item => isTrustedSource(item.url));
}
/**
 * Count trusted sources for an event
 */
function countTrustedSources(news, eventKeywords) {
    const relevantNews = news.filter(item => {
        const text = `${item.title} ${item.description}`.toLowerCase();
        return eventKeywords.some(kw => text.includes(kw.toLowerCase()));
    });
    const trustedNews = relevantNews.filter(item => isTrustedSource(item.url));
    return new Set(trustedNews.map(n => new URL(n.url).hostname)).size;
}
//# sourceMappingURL=news-fetcher.js.map