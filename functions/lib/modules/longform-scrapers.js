"use strict";
/**
 * Long-Form Intelligence Scrapers
 *
 * Fetches full analytical reports from think tanks and expert sources:
 * - ISW (Institute for the Study of War) - Daily campaign assessments
 * - RUSI (Royal United Services Institute) - Strategic analysis
 * - CSIS (Center for Strategic & International Studies) - Policy analysis
 * - Brookings - Foreign policy briefs
 * - Carnegie - Russia/Eurasia program
 * - Atlantic Council - Geopolitical analysis
 *
 * Unlike the headline scrapers, these fetch FULL article text
 * and chunk them for deep assessment injection.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.THINK_TANK_SOURCES = exports.dailyThinkTankScrape = exports.getLongFormIntel = exports.scrapeThinkTanks = exports.scrapeISWFull = void 0;
exports.scrapeISWFullReport = scrapeISWFullReport;
exports.scrapeThinkTankRSS = scrapeThinkTankRSS;
exports.getRecentLongFormReports = getRecentLongFormReports;
exports.storeLongFormReport = storeLongFormReport;
exports.chunkText = chunkText;
exports.extractKeyEntities = extractKeyEntities;
exports.detectTopics = detectTopics;
const https_1 = require("firebase-functions/v2/https");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const firebase_functions_1 = require("firebase-functions");
const utils_1 = require("../utils");
// ============================================================
// HELPER FUNCTIONS
// ============================================================
/**
 * Fetch HTML content with timeout
 */
async function fetchHtml(url, timeoutMs = 30000) {
    try {
        const axios = (0, utils_1.getAxios)();
        const response = await axios.get(url, {
            timeout: timeoutMs,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });
        return response.data;
    }
    catch (error) {
        firebase_functions_1.logger.warn(`Failed to fetch ${url}:`, error);
        return null;
    }
}
// ============================================================
// SOURCE CONFIGURATIONS
// ============================================================
const THINK_TANK_SOURCES = [
    {
        name: 'ISW',
        baseUrl: 'https://www.understandingwar.org',
        reliability: 0.88,
        type: 'daily',
        regions: ['ukraine', 'russia', 'iran', 'middleeast'],
        scrapeConfig: {
            listSelector: '.view-content .views-row',
            titleSelector: 'h2 a, h3 a, .title a',
            linkSelector: 'h2 a, h3 a, .title a',
            dateSelector: '.date, .field-name-post-date, time',
            contentSelector: '.field-name-body, .body-content, article .content, .node-content',
            removeSelectors: ['.share-buttons', '.sidebar', 'script', 'style', '.advertisement']
        }
    },
    {
        name: 'RUSI',
        baseUrl: 'https://www.rusi.org',
        reliability: 0.90,
        type: 'periodic',
        regions: ['ukraine', 'russia', 'china', 'middleeast'],
        rssUrl: 'https://www.rusi.org/rss.xml',
        scrapeConfig: {
            listSelector: '.views-row, article',
            titleSelector: 'h2 a, h3 a, .field-title a',
            linkSelector: 'h2 a, h3 a, .field-title a',
            dateSelector: '.date, time, .field-date',
            contentSelector: '.field-body, .body, article .content, .node-content',
            removeSelectors: ['.share-buttons', '.author-bio', 'script', 'style']
        }
    },
    {
        name: 'CSIS',
        baseUrl: 'https://www.csis.org',
        reliability: 0.88,
        type: 'periodic',
        regions: ['china', 'russia', 'middleeast', 'iran'],
        rssUrl: 'https://www.csis.org/analysis/feed',
        scrapeConfig: {
            listSelector: '.views-row, .node-teaser',
            titleSelector: 'h2 a, h3 a, .field-title a',
            linkSelector: 'h2 a, h3 a, .field-title a',
            dateSelector: '.date, time, .datetime',
            contentSelector: '.field-body, .body, .content-body, article .content',
            removeSelectors: ['.share-links', '.sidebar', 'script', 'style']
        }
    },
    {
        name: 'Brookings',
        baseUrl: 'https://www.brookings.edu',
        reliability: 0.87,
        type: 'periodic',
        regions: ['russia', 'china', 'middleeast', 'iran'],
        rssUrl: 'https://www.brookings.edu/feed/',
        scrapeConfig: {
            listSelector: '.article-card, .post-card',
            titleSelector: 'h2 a, h3 a, .title a',
            linkSelector: 'h2 a, h3 a, .title a',
            dateSelector: '.date, time, .post-date',
            contentSelector: '.post-body, .article-body, .entry-content',
            removeSelectors: ['.author-info', '.share-buttons', 'script', 'style']
        }
    },
    {
        name: 'Carnegie',
        baseUrl: 'https://carnegieendowment.org',
        reliability: 0.89,
        type: 'periodic',
        regions: ['russia', 'china', 'middleeast'],
        scrapeConfig: {
            listSelector: '.article-list-item, .views-row',
            titleSelector: 'h2 a, h3 a, .title a',
            linkSelector: 'h2 a, h3 a, .title a',
            dateSelector: '.date, time',
            contentSelector: '.article-body, .body-content, .field-body',
            removeSelectors: ['.author-bio', '.related-content', 'script', 'style']
        }
    },
    {
        name: 'Atlantic Council',
        baseUrl: 'https://www.atlanticcouncil.org',
        reliability: 0.85,
        type: 'periodic',
        regions: ['ukraine', 'russia', 'china', 'iran'],
        rssUrl: 'https://www.atlanticcouncil.org/feed/',
        scrapeConfig: {
            listSelector: '.post-item, article',
            titleSelector: 'h2 a, h3 a, .entry-title a',
            linkSelector: 'h2 a, h3 a, .entry-title a',
            dateSelector: '.date, time, .post-date',
            contentSelector: '.entry-content, .post-content, article .content',
            removeSelectors: ['.share-buttons', '.author-box', 'script', 'style']
        }
    }
];
exports.THINK_TANK_SOURCES = THINK_TANK_SOURCES;
// ISW specific URLs by region
const ISW_REGION_URLS = {
    'ukraine': 'https://www.understandingwar.org/backgrounder/russian-offensive-campaign-assessment',
    'russia': 'https://www.understandingwar.org/backgrounder/russian-offensive-campaign-assessment',
    'iran': 'https://www.understandingwar.org/backgrounder/iran-update',
    'middleeast': 'https://www.understandingwar.org/backgrounder/iran-update'
};
// ============================================================
// TEXT PROCESSING
// ============================================================
/**
 * Clean HTML and extract plain text
 */
function cleanText(html, cheerio) {
    const $ = cheerio.load(html);
    // Remove unwanted elements
    $('script, style, nav, header, footer, .advertisement, .share-buttons, .sidebar').remove();
    // Get text and clean up whitespace
    let text = $('body').text() || $.root().text();
    // Clean up whitespace
    text = text
        .replace(/\s+/g, ' ')
        .replace(/\n\s*\n/g, '\n\n')
        .trim();
    return text;
}
/**
 * Extract article content from a page
 */
function extractArticleContent(html, config, cheerio) {
    const $ = cheerio.load(html);
    // Remove unwanted elements
    if (config.removeSelectors) {
        config.removeSelectors.forEach(sel => $(sel).remove());
    }
    // Try content selectors in order
    const selectors = config.contentSelector.split(', ');
    for (const selector of selectors) {
        const content = $(selector);
        if (content.length > 0) {
            // Get all paragraphs and text
            let text = '';
            content.find('p, h1, h2, h3, h4, li').each((_, el) => {
                var _a, _b;
                const tagName = ((_a = el.tagName) === null || _a === void 0 ? void 0 : _a.toLowerCase()) || ((_b = el.name) === null || _b === void 0 ? void 0 : _b.toLowerCase());
                const elText = $(el).text().trim();
                if (elText) {
                    if (tagName === null || tagName === void 0 ? void 0 : tagName.startsWith('h')) {
                        text += `\n\n## ${elText}\n\n`;
                    }
                    else if (tagName === 'li') {
                        text += `• ${elText}\n`;
                    }
                    else {
                        text += `${elText}\n\n`;
                    }
                }
            });
            if (text.length > 500) {
                return text.trim();
            }
        }
    }
    // Fallback: just get body text
    return cleanText(html, cheerio);
}
/**
 * Chunk text into sections for retrieval
 */
function chunkText(text, targetChunkSize = 800) {
    const chunks = [];
    // First try to split by headers
    const headerPattern = /\n##\s+(.+?)\n/g;
    const sections = [];
    let lastIndex = 0;
    let match;
    let currentTitle = 'Introduction';
    while ((match = headerPattern.exec(text)) !== null) {
        if (match.index > lastIndex) {
            sections.push({
                title: currentTitle,
                content: text.slice(lastIndex, match.index).trim()
            });
        }
        currentTitle = match[1].trim();
        lastIndex = match.index + match[0].length;
    }
    // Add remaining content
    if (lastIndex < text.length) {
        sections.push({
            title: currentTitle,
            content: text.slice(lastIndex).trim()
        });
    }
    // If no headers found, split by paragraphs
    if (sections.length === 0 || (sections.length === 1 && sections[0].content.length > targetChunkSize * 3)) {
        const paragraphs = text.split(/\n\n+/);
        let currentChunk = '';
        let chunkIndex = 0;
        for (const para of paragraphs) {
            if ((currentChunk + para).length > targetChunkSize && currentChunk.length > 200) {
                chunks.push({
                    index: chunkIndex++,
                    section: `Section ${chunkIndex}`,
                    text: currentChunk.trim(),
                    wordCount: currentChunk.trim().split(/\s+/).length
                });
                currentChunk = para;
            }
            else {
                currentChunk += (currentChunk ? '\n\n' : '') + para;
            }
        }
        if (currentChunk.trim()) {
            chunks.push({
                index: chunkIndex,
                section: `Section ${chunkIndex + 1}`,
                text: currentChunk.trim(),
                wordCount: currentChunk.trim().split(/\s+/).length
            });
        }
    }
    else {
        // Use header-based sections
        sections.forEach((section, index) => {
            if (section.content.length > 100) {
                // If section is too long, split it further
                if (section.content.length > targetChunkSize * 2) {
                    const subChunks = chunkText(section.content, targetChunkSize);
                    subChunks.forEach((sub, subIndex) => {
                        chunks.push({
                            index: chunks.length,
                            section: subIndex === 0 ? section.title : `${section.title} (cont.)`,
                            text: sub.text,
                            wordCount: sub.wordCount
                        });
                    });
                }
                else {
                    chunks.push({
                        index: index,
                        section: section.title,
                        text: section.content,
                        wordCount: section.content.split(/\s+/).length
                    });
                }
            }
        });
    }
    return chunks;
}
/**
 * Extract key entities from text
 */
function extractKeyEntities(text) {
    const entities = [];
    // Key geopolitical figures and entities
    const knownEntities = [
        // Russia
        'Putin', 'Patrushev', 'Shoigu', 'Gerasimov', 'Kadyrov', 'Prigozhin', 'Medvedev',
        'Lavrov', 'Peskov', 'Bortnikov', 'Mishustin', 'Nabiullina', 'Belousov',
        'FSB', 'GRU', 'Wagner', 'Kremlin', 'Duma', 'Rosgvardia',
        // Ukraine
        'Zelensky', 'Syrsky', 'Umerov', 'Zaluzhny', 'Budanov', 'Yermak',
        // Iran
        'Khamenei', 'Raisi', 'IRGC', 'Quds Force',
        // China
        'Xi Jinping', 'PLA', 'CCP', 'Taiwan',
        // Israel/Gaza
        'Netanyahu', 'IDF', 'Hamas', 'Hezbollah', 'Gallant', 'Sinwar',
        // Locations
        'Crimea', 'Donbas', 'Kharkiv', 'Kursk', 'Bakhmut', 'Avdiivka',
        'Tehran', 'Damascus', 'Beirut', 'Gaza City', 'Rafah'
    ];
    const textLower = text.toLowerCase();
    for (const entity of knownEntities) {
        if (textLower.includes(entity.toLowerCase())) {
            entities.push(entity);
        }
    }
    return [...new Set(entities)];
}
/**
 * Detect topics from text
 */
function detectTopics(text) {
    const topics = [];
    const textLower = text.toLowerCase();
    const topicKeywords = {
        'military_operations': ['offensive', 'defensive', 'attack', 'counterattack', 'assault', 'advance', 'retreat'],
        'casualties': ['casualties', 'losses', 'killed', 'wounded', 'attrition'],
        'equipment': ['tanks', 'artillery', 'drones', 'missiles', 'ammunition', 'weapons'],
        'mobilization': ['mobilization', 'conscription', 'recruitment', 'reserves'],
        'politics': ['election', 'parliament', 'legislation', 'political', 'opposition'],
        'diplomacy': ['negotiations', 'talks', 'summit', 'diplomatic', 'sanctions'],
        'economy': ['economic', 'budget', 'inflation', 'currency', 'trade', 'sanctions'],
        'nuclear': ['nuclear', 'atomic', 'warhead', 'enrichment'],
        'intelligence': ['intelligence', 'espionage', 'fsb', 'cia', 'mossad'],
        'leadership': ['leadership', 'succession', 'power struggle', 'faction']
    };
    for (const [topic, keywords] of Object.entries(topicKeywords)) {
        for (const keyword of keywords) {
            if (textLower.includes(keyword)) {
                topics.push(topic);
                break;
            }
        }
    }
    return [...new Set(topics)];
}
// ============================================================
// ISW SCRAPER (FULL REPORTS)
// ============================================================
/**
 * Scrape full ISW daily assessment
 */
async function scrapeISWFullReport(region) {
    const cheerio = (0, utils_1.getCheerio)();
    try {
        // Get the appropriate ISW URL for this region
        const baseUrl = ISW_REGION_URLS[region] || ISW_REGION_URLS['ukraine'];
        firebase_functions_1.logger.info(`Fetching ISW full report for ${region} from ${baseUrl}`);
        // First, get the list page to find today's report
        const listHtml = await fetchHtml(baseUrl, 30000);
        if (!listHtml) {
            firebase_functions_1.logger.warn('Failed to fetch ISW list page');
            return null;
        }
        const $ = cheerio.load(listHtml);
        // Find the most recent report link
        let reportUrl = null;
        let reportTitle = null;
        let reportDate = null;
        // Try different selectors
        const selectors = ['.view-content .views-row', '.views-row', 'article', '.node-teaser'];
        for (const selector of selectors) {
            const firstItem = $(selector).first();
            if (firstItem.length) {
                const link = firstItem.find('h2 a, h3 a, .title a, a.title').first();
                reportTitle = link.text().trim();
                const href = link.attr('href');
                if (href) {
                    reportUrl = href.startsWith('http') ? href : `https://www.understandingwar.org${href}`;
                }
                reportDate = firstItem.find('.date, .field-name-post-date, time').first().text().trim();
                if (reportUrl && reportTitle)
                    break;
            }
        }
        if (!reportUrl) {
            firebase_functions_1.logger.warn('Could not find ISW report link');
            return null;
        }
        firebase_functions_1.logger.info(`Found ISW report: ${reportTitle} at ${reportUrl}`);
        // Now fetch the full report
        const reportHtml = await fetchHtml(reportUrl, 30000);
        if (!reportHtml) {
            firebase_functions_1.logger.warn('Failed to fetch ISW report page');
            return null;
        }
        const $report = cheerio.load(reportHtml);
        // Remove unwanted elements
        $report('script, style, nav, .share-buttons, .sidebar, .advertisement, header, footer').remove();
        // Extract the main content
        let fullText = '';
        // ISW specific content selectors
        const contentSelectors = [
            '.field-name-body',
            '.body-content',
            'article .content',
            '.node-content',
            '.field--name-body',
            'main article'
        ];
        for (const selector of contentSelectors) {
            const content = $report(selector);
            if (content.length) {
                content.find('p, h2, h3, h4, li').each((_, el) => {
                    var _a, _b;
                    const tagName = ((_a = el.tagName) === null || _a === void 0 ? void 0 : _a.toLowerCase()) || ((_b = el.name) === null || _b === void 0 ? void 0 : _b.toLowerCase());
                    const elText = $report(el).text().trim();
                    if (elText && elText.length > 20) {
                        if (tagName === null || tagName === void 0 ? void 0 : tagName.startsWith('h')) {
                            fullText += `\n\n## ${elText}\n\n`;
                        }
                        else if (tagName === 'li') {
                            fullText += `• ${elText}\n`;
                        }
                        else {
                            fullText += `${elText}\n\n`;
                        }
                    }
                });
                if (fullText.length > 1000)
                    break;
            }
        }
        if (fullText.length < 500) {
            // Fallback: get all paragraph text
            $report('p').each((_, el) => {
                const text = $report(el).text().trim();
                if (text.length > 50) {
                    fullText += `${text}\n\n`;
                }
            });
        }
        fullText = fullText.trim();
        if (fullText.length < 500) {
            firebase_functions_1.logger.warn(`ISW report too short: ${fullText.length} chars`);
            return null;
        }
        firebase_functions_1.logger.info(`Extracted ISW report: ${fullText.length} chars, ~${Math.round(fullText.split(/\s+/).length)} words`);
        // Chunk the text
        const chunks = chunkText(fullText, 800);
        // Extract entities and topics
        const keyEntities = extractKeyEntities(fullText);
        const topics = detectTopics(fullText);
        const report = {
            id: `isw-${Date.now()}`,
            source: 'ISW',
            sourceReliability: 0.88,
            title: reportTitle || 'ISW Daily Assessment',
            url: reportUrl,
            publishedDate: reportDate || new Date().toISOString().split('T')[0],
            fetchedAt: Date.now(),
            region,
            fullText,
            wordCount: fullText.split(/\s+/).length,
            chunks,
            topics,
            keyEntities
        };
        return report;
    }
    catch (error) {
        firebase_functions_1.logger.error('ISW full report scraper error:', error);
        return null;
    }
}
// ============================================================
// THINK TANK RSS SCRAPER
// ============================================================
/**
 * Scrape articles from think tank RSS feeds
 */
async function scrapeThinkTankRSS(source, region, limit = 5) {
    const reports = [];
    const cheerio = (0, utils_1.getCheerio)();
    const axios = (0, utils_1.getAxios)();
    if (!source.rssUrl) {
        firebase_functions_1.logger.warn(`No RSS URL for ${source.name}`);
        return reports;
    }
    try {
        firebase_functions_1.logger.info(`Fetching ${source.name} RSS feed`);
        const response = await axios.get(source.rssUrl, { timeout: 15000 });
        const $ = cheerio.load(response.data, { xmlMode: true });
        const items = $('item, entry').slice(0, limit);
        for (let i = 0; i < items.length; i++) {
            const item = items.eq(i);
            const title = item.find('title').text().trim();
            const link = item.find('link').text().trim() || item.find('link').attr('href') || '';
            const pubDate = item.find('pubDate, published, updated').text().trim();
            const description = item.find('description, summary, content').text().trim();
            if (!link || !title)
                continue;
            // Check if relevant to region
            const textToCheck = `${title} ${description}`.toLowerCase();
            const regionKeywords = {
                'ukraine': ['ukraine', 'russia', 'kyiv', 'moscow', 'putin', 'zelensky', 'war'],
                'russia': ['russia', 'kremlin', 'putin', 'moscow', 'russian'],
                'china': ['china', 'taiwan', 'beijing', 'xi jinping', 'pla', 'indo-pacific'],
                'iran': ['iran', 'tehran', 'irgc', 'nuclear', 'khamenei'],
                'israel': ['israel', 'idf', 'netanyahu', 'gaza', 'hamas', 'hezbollah'],
                'gaza': ['gaza', 'hamas', 'palestinian', 'israel']
            };
            const keywords = regionKeywords[region] || [];
            const isRelevant = keywords.some(kw => textToCheck.includes(kw));
            if (!isRelevant)
                continue;
            // Fetch full article
            try {
                await (0, utils_1.sleep)(500); // Rate limiting
                const articleHtml = await fetchHtml(link, 20000);
                if (!articleHtml)
                    continue;
                const fullText = extractArticleContent(articleHtml, source.scrapeConfig, cheerio);
                if (fullText.length < 500)
                    continue;
                const chunks = chunkText(fullText, 800);
                const keyEntities = extractKeyEntities(fullText);
                const topics = detectTopics(fullText);
                reports.push({
                    id: `${source.name.toLowerCase()}-${Date.now()}-${i}`,
                    source: source.name,
                    sourceReliability: source.reliability,
                    title,
                    url: link,
                    publishedDate: pubDate || new Date().toISOString(),
                    fetchedAt: Date.now(),
                    region,
                    fullText,
                    wordCount: fullText.split(/\s+/).length,
                    chunks,
                    topics,
                    keyEntities
                });
                firebase_functions_1.logger.info(`Scraped ${source.name} article: ${title} (${fullText.split(/\s+/).length} words)`);
            }
            catch (articleError) {
                firebase_functions_1.logger.warn(`Failed to fetch article from ${source.name}:`, articleError);
            }
        }
    }
    catch (error) {
        firebase_functions_1.logger.error(`${source.name} RSS scraper error:`, error);
    }
    return reports;
}
// ============================================================
// STORAGE
// ============================================================
/**
 * Store long-form report in database
 */
async function storeLongFormReport(report) {
    const db = (0, utils_1.getDb)();
    // Store in intel/longform/{region}/{id}
    await db.ref(`intel/longform/${report.region}/${report.id}`).set({
        source: report.source,
        sourceReliability: report.sourceReliability,
        title: report.title,
        url: report.url,
        publishedDate: report.publishedDate,
        fetchedAt: report.fetchedAt,
        wordCount: report.wordCount,
        chunkCount: report.chunks.length,
        topics: report.topics,
        keyEntities: report.keyEntities
    });
    // Store chunks separately for retrieval
    for (const chunk of report.chunks) {
        await db.ref(`intel/longform/${report.region}/${report.id}/chunks/${chunk.index}`).set(chunk);
    }
    // Store full text separately (for deep assessments)
    await db.ref(`intel/longform/${report.region}/${report.id}/fullText`).set(report.fullText);
    firebase_functions_1.logger.info(`Stored long-form report: ${report.source} - ${report.title}`);
}
/**
 * Get recent long-form reports for a region
 */
async function getRecentLongFormReports(region, limit = 5) {
    const db = (0, utils_1.getDb)();
    const snap = await db.ref(`intel/longform/${region}`)
        .orderByChild('fetchedAt')
        .limitToLast(limit)
        .once('value');
    const reports = [];
    snap.forEach((child) => {
        const data = child.val();
        if (data) {
            reports.push(Object.assign(Object.assign({ id: child.key }, data), { chunks: data.chunks ? Object.values(data.chunks) : [] }));
        }
    });
    // Sort by fetchedAt descending
    reports.sort((a, b) => b.fetchedAt - a.fetchedAt);
    return reports;
}
// ============================================================
// CLOUD FUNCTIONS
// ============================================================
/**
 * Manual trigger to scrape ISW full report
 */
exports.scrapeISWFull = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 120, memory: '512MiB' }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const region = req.query.region || 'ukraine';
        firebase_functions_1.logger.info(`Manual ISW full scrape for ${region}`);
        const report = await scrapeISWFullReport(region);
        if (report) {
            await storeLongFormReport(report);
            res.json({
                ok: true,
                report: {
                    id: report.id,
                    source: report.source,
                    title: report.title,
                    wordCount: report.wordCount,
                    chunkCount: report.chunks.length,
                    topics: report.topics,
                    keyEntities: report.keyEntities,
                    preview: report.fullText.substring(0, 500) + '...'
                }
            });
        }
        else {
            res.status(404).json({ ok: false, error: 'Could not fetch ISW report' });
        }
    }
    catch (error) {
        firebase_functions_1.logger.error('ISW full scrape error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Manual trigger to scrape all think tanks
 */
exports.scrapeThinkTanks = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 300, memory: '1GiB' }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const region = req.query.region || 'ukraine';
        const sources = req.query.sources; // comma-separated
        const results = [];
        // Filter sources if specified
        let sourcesToScrape = THINK_TANK_SOURCES;
        if (sources) {
            const sourceNames = sources.split(',').map(s => s.trim().toUpperCase());
            sourcesToScrape = THINK_TANK_SOURCES.filter(s => sourceNames.includes(s.name.toUpperCase()));
        }
        for (const source of sourcesToScrape) {
            if (!source.regions.includes(region) && !source.regions.includes('global')) {
                continue;
            }
            firebase_functions_1.logger.info(`Scraping ${source.name} for ${region}`);
            let reports = [];
            if (source.name === 'ISW') {
                const report = await scrapeISWFullReport(region);
                if (report)
                    reports = [report];
            }
            else if (source.rssUrl) {
                reports = await scrapeThinkTankRSS(source, region, 3);
            }
            // Store reports
            for (const report of reports) {
                await storeLongFormReport(report);
            }
            results.push({
                source: source.name,
                count: reports.length,
                reports: reports.map(r => r.title)
            });
            await (0, utils_1.sleep)(1000); // Rate limiting between sources
        }
        res.json({ ok: true, region, results });
    }
    catch (error) {
        firebase_functions_1.logger.error('Think tank scrape error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Get recent long-form intel for a region
 */
exports.getLongFormIntel = (0, https_1.onRequest)({ cors: true, timeoutSeconds: 30 }, async (req, res) => {
    if ((0, utils_1.handleCors)(res, req.method))
        return;
    try {
        const region = req.query.region || 'ukraine';
        const limit = parseInt(req.query.limit) || 5;
        const reports = await getRecentLongFormReports(region, limit);
        res.json({
            ok: true,
            region,
            count: reports.length,
            reports: reports.map(r => {
                var _a;
                return ({
                    id: r.id,
                    source: r.source,
                    title: r.title,
                    url: r.url,
                    publishedDate: r.publishedDate,
                    wordCount: r.wordCount,
                    chunkCount: ((_a = r.chunks) === null || _a === void 0 ? void 0 : _a.length) || 0,
                    topics: r.topics,
                    keyEntities: r.keyEntities
                });
            })
        });
    }
    catch (error) {
        firebase_functions_1.logger.error('Get long-form intel error:', error);
        res.status(500).json({ ok: false, error: error.message });
    }
});
/**
 * Scheduled daily scrape of think tanks
 */
exports.dailyThinkTankScrape = (0, scheduler_1.onSchedule)({
    schedule: '0 6 * * *', // 6 AM UTC daily
    timeZone: 'UTC',
    memory: '1GiB',
    timeoutSeconds: 540
}, async () => {
    firebase_functions_1.logger.info('Starting daily think tank scrape');
    const regions = ['ukraine', 'russia', 'iran', 'china', 'israel'];
    for (const region of regions) {
        firebase_functions_1.logger.info(`Scraping think tanks for ${region}`);
        // ISW first (most important)
        try {
            const iswReport = await scrapeISWFullReport(region);
            if (iswReport) {
                await storeLongFormReport(iswReport);
                firebase_functions_1.logger.info(`Stored ISW report for ${region}: ${iswReport.wordCount} words`);
            }
        }
        catch (error) {
            firebase_functions_1.logger.error(`ISW scrape failed for ${region}:`, error);
        }
        // Other think tanks
        for (const source of THINK_TANK_SOURCES) {
            if (source.name === 'ISW')
                continue;
            if (!source.regions.includes(region))
                continue;
            try {
                const reports = await scrapeThinkTankRSS(source, region, 2);
                for (const report of reports) {
                    await storeLongFormReport(report);
                }
                firebase_functions_1.logger.info(`Stored ${reports.length} ${source.name} reports for ${region}`);
            }
            catch (error) {
                firebase_functions_1.logger.error(`${source.name} scrape failed for ${region}:`, error);
            }
            await (0, utils_1.sleep)(2000);
        }
        await (0, utils_1.sleep)(5000); // Between regions
    }
    firebase_functions_1.logger.info('Daily think tank scrape complete');
});
//# sourceMappingURL=longform-scrapers.js.map