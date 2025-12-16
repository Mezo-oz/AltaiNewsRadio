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
  confidence?: 'high' | 'medium' | 'low';
  lastUpdated?: number;
  polymarketUrl?: string;
  
  // Rich assessment fields
  bluf?: string;
  assessment?: string;
  keyDrivers?: string[];
  keyRisks?: string[];
  signposts?: {
    increaseProbability: string[];
    decreaseProbability: string[];
  };
  
  // Red team insights
  redTeam?: {
    summary: string;
    challenges: string[];
    risk: string;
  };
  
  // 🔒 NEW: Confidence & Coverage fields
  confidenceDegraded?: boolean;
  degradationReason?: string;
  
  // 🔒 NEW: Narrative sources (replaces hardcoded Data Sources)
  sourcesUsed?: string[];
  
  // 🔒 NEW: Enhanced Key Drivers with direction + confidence
  keyDriversEnhanced?: {
    driver: string;
    direction: 'increase' | 'decrease' | 'neutral';
    confidence: 'high' | 'medium' | 'low';
  }[];
  
  // 🔒 NEW: Enhanced Key Risks with likelihood
  keyRisksEnhanced?: {
    risk: string;
    likelihood: 'high' | 'medium' | 'low';
  }[];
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
        
        // Debug: log first market's structure to see available fields
        if (parsed.length === 0) {
          console.log('[useMarkets] Sample market structure:', Object.keys(m));
          console.log('[useMarkets] Sample market data:', JSON.stringify(m, null, 2).slice(0, 500));
        }
        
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

        // Try multiple possible field locations for the question/title
        const question = m.question 
          || m.title 
          || m.market?.question 
          || m.market?.title
          || m.description
          || m.groupItemTitle
          || (typeof slug === 'string' && slug.includes('-') ? slug.replace(/-/g, ' ') : `Market ${slug}`);

        // 🔒 Parse enhanced drivers (handles both old string[] and new object[] format)
        const rawDrivers = m.deepAssessment?.keyDrivers || [];
        const keyDriversEnhanced = rawDrivers.map((d: any) => {
          if (typeof d === 'string') {
            // Detect direction from text
            const lowerD = d.toLowerCase();
            let direction: 'increase' | 'decrease' | 'neutral' = 'neutral';
            if (lowerD.includes('↑') || lowerD.includes('increase')) direction = 'increase';
            if (lowerD.includes('↓') || lowerD.includes('decrease')) direction = 'decrease';
            
            return {
              driver: d.replace(/[↑↓→]/g, '').trim(),
              direction,
              confidence: 'medium' as const,
            };
          }
          return {
            driver: d.driver || d,
            direction: d.direction || 'neutral',
            confidence: d.confidence || 'medium',
          };
        });

        // 🔒 Parse enhanced risks
        const rawRisks = m.deepAssessment?.keyRisks || [];
        const keyRisksEnhanced = rawRisks.map((r: any) => {
          if (typeof r === 'string') {
            return {
              risk: r,
              likelihood: 'medium' as const,
            };
          }
          return {
            risk: r.risk || r,
            likelihood: r.likelihood || 'medium',
          };
        });

        // 🔒 Get sources from audit trail or sourcesUsed
        const sourcesUsed = m.deepAssessment?.sourcesUsed 
          || m.deepAssessment?._audit?.sources 
          || [];

        parsed.push({
          id: m.marketId || m.conditionId || slug,
          slug: m.slug || slug,
          question,
          region: regionId,
          regionDisplay: region?.displayName || regionId,
          probability: altaiProb,
          polyProb,
          delta,
          volume,
          volumeNum: vol,
          confidence: m.deepAssessment?.confidence || 'medium',
          lastUpdated: Number(m.deepAssessment?.timestamp) || Number(m.lastUpdated) || Date.now(),
          polymarketUrl: m.url || `https://polymarket.com/event/${slug}`,
          
          // Rich assessment fields
          bluf: m.deepAssessment?.bluf || null,
          assessment: m.deepAssessment?.reasoning || m.deepAssessment?.assessment || m.deepAssessment?.summary || null,
          keyDrivers: m.deepAssessment?.keyDrivers || null,
          keyRisks: m.deepAssessment?.keyRisks || null,
          signposts: m.deepAssessment?.signposts || null,
          redTeam: m.deepAssessment?.redTeam || null,
          
          // 🔒 NEW: Confidence & Coverage
          confidenceDegraded: m.deepAssessment?._audit?.selectionStats?.confidenceDegraded || false,
          degradationReason: m.deepAssessment?._audit?.selectionStats?.degradationReason || null,
          
          // 🔒 NEW: Narrative sources
          sourcesUsed,
          
          // 🔒 NEW: Enhanced drivers & risks
          keyDriversEnhanced,
          keyRisksEnhanced,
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