import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════
// RELEVANT REPORTING COMPONENT (v1)
// 
// Displays up to 5 OSINT items referenced during assessment.
// This is a citation/context panel, NOT an explanation or weighting system.
// 
// LANGUAGE RULES:
// ✅ "considered during this assessment"
// ✅ "relevant reporting"
// ✅ "supporting context"
// ❌ "caused", "weighted", "most important", "used to calculate", "explains why"
// ═══════════════════════════════════════════════════════════════

// ─────────────────────────────────────────────────────────────────
// TYPE DEFINITIONS (UI-facing only)
// ─────────────────────────────────────────────────────────────────

export type OsintSourceType = 'telegram' | 'isw' | 'media' | 'government' | 'thinktank' | 'ngo';

export interface OsintPacketSource {
  type: OsintSourceType;
  name: string;
  url?: string;
}

export interface OsintPacket {
  id: string;
  source: OsintPacketSource;
  title?: string;
  publishedAt: string; // ISO timestamp
}

// ─────────────────────────────────────────────────────────────────
// EMOJI SOURCE MARKERS
// Indicates source type only - no credibility or importance implied
// ─────────────────────────────────────────────────────────────────

const SOURCE_TYPE_EMOJI: Record<OsintSourceType | 'default', string> = {
  telegram: '📨',
  isw: '📄',
  media: '📰',
  government: '🏛️',
  thinktank: '📘',
  ngo: '📘',
  default: '🔗',
};

function getSourceEmoji(type?: OsintSourceType): string {
  if (!type) return SOURCE_TYPE_EMOJI.default;
  return SOURCE_TYPE_EMOJI[type] || SOURCE_TYPE_EMOJI.default;
}

// ─────────────────────────────────────────────────────────────────
// SELECTION HELPER
// Deduplicates by source, sorts by recency, limits to 5
// ─────────────────────────────────────────────────────────────────

export function selectRelevantReporting(packets: OsintPacket[]): OsintPacket[] {
  if (!packets || packets.length === 0) return [];

  // 1. Deduplicate by source name (keep most recent per source)
  const bySource = new Map<string, OsintPacket>();
  
  // Sort by recency first (newest first) so we keep the most recent per source
  const sorted = [...packets].sort((a, b) => {
    const dateA = new Date(a.publishedAt).getTime();
    const dateB = new Date(b.publishedAt).getTime();
    return dateB - dateA; // Descending (newest first)
  });

  for (const packet of sorted) {
    const sourceName = packet.source?.name?.toLowerCase() || 'unknown';
    if (!bySource.has(sourceName)) {
      bySource.set(sourceName, packet);
    }
  }

  // 2. Get deduplicated list, already sorted by recency
  const deduplicated = Array.from(bySource.values());

  // 3. Limit to 5 items
  return deduplicated.slice(0, 5);
}

// ─────────────────────────────────────────────────────────────────
// DATE FORMATTING
// ─────────────────────────────────────────────────────────────────

function formatPublishedDate(isoDate: string): string {
  try {
    const date = new Date(isoDate);
    if (isNaN(date.getTime())) return 'Unknown date';
    
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }) + ' UTC';
  } catch {
    return 'Unknown date';
  }
}

// ─────────────────────────────────────────────────────────────────
// COMPONENT
// ─────────────────────────────────────────────────────────────────

interface RelevantReportingProps {
  packets: OsintPacket[];
}

export function RelevantReporting({ packets }: RelevantReportingProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  // Select up to 5 deduplicated, sorted items
  const selectedItems = selectRelevantReporting(packets);

  // ❗ Do not render if fewer than 2 items
  if (selectedItems.length < 2) {
    return null;
  }

  return (
    <div className="bg-[#0a0e1a] border border-gray-800/50 rounded p-4">
      {/* Header - Clickable to expand/collapse */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between text-left"
      >
        <h3 className="text-xs uppercase tracking-wider text-gray-500 flex items-center gap-2">
          <span>📋</span>
          Relevant Reporting
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-600">
            {selectedItems.length} source{selectedItems.length !== 1 ? 's' : ''}
          </span>
          {isExpanded ? (
            <ChevronUp className="w-4 h-4 text-gray-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-gray-500" />
          )}
        </div>
      </button>

      {/* Collapsed hint */}
      {!isExpanded && (
        <p className="text-xs text-gray-600 mt-2">
          Show sources considered during this assessment
        </p>
      )}

      {/* Expanded content */}
      {isExpanded && (
        <div className="mt-3 space-y-2">
          {/* Description */}
          <p className="text-xs text-gray-500 mb-3">
            Selected reporting items considered during this assessment.
          </p>

          {/* Source list */}
          <div className="space-y-2">
            {selectedItems.map((packet) => (
              <div
                key={packet.id}
                className="flex items-start gap-3 p-3 bg-gray-800/20 border border-gray-700/30 rounded"
              >
                {/* Emoji marker */}
                <span className="text-base flex-shrink-0 mt-0.5" title={packet.source?.type || 'source'}>
                  {getSourceEmoji(packet.source?.type)}
                </span>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  {/* Source name + date */}
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <span className="text-xs font-medium text-gray-300">
                      {packet.source?.name || 'Unknown Source'}
                    </span>
                    <span className="text-xs text-gray-600">•</span>
                    <span className="text-xs text-gray-500">
                      {formatPublishedDate(packet.publishedAt)}
                    </span>
                  </div>

                  {/* Title/headline */}
                  {packet.title && (
                    <p className="text-sm text-gray-400 leading-relaxed line-clamp-2">
                      {packet.title}
                    </p>
                  )}

                  {/* Outbound link */}
                  {packet.source?.url && (
                    <a
                      href={packet.source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300 mt-1.5 transition-colors"
                    >
                      View source →
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Footnote */}
          <p className="text-[10px] text-gray-600 mt-3 italic">
            Displayed items are representative reporting considered during the assessment process.
          </p>
        </div>
      )}
    </div>
  );
}