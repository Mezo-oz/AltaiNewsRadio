import { useState, useRef, useEffect, ReactNode } from 'react';
import { GripVertical } from 'lucide-react';

interface ResizablePanelProps {
  children: ReactNode;
  side: 'left' | 'right';
  defaultWidth: number;
  minWidth: number;
  maxWidth: number;
  isCollapsed: boolean;
  collapsedWidth?: number;
}

export function ResizablePanel({
  children,
  side,
  defaultWidth,
  minWidth,
  maxWidth,
  isCollapsed,
  collapsedWidth = 48
}: ResizablePanelProps) {
  const [width, setWidth] = useState(defaultWidth);
  const [isDragging, setIsDragging] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef(0);
  const startWidthRef = useRef(0);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      
      const delta = side === 'left' 
        ? e.clientX - startXRef.current
        : startXRef.current - e.clientX;
      
      const newWidth = Math.max(minWidth, Math.min(maxWidth, startWidthRef.current + delta));
      setWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, side, minWidth, maxWidth]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    startXRef.current = e.clientX;
    startWidthRef.current = width;
    setIsDragging(true);
  };

  const currentWidth = isCollapsed ? collapsedWidth : width;

  return (
    <div 
      ref={panelRef}
      className="relative flex h-full transition-[width] duration-200"
      style={{ width: currentWidth }}
    >
      {/* Panel content */}
      <div className="flex-1 h-full overflow-hidden">
        {children}
      </div>

      {/* Resize handle - only show when not collapsed */}
      {!isCollapsed && (
        <div
          className={`absolute top-0 bottom-0 w-3 z-10 cursor-col-resize group ${
            side === 'left' ? '-right-1.5' : '-left-1.5'
          }`}
          onMouseDown={handleMouseDown}
        >
          {/* Visual handle */}
          <div className={`absolute top-1/2 -translate-y-1/2 ${
            side === 'left' ? 'right-0' : 'left-0'
          }`}>
            <div className={`
              flex items-center justify-center w-4 h-12 
              bg-gray-800/50 hover:bg-blue-600/30 
              rounded transition-colors
              ${isDragging ? 'bg-blue-600/50' : ''}
            `}>
              <GripVertical className="w-3 h-3 text-gray-500 group-hover:text-blue-400" />
            </div>
          </div>
          
          {/* Hover line indicator */}
          <div className={`
            absolute top-0 bottom-0 w-0.5 
            bg-transparent group-hover:bg-blue-500/50
            ${isDragging ? 'bg-blue-500' : ''}
            ${side === 'left' ? 'right-1' : 'left-1'}
          `} />
        </div>
      )}
    </div>
  );
}
