/**
 * LIVE OSINT FEED
 * 
 * Displays recent OSINT/Telegram packets chronologically.
 * Replaces the "Active Alerts" panel with a "What's Happening Now" feed.
 * 
 * ═══════════════════════════════════════════════════════════════════════════════
 * V1 POLISH: Live intelligence feed instead of edge alerts
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * @module components/LiveOsintFeed
 */

import { useState, useEffect, useRef } from 'react';
import { Radio, ChevronDown, ChevronUp, GripHorizontal, ExternalLink, MessageSquare } from 'lucide-react';
import { ref, onValue, query, orderByChild, limitToLast } from 'firebase/database';
import { db } from '../lib/firebase';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

interface OsintPacket {
  id: string;
  source: string;
  channel?: string;
  title?: string;
  text: string;
  timestamp: number;
  url?: string;
  region?: string;
}

interface LiveOsintFeedProps {
  maxItems?: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE ICONS & COLORS
// ═══════════════════════════════════════════════════════════════════════════════

const SOURCE_CONFIG: Record<string, { emoji: string; color: string; label: string }> = {
  telegram: { emoji: '📨', color: 'text-blue-400', label: 'Telegram' },
  twitter: { emoji: '𝕏', color: 'text-gray-300', label: 'X/Twitter' },
  isw: { emoji: '🏛️', color: 'text-purple-400', label: 'ISW' },
  media: { emoji: '📰', color: 'text-orange-400', label: 'Media' },
  government: { emoji: '🏛️', color: 'text-green-400', label: 'Gov' },
  thinktank: { emoji: '🔬', color: 'text-cyan-400', label: 'Think Tank' },
  ngo: { emoji: '🌐', color: 'text-amber-400', label: 'NGO' },
  default: { emoji: '📡', color: 'text-gray-400', label: 'OSINT' }
};

function getSourceConfig(source: string) {
  return SOURCE_CONFIG[source?.toLowerCase()] || SOURCE_CONFIG.default;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TIME FORMATTING
// ═══════════════════════════════════════════════════════════════════════════════

function formatTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  
  return new Date(timestamp).toLocaleDateString();
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export function LiveOsintFeed({ maxItems = 10 }: LiveOsintFeedProps) {
  const [packets, setPackets] = useState<OsintPacket[]>([]);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState({ x: 24, y: 100 });
  const [loading, setLoading] = useState(true);
  
  const panelRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef({ x: 0, y: 0, posX: 0, posY: 0 });

  // ═══════════════════════════════════════════════════════════════════════════
  // Fetch OSINT packets from Firebase
  // NOTE: Requires read access to /system/packets/telegram in Firebase rules
  // If permission denied, component gracefully hides itself
  // ═══════════════════════════════════════════════════════════════════════════
  useEffect(() => {
    // Try to read from canonical packets path
    const packetsRef = ref(db, 'system/packets/telegram');
    const packetsQuery = query(packetsRef, orderByChild('timestamp'), limitToLast(maxItems));
    
    const unsubscribe = onValue(packetsQuery, (snapshot) => {
      const data = snapshot.val();
      
      if (!data) {
        setPackets([]);
        setLoading(false);
        return;
      }
      
      const parsed: OsintPacket[] = [];
      
      for (const [id, packet] of Object.entries(data)) {
        const p = packet as any;
        
        // Skip if no text content
        if (!p.text && !p.message && !p.title) continue;
        
        parsed.push({
          id,
          source: p.source || p.sourceName || 'telegram',
          channel: p.channel || p.channelName || p.sourceId,
          title: p.title,
          text: p.text || p.message || '',
          timestamp: p.timestamp || p.receivedAt || p.createdAt || Date.now(),
          url: p.url || p.sourceUrl,
          region: p.region
        });
      }
      
      // Sort by timestamp, newest first
      parsed.sort((a, b) => b.timestamp - a.timestamp);
      
      setPackets(parsed.slice(0, maxItems));
      setLoading(false);
    }, (error) => {
      // ═══════════════════════════════════════════════════════════════════════
      // V1 FIX: Handle permission errors gracefully - just hide the component
      // This happens when Firebase rules don't allow public read access
      // ═══════════════════════════════════════════════════════════════════════
      console.warn('[LiveOsintFeed] Cannot access OSINT data:', error.message);
      setPackets([]);
      setLoading(false);
    });
    
    return () => unsubscribe();
  }, [maxItems]);

  // ═══════════════════════════════════════════════════════════════════════════
  // Drag handling
  // ═══════════════════════════════════════════════════════════════════════════
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      posX: position.x,
      posY: position.y
    };
    setIsDragging(true);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;

      const deltaX = e.clientX - dragStartRef.current.x;
      const deltaY = e.clientY - dragStartRef.current.y;

      const newX = dragStartRef.current.posX + deltaX;
      const newY = dragStartRef.current.posY + deltaY;

      const maxX = window.innerWidth - 420;
      const maxY = window.innerHeight - 100;

      setPosition({
        x: Math.max(0, Math.min(newX, maxX)),
        y: Math.max(0, Math.min(newY, maxY))
      });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'grabbing';
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isDragging]);

  // Don't render if no data and not loading
  if (!loading && packets.length === 0) return null;

  return (
    <div 
      ref={panelRef}
      className="absolute bg-[#0f1420]/95 backdrop-blur-sm border border-gray-800/50 rounded-lg shadow-2xl z-30 w-[400px]"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-gray-800/50 bg-gray-800/20 rounded-t-lg">
        <div
          className="flex items-center gap-2 cursor-grab active:cursor-grabbing flex-1"
          onMouseDown={handleMouseDown}
        >
          <GripHorizontal className="w-4 h-4 text-gray-600" />
          <Radio className="w-4 h-4 text-green-400" />
          <h3 className="text-sm uppercase tracking-wider text-gray-300">Live OSINT</h3>
          <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
          {packets.length > 0 && (
            <span className="px-2 py-0.5 bg-blue-600/20 border border-blue-500/30 rounded text-xs text-blue-400">
              {packets.length}
            </span>
          )}
        </div>
        
        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="p-1.5 hover:bg-gray-800/50 rounded transition-colors"
        >
          {isCollapsed ? (
            <ChevronDown className="w-4 h-4 text-gray-500" />
          ) : (
            <ChevronUp className="w-4 h-4 text-gray-500" />
          )}
        </button>
      </div>

      {/* Content */}
      {!isCollapsed && (
        <div className="max-h-[400px] overflow-y-auto rounded-b-lg">
          {loading ? (
            <div className="p-4 text-center">
              <div className="w-5 h-5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-xs text-gray-500">Loading OSINT feed...</p>
            </div>
          ) : (
            packets.map((packet) => {
              const sourceConfig = getSourceConfig(packet.source);
              
              return (
                <div
                  key={packet.id}
                  className="p-3 border-b border-gray-800/30 last:border-0 hover:bg-gray-800/20 transition-colors"
                >
                  {/* Source & Time */}
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-sm">{sourceConfig.emoji}</span>
                    <span className={`text-xs font-medium ${sourceConfig.color}`}>
                      {packet.channel || sourceConfig.label}
                    </span>
                    <span className="text-gray-700">•</span>
                    <span className="text-xs text-gray-500">{formatTime(packet.timestamp)}</span>
                    {packet.region && (
                      <>
                        <span className="text-gray-700">•</span>
                        <span className="text-xs text-blue-400 uppercase">{packet.region}</span>
                      </>
                    )}
                  </div>
                  
                  {/* Title if present */}
                  {packet.title && (
                    <p className="text-sm text-gray-200 font-medium mb-1 line-clamp-1">
                      {packet.title}
                    </p>
                  )}
                  
                  {/* Text content */}
                  <p className="text-xs text-gray-400 leading-relaxed line-clamp-3">
                    {packet.text}
                  </p>
                  
                  {/* Link if available */}
                  {packet.url && (
                    <a
                      href={packet.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 mt-2 text-xs text-blue-400 hover:text-blue-300 transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      View source
                    </a>
                  )}
                </div>
              );
            })
          )}
          
          {/* Footer */}
          <div className="p-2 border-t border-gray-800/30 bg-gray-800/10">
            <p className="text-[10px] text-gray-600 text-center">
              <MessageSquare className="w-3 h-3 inline mr-1" />
              Showing latest {packets.length} OSINT packets
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default LiveOsintFeed;
