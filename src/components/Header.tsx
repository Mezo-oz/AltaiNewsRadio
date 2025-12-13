import { Activity, AlertTriangle } from 'lucide-react';

interface HeaderProps {
  marketCount: number;
  alertCount: number;
}

export function Header({ marketCount, alertCount }: HeaderProps) {
  return (
    <header className="bg-[#0f1420] border-b border-gray-800/50 px-4 md:px-6 py-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 md:gap-3">
          <div className="w-8 h-8 md:w-10 md:h-10 rounded overflow-hidden">
            <img src="/icons/anr.png" alt="Altai" className="w-full h-full object-cover" />
          </div>
          <div>
            <h1 className="text-xs md:text-sm tracking-wide text-gray-100">ALTAI INTELLIGENCE</h1>
            <p className="text-[9px] md:text-[10px] text-gray-500 uppercase tracking-wider">Polymarket Analysis System</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3 md:gap-6">
          <div className="hidden md:flex items-center gap-2">
            <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
            <span className="text-[11px] text-gray-400">Live Data</span>
          </div>
          <div className="hidden lg:flex items-center gap-2">
            <Activity className="w-3.5 h-3.5 text-blue-400" />
            <span className="text-[11px] text-gray-300">Active Markets: <span className="text-blue-400">{marketCount}</span></span>
          </div>
          <div className="hidden lg:flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />
            <span className="text-[11px] text-gray-300">High Priority: <span className="text-orange-400">{alertCount}</span></span>
          </div>
          <button className="px-3 md:px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs rounded transition-colors">
            Sign In
          </button>
        </div>
      </div>
    </header>
  );
}
