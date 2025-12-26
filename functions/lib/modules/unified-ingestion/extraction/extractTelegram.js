"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractTelegramChannel = extractTelegramChannel;
const context_1 = require("../context");
const telegramRegistry_1 = require("../sources/telegramRegistry");
const telegramRegistry_2 = require("../sources/telegramRegistry");
const constants_1 = require("../core/constants");
function generateContentHash(text) {
    return require("crypto")
        .createHash("sha256")
        .update(text)
        .digest("hex")
        .slice(0, 16);
}
/**
 * Extract Telegram message - FULL MESSAGE WITH MEDIA SUPPORT
 * NOW USES: New TELEGRAM_SOURCES with tier, bias, and weight info
 */
async function extractTelegramChannel(username) {
    const axios = (0, context_1.getAxios)();
    const channelConfig = telegramRegistry_1.TELEGRAM_CHANNELS[username];
    // Also get extended config from TELEGRAM_SOURCES
    const sourceConfig = (0, telegramRegistry_2.getTelegramSourceConfig)(username);
    if (!channelConfig) {
        context_1.logger.warn(`[Telegram] Unknown channel: ${username}`);
        return [];
    }
    try {
        const url = `https://t.me/s/${username}`;
        const response = await axios.get(url, {
            timeout: 15000,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        const html = response.data;
        const articles = [];
        // Parse messages from HTML - more permissive regex to catch all message types
        const messageMatches = html.match(/<div class="tgme_widget_message[^"]*"[^>]*data-post="[^"]+"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*<\/div>/gi) || [];
        for (const msgHtml of messageMatches.slice(0, 20)) {
            const idMatch = msgHtml.match(/data-post="[^/]+\/(\d+)"/i);
            const dateMatch = msgHtml.match(/datetime="([^"]+)"/i);
            if (!idMatch)
                continue;
            const messageId = idMatch[1];
            const publishedAt = dateMatch ? new Date(dateMatch[1]).getTime() : Date.now();
            // Extract text content (may be empty for video-only posts)
            const textMatch = msgHtml.match(/<div class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
            let fullText = '';
            if (textMatch) {
                fullText = textMatch[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
            }
            // V1: Curated parsing disabled - use raw text
            const processedText = fullText;
            const curatedMetadata = undefined;
            const curatedHeadline = '';
            // 🎬 DETECT VIDEO
            let media;
            // Check for video
            const videoMatch = msgHtml.match(/class="tgme_widget_message_video_player[^"]*"/i);
            const videoThumbMatch = msgHtml.match(/background-image:url\('([^']+)'\)/i);
            const videoDurationMatch = msgHtml.match(/class="message_video_duration[^"]*"[^>]*>([^<]+)</i);
            if (videoMatch) {
                media = {
                    type: 'video',
                    thumbnailUrl: videoThumbMatch ? videoThumbMatch[1] : undefined,
                    duration: videoDurationMatch ? videoDurationMatch[1].trim() : undefined,
                    // Direct video URL requires authentication, so we store the post URL
                    url: `https://t.me/${username}/${messageId}`,
                };
                context_1.logger.info(`[Telegram] Found video in ${username}/${messageId}, duration: ${media.duration || 'unknown'}`);
            }
            // Check for photo (if no video)
            if (!media) {
                const photoMatch = msgHtml.match(/class="tgme_widget_message_photo_wrap[^"]*"[^>]*style="[^"]*background-image:url\('([^']+)'\)/i);
                if (photoMatch) {
                    media = {
                        type: 'photo',
                        url: photoMatch[1],
                    };
                }
            }
            // Skip if no text AND no media
            if (processedText.length < 10 && !media)
                continue;
            // =====================================================
            // BUILD ARTICLE
            // =====================================================
            // Use curated headline if available (currently disabled)
            const effectiveTitle = curatedHeadline || (processedText.length > 10
                ? processedText.substring(0, 100) + (processedText.length > 100 ? '...' : '')
                : (media === null || media === void 0 ? void 0 : media.type) === 'video'
                    ? `[Video${media.duration ? ` ${media.duration}` : ''}] from ${channelConfig.name}`
                    : `[Media] from ${channelConfig.name}`);
            // Use combined reliability for curated content
            const effectiveReliability = curatedMetadata
                ? curatedMetadata.combinedReliability
                : channelConfig.reliability;
            // Override region if curated
            let effectiveRegions = curatedMetadata
                ? [curatedMetadata.originRegion]
                : (0, constants_1.detectRegions)(processedText);
            if (effectiveRegions.length === 0 || effectiveRegions[0] === 'global') {
                effectiveRegions.unshift(channelConfig.region);
            }
            // Determine reliability tier
            const tier = (sourceConfig === null || sourceConfig === void 0 ? void 0 : sourceConfig.tier) || (effectiveReliability >= 0.85 ? 1 : effectiveReliability >= 0.75 ? 2 : 3);
            const reliabilityTier = tier === 1 ? 'tier1' : tier === 2 ? 'tier2' : 'tier3';
            // Assessment role
            const assessmentRole = tier === 1 ? 'primary_reporting' : 'confirmation_only';
            const contentHash = generateContentHash(processedText || `media-${messageId}`);
            articles.push({
                id: `telegram-${username}-${messageId}`,
                url: `https://t.me/${username}/${messageId}`,
                canonicalUrl: `https://t.me/${username}/${messageId}`,
                source: `Telegram: ${channelConfig.name}`,
                sourceDomain: `t.me/${username}`,
                sourceType: 'telegram',
                reliability: effectiveReliability,
                reliabilityTier,
                assessmentRole,
                title: effectiveTitle,
                fullText: processedText || `[${(media === null || media === void 0 ? void 0 : media.type) || 'media'}]`,
                rawHtml: msgHtml,
                wordCount: processedText.split(/\s+/).filter(w => w.length > 0).length,
                // 🎬 MEDIA - Store video/photo info
                media,
                regions: effectiveRegions,
                extractionStatus: 'ok',
                language: 'ru',
                publishedAt,
                fetchedAt: Date.now(),
                // 📊 Source metadata for bias/corroboration tracking
                _sourceMetadata: sourceConfig ? {
                    tier: sourceConfig.tier === 'tier1' ? 1 :
                        sourceConfig.tier === 'tier2' ? 2 :
                            sourceConfig.tier === 'tier3' ? 3 :
                                2,
                    bias: sourceConfig.bias,
                    weight: sourceConfig.weight,
                } : undefined,
                audit: {
                    extractionMethod: 'telegram-web',
                    selectorsUsed: media ? ['tgme_widget_message_text', `tgme_widget_message_${media.type}`] : ['tgme_widget_message_text'],
                    contentHash,
                    fetchDurationMs: 0,
                    fingerprint: generateContentHash(effectiveTitle + (processedText || '').substring(0, 400))
                }
            });
        }
        context_1.logger.info(`[Telegram] Extracted ${articles.length} messages from ${username} (${articles.filter(a => a.media).length} with media)`);
        return articles;
    }
    catch (error) {
        context_1.logger.error(`[Telegram] Failed to fetch ${username}: ${error.message}`);
        return [];
    }
}
//# sourceMappingURL=extractTelegram.js.map