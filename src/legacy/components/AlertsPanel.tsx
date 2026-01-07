import { AlertTriangle, X, ChevronDown, ChevronUp, GripHorizontal } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { Alert } from '../hooks/useAlerts';

interface AlertsPanelProps {
  alerts: Alert[];
  formatTime: (ts: number) => string;
}

// ═══════════════════════════════════════════════════════════════
// 🔒 v1 UI FIX: AlertsPanel with proper title wrapping
// - NO truncation with ellipses
// - Full market titles displayed
// - Line wrapping for long titles
// - Matches Active Markets naming consistency
// ═══════════════════════════════════════════════════════════════

export function AlertsPanel({ alerts, formatTime }: AlertsPanelProps) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [position, setPosition] = useState({ x: 24, y: 400 }); // from top-left
  const panelRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef({ x: 0, y: 0, posX: 0, posY: 0 });

  const visibleAlerts = alerts.filter(a => !dismissed.has(a.id));

  const dismissAlert = (id: string) => {
    setDismissed(prev => new Set(prev).add(id));
  };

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

      // Keep panel within viewport bounds
      const maxX = window.innerWidth - 480; // Slightly wider panel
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

  if (visibleAlerts.length === 0) return null;

  return (
    <div 
      ref={panelRef}
      className="absolute bg-[#0f1420]/95 backdrop-blur-sm border border-gray-800/50 rounded-lg shadow-2xl z-30 w-[460px]"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`
      }}
    >
      {/* Header - draggable area (at top) */}
      <div className="flex items-center justify-between p-3 border-b border-gray-800/50 bg-gray-800/20 rounded-t-lg">
        {/* Drag handle */}
        <div
          className="flex items-center gap-2 cursor-grab active:cursor-grabbing flex-1"
          onMouseDown={handleMouseDown}
        >
          <GripHorizontal className="w-4 h-4 text-gray-600" />
          <AlertTriangle className="w-4 h-4 text-orange-400" />
          <h3 className="text-sm uppercase tracking-wider text-gray-300">Active Alerts</h3>
          <span className="px-2 py-0.5 bg-orange-600/20 border border-orange-500/30 rounded text-xs text-orange-400">
            {visibleAlerts.length}
          </span>
        </div>
        
        {/* Collapse button */}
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

      {/* Collapsible content (below header) */}
      {!isCollapsed && (
        <div className="max-h-[450px] overflow-y-auto rounded-b-lg">
          {visibleAlerts.slice(0, 8).map((alert) => (
            <div
              key={alert.id}
              className="p-3 border-b border-gray-800/30 last:border-0 flex items-start gap-3 hover:bg-gray-800/20 transition-colors relative"
            >
              {/* Side indicator */}
              <div className={`absolute left-0 top-0 bottom-0 w-1 ${
                alert.severity === 'critical' ? 'bg-red-500' :
                alert.severity === 'warning' ? 'bg-yellow-500' :
                'bg-blue-500'
              }`} />

              {/* Status dot */}
              <div className="mt-1.5 ml-1 flex-shrink-0">
                <div className={`w-2 h-2 rounded-full ${
                  alert.severity === 'critical' ? 'bg-red-500' :
                  alert.severity === 'warning' ? 'bg-yellow-500' :
                  'bg-blue-500'
                }`} />
              </div>

              {/* ═══════════════════════════════════════════════════════════ */}
              {/* 🔒 v1 UI FIX: Full title with natural line wrapping         */}
              {/* NO truncation, NO ellipses - full market question displayed */}
              {/* ═══════════════════════════════════════════════════════════ */}
              <div className="flex-1 min-w-0 pr-2">
                <p className="text-sm text-gray-300 leading-relaxed mb-1 break-words">
                  {alert.title}
                </p>
                {alert.message && (
                  <p className="text-xs text-gray-500 mb-1">{alert.message}</p>
                )}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-gray-500">{formatTime(alert.timestamp)}</span>
                  {alert.region && (
                    <>
                      <span className="text-gray-700">•</span>
                      <span className="text-xs text-blue-400 uppercase">{alert.region}</span>
                    </>
                  )}
                  {alert.delta && (
                    <>
                      <span className="text-gray-700">•</span>
                      <span className={`text-xs font-medium ${
                        alert.delta.startsWith('+') ? 'text-green-400' : 'text-red-400'
                      }`}>
                        {alert.delta}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  dismissAlert(alert.id);
                }}
                className="text-gray-600 hover:text-gray-400 flex-shrink-0 transition-colors mt-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}