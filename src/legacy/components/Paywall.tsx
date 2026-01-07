import { Lock, Zap, TrendingUp, BarChart3, X } from 'lucide-react';
import { useState } from 'react';

interface PaywallProps {
  onClose?: () => void;
}

export function Paywall({ onClose }: PaywallProps) {
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-[#0d1235] border border-blue-900/50 rounded-2xl max-w-md w-full p-6 relative">
        {onClose && (
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 text-gray-500 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        
        <div className="text-center mb-6">
          <div className="w-16 h-16 bg-blue-600/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <Lock className="w-8 h-8 text-blue-400" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Upgrade to Premium</h2>
          <p className="text-gray-400 text-sm">
            Get full access to Altai Intelligence's advanced features
          </p>
        </div>

        <div className="space-y-3 mb-6">
          <Feature icon={<Zap className="w-5 h-5 text-yellow-400" />} text="Real-time market alerts" />
          <Feature icon={<TrendingUp className="w-5 h-5 text-green-400" />} text="AI-powered probability forecasts" />
          <Feature icon={<BarChart3 className="w-5 h-5 text-blue-400" />} text="Deep intelligence assessments" />
          <Feature icon={<Lock className="w-5 h-5 text-purple-400" />} text="Exclusive high-edge opportunities" />
        </div>

        <div className="space-y-3">
          <button className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-semibold transition-colors">
            Start Free Trial
          </button>
          <button className="w-full bg-transparent border border-gray-700 hover:border-gray-500 text-gray-300 py-3 rounded-lg font-medium transition-colors">
            View Plans
          </button>
        </div>

        <p className="text-center text-xs text-gray-600 mt-4">
          Cancel anytime. No credit card required for trial.
        </p>
      </div>
    </div>
  );
}

function Feature({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-3 text-sm text-gray-300">
      {icon}
      <span>{text}</span>
    </div>
  );
}

// Hook to manage paywall state
export function usePaywall() {
  const [showPaywall, setShowPaywall] = useState(false);
  const [isPremium, setIsPremium] = useState(false); // In real app, check auth state

  const triggerPaywall = () => {
    if (!isPremium) {
      setShowPaywall(true);
    }
  };

  return {
    showPaywall,
    isPremium,
    triggerPaywall,
    closePaywall: () => setShowPaywall(false),
    setPremium: setIsPremium
  };
}
