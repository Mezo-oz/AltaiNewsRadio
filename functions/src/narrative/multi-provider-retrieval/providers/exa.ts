/**
 * ExaProvider - Tier B provider for semantic search (precedents, treaties)
 * @module narrative/multi-provider-retrieval/providers/exa
 */

import type { RetrievalProvider, ProviderResult, RetrievalTask, MarketContext, GlobalFullSetArtifactTypeEnum, SourceTierType, ArtifactEnvelopeType } from '../types';
import { exaApiKey, geminiApiKey } from '../config';
import { compileQuery } from '../../query-templates';

export class ExaProvider implements RetrievalProvider {
  name = 'ExaProvider';
  tier: SourceTierType = 'B';
  supports: GlobalFullSetArtifactTypeEnum[] = ['historical_precedent_summary', 'analog_timeline_stats', 'base_rate_data', 'treaty_text_reference'];
  
  isAvailable(): boolean {
    try { return !!exaApiKey.value(); } catch { return false; }
  }
  
  async retrieve(task: RetrievalTask, context: MarketContext): Promise<ProviderResult> {
    const startTime = Date.now();
    
    try {
      let apiKey: string;
      try { apiKey = exaApiKey.value(); } catch {
        return { success: false, error: 'Exa API key not configured', providerName: this.name, durationMs: Date.now() - startTime };
      }
      
      const params = task.getParams(context);
      const { query } = compileQuery(task.queryTemplateId, params);
      
      const response = await fetch('https://api.exa.ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
        body: JSON.stringify({ query, type: 'neural', numResults: 10, contents: { text: { maxCharacters: 5000 } } })
      });
      
      if (!response.ok) {
        return { success: false, error: `Exa API error: ${response.status}`, providerName: this.name, durationMs: Date.now() - startTime };
      }
      
      const data = await response.json();
      const artifact = await this.extractArtifact(task, data.results, context);
      
      if (!artifact) {
        return { success: false, error: 'Could not extract artifact from Exa results', providerName: this.name, durationMs: Date.now() - startTime };
      }
      
      return { success: true, artifact, providerName: this.name, durationMs: Date.now() - startTime };
    } catch (error: any) {
      return { success: false, error: error.message, providerName: this.name, durationMs: Date.now() - startTime };
    }
  }
  
  private async extractArtifact(task: RetrievalTask, results: any[], context: MarketContext): Promise<ArtifactEnvelopeType | null> {
    if (!results?.length) return null;
    
    try {
      const apiKey = geminiApiKey.value();
      const sourceText = results.slice(0, 5).map((r, i) => `Source ${i + 1}: ${r.title}\n${r.text?.substring(0, 1500) || ''}`).join('\n\n');
      
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `Extract ONLY facts for ${task.artifactType}:\n\n${sourceText}\n\nReturn valid JSON only.` }] }],
          generationConfig: { temperature: 0.1, maxOutputTokens: 2048 }
        })
      });
      
      if (!response.ok) return null;
      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return null;
      
      const source: Record<string, unknown> = { 
        provider: 'exa', 
        tier: 'B', 
        publisher: 'Multiple sources'
      };
      if (results[0]?.url) source.url = results[0].url;
      
      const artifact: Record<string, unknown> = {
        artifactType: task.artifactType as GlobalFullSetArtifactTypeEnum,
        scope: task.scope,
        asOf: results[0]?.publishedDate || new Date().toISOString(),
        retrievedAt: new Date().toISOString(),
        ttlDays: task.ttlDays,
        source,
        extraction: { method: 'llm_extract', extractorModel: 'gemini-2.0-flash' },
        value: JSON.parse(jsonMatch[0])
      };
      
      if (task.scope !== 'global') {
        artifact.region = context.region;
        if (task.scope === 'market') artifact.marketId = context.marketId;
      }
      
      return artifact as ArtifactEnvelopeType;
    } catch { return null; }
  }
}
