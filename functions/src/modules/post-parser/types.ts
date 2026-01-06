/**
 * POST PARSER - TYPE DEFINITIONS
 * 
 * Shared types for multi-platform post parsing.
 * 
 * @module post-parser/types
 */

// ═══════════════════════════════════════════════════════════════════════════════
// PLATFORM TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type Platform = 'telegram' | 'twitter' | 'generic';

// ═══════════════════════════════════════════════════════════════════════════════
// PARSED POST
// ═══════════════════════════════════════════════════════════════════════════════

export interface ParsedPost {
  /** Source platform */
  platform: Platform;
  
  /** Canonical URL of the post */
  url: string;
  
  /** Channel/account name (e.g., @war_noir) */
  channel?: string;
  
  /** Author display name */
  author?: string;
  
  /** Post title (first line or generated) */
  title?: string;
  
  /** Full post text */
  text?: string;
  
  /** Truncated description (max 500 chars) */
  description?: string;
  
  /** ISO timestamp of publication */
  publishedAt?: string;
  
  // ═══════════════════════════════════════════════════════════════════════════
  // MEDIA FIELDS (V1: ALL NULL - CORS STABILITY)
  // ═══════════════════════════════════════════════════════════════════════════
  
  /** Thumbnail/preview image URL */
  thumbnailUrl?: string | null;
  
  /** Direct video URL */
  videoUrl?: string | null;
  
  /** True if video >20MB (must load from Telegram) */
  videoExternal?: boolean;
  
  /** True if video needs manual forward to bot */
  requiresForward?: boolean;
  
  /** Media type detected */
  mediaType?: 'image' | 'video' | null;
  
  /** All media URLs found */
  mediaUrls?: string[];
  
  // ═══════════════════════════════════════════════════════════════════════════
  // LOCATION
  // ═══════════════════════════════════════════════════════════════════════════
  
  /** Extracted location hint */
  location?: PostLocation;
}

// ═══════════════════════════════════════════════════════════════════════════════
// LOCATION
// ═══════════════════════════════════════════════════════════════════════════════

export interface PostLocation {
  name: string;
  lat: number;
  lng: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PARSE RESULT
// ═══════════════════════════════════════════════════════════════════════════════

export interface ParseResult {
  ok: boolean;
  post?: ParsedPost;
  error?: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TELEGRAM-SPECIFIC TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface TelegramFile {
  file_id: string;
  file_unique_id: string;
  file_size?: number;
  file_path?: string;
}

export interface TelegramMessage {
  message_id: number;
  video?: TelegramFile & { 
    duration: number; 
    width: number; 
    height: number; 
    thumb?: TelegramFile;
    mime_type?: string;
  };
  animation?: TelegramFile & {
    duration?: number;
  };
  photo?: TelegramFile[];
  document?: TelegramFile & { 
    file_name?: string;
    mime_type?: string;
  };
  chat?: {
    id: number;
  };
  from?: {
    id: number;
  };
  forward_from_chat?: {
    id: number;
    username?: string;
  };
  forward_from_message_id?: number;
}

export interface FileUrlResult {
  url: string | null;
  tooLarge: boolean;
}

export interface CachedTelegramMedia {
  videoFileId?: string;
  photoFileId?: string;
  cachedAt?: number;
  fileSize?: number;
}

export interface MediaExtractionResult {
  videoUrl?: string;
  thumbnailUrl?: string;
  mediaType: 'video' | 'image';
  videoExternal?: boolean;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PARSER OPTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export interface ParseOptions {
  /** Telegram Bot API token (optional, for media extraction) */
  botToken?: string;
  
  /** Whether to download and upload media (V1: ignored) */
  downloadMedia?: boolean;
}
