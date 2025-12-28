export interface RSSItem {
    title: string;
    link: string;
    pubDate: string;
}
export declare function fetchRSSFeed(rssUrl: string): Promise<RSSItem[]>;
//# sourceMappingURL=rss.d.ts.map