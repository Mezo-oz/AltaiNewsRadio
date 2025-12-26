"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchRSSFeed = fetchRSSFeed;
const context_1 = require("../context");
async function fetchRSSFeed(rssUrl) {
    var _a, _b, _c;
    const axios = (0, context_1.getAxios)();
    const items = [];
    try {
        const response = await axios.get(rssUrl, {
            timeout: 15000,
            headers: {
                'Accept': 'application/rss+xml, application/xml, text/xml',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept-Language': 'en-US,en;q=0.5'
            }
        });
        const xml = response.data;
        // Parse RSS items
        const itemMatches = xml.match(/<item[^>]*>[\s\S]*?<\/item>/gi) || [];
        for (const itemXml of itemMatches.slice(0, 30)) {
            const title = ((_a = (itemXml.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i) || [])[1]) === null || _a === void 0 ? void 0 : _a.trim()) || '';
            const link = ((_b = (itemXml.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i) || [])[1]) === null || _b === void 0 ? void 0 : _b.trim()) || '';
            const pubDate = ((_c = (itemXml.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1]) === null || _c === void 0 ? void 0 : _c.trim()) || '';
            if (title && link) {
                items.push({ title, link, pubDate });
            }
        }
    }
    catch (error) {
        context_1.logger.error(`[RSS] Failed to fetch ${rssUrl}: ${error.message}`);
    }
    return items;
}
//# sourceMappingURL=rss.js.map