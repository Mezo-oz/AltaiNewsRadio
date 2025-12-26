import { logger, getAxios } from "../context";

export interface RSSItem {
  title: string;
  link: string;
  pubDate: string;
}

export async function fetchRSSFeed(rssUrl: string): Promise<RSSItem[]> {
  const axios = getAxios();
  const items: RSSItem[] = [];
  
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
      const title = (itemXml.match(/<title[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i) || [])[1]?.trim() || '';
      const link = (itemXml.match(/<link[^>]*>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i) || [])[1]?.trim() || '';
      const pubDate = (itemXml.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1]?.trim() || '';
      
      if (title && link) {
        items.push({ title, link, pubDate });
      }
    }
  } catch (error: any) {
    logger.error(`[RSS] Failed to fetch ${rssUrl}: ${error.message}`);
  }
  
  return items;
}