import { useState, useEffect, useMemo } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../lib/firebase';
import { Market } from './useMarkets';

export interface Alert {
  id: string;
  title: string;
  message?: string;
  delta?: string;
  region?: string;
  timestamp: number;
  severity: 'critical' | 'warning' | 'info';
  type: 'edge' | 'news' | 'intel';
}

export function useAlerts(markets: Market[] = []) {
  const [firebaseAlerts, setFirebaseAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);

  // Subscribe to Firebase alerts
  useEffect(() => {
    const alertsRef = ref(db, 'alerts');
    
    const unsubscribe = onValue(alertsRef, (snapshot) => {
      const data = snapshot.val();
      
      if (!data) {
        setFirebaseAlerts([]);
        setLoading(false);
        return;
      }

      const parsed: Alert[] = [];
      
      for (const [id, alert] of Object.entries(data)) {
        const a = alert as any;
        parsed.push({
          id,
          title: a.title || a.message || 'Alert',
          message: a.message,
          delta: a.delta,
          region: a.region,
          timestamp: a.timestamp || Date.now(),
          severity: a.severity || 'warning',
          type: a.type || 'news'
        });
      }

      parsed.sort((a, b) => b.timestamp - a.timestamp);
      setFirebaseAlerts(parsed);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Generate alerts from markets with significant model vs market gap
  // Filter out markets without proper questions (e.g., "Market 516719" placeholders)
  const edgeAlerts = useMemo((): Alert[] => {
    return markets
      .filter(m => {
        // Must have significant delta
        if (Math.abs(m.delta) < 5) return false;
        // Must have a question
        if (!m.question) return false;
        // Filter out placeholder titles
        if (m.question === 'Unknown') return false;
        if (/^Market \d+$/.test(m.question)) return false;
        if (/^Market [a-f0-9-]+$/i.test(m.question)) return false;
        return true;
      })
      .map(m => {
        const gapDirection = m.delta > 0 ? 'underestimates' : 'overestimates';
        const absDelta = Math.abs(m.delta);
        
        return {
          id: `edge-${m.id}`,
          title: m.question.length > 50 ? `${m.question.slice(0, 47)}...` : m.question,
          message: `Model vs Market gap: ${m.delta >= 0 ? '+' : ''}${m.delta}pts — Market ${gapDirection} YES`,
          delta: `${m.delta >= 0 ? '+' : ''}${m.delta}pts`,
          region: m.region,
          timestamp: m.lastUpdated || Date.now(),
          severity: (absDelta >= 10 ? 'critical' : 'warning') as Alert['severity'],
          type: 'edge' as const
        };
      })
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 8);
  }, [markets]);

  // Combine and sort all alerts
  const alerts = useMemo(() => {
    const combined = [...firebaseAlerts, ...edgeAlerts];
    return combined.sort((a, b) => b.timestamp - a.timestamp).slice(0, 10);
  }, [firebaseAlerts, edgeAlerts]);

  const formatTime = (ts: number): string => {
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  return { alerts, loading, formatTime };
}