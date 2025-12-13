import { useState, useEffect } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../lib/firebase';
import { RegionId, REGIONS } from '../lib/config';

export interface Market {
  id: string;
  slug: string;
  question: string;
  region: string;
  regionDisplay: string;
  probability: number;
  polyProb: number;
  delta: number;
  volume: string;
  volumeNum: number;
  confidence?: number;
  lastUpdated?: number;
  polymarketUrl?: string;
  assessment?: string;
  keyDrivers?: string[];
  keyRisks?: string[];
}

export function useMarkets(regionId: RegionId) {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);

  useEffect(() => {
    const marketsRef = ref(db, `polymarketMarkets/${regionId}`);
    
    const unsubscribe = onValue(marketsRef, (snapshot) => {
      const data = snapshot.val();
      
      if (!data) {
        setMarkets([]);
        setTotalCount(0);
        setLoading(false);
        return;
      }

      const region = REGIONS.find(r => r.id === regionId);
      const parsed: Market[] = [];
      
      for (const [slug, market] of Object.entries(data)) {
        const m = market as any;
        
        const polyProb = Math.round((m.outcomes?.[0]?.price || 0.5) * 100);
        const altaiProb = m.deepAssessment?.probability || polyProb;
        const delta = altaiProb - polyProb;
        
        const vol = m.volume || 0;
        let volume = '$0';
        if (vol >= 1000000) {
          volume = `$${(vol / 1000000).toFixed(1)}M`;
        } else if (vol >= 1000) {
          volume = `$${(vol / 1000).toFixed(1)}K`;
        } else if (vol > 0) {
          volume = `$${vol.toFixed(0)}`;
        }

        parsed.push({
          id: m.marketId || slug,
          slug,
          question: m.question || 'Unknown',
          region: regionId,
          regionDisplay: region?.displayName || regionId,
          probability: altaiProb,
          polyProb,
          delta,
          volume,
          volumeNum: vol,
          confidence: m.deepAssessment?.confidence || 75,
          lastUpdated: m.deepAssessment?.timestamp || m.lastUpdated || Date.now(),
          polymarketUrl: m.url || `https://polymarket.com/event/${slug}`,
          assessment: m.deepAssessment?.reasoning || m.deepAssessment?.summary || null,
          keyDrivers: m.deepAssessment?.keyDrivers || null,
          keyRisks: m.deepAssessment?.keyRisks || null
        });
      }

      parsed.sort((a, b) => b.volumeNum - a.volumeNum);
      
      setTotalCount(parsed.length);
      setMarkets(parsed);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [regionId]);

  return { markets, loading, totalCount };
}
