/**
 * ARTIFACT RETRIEVER V2 — Provider-Ready
 * 
 * Retrieves factual artifacts using query templates and blueprints.
 * Designed with provider interface so Valyu can be plugged in later.
 * 
 * ARCHITECTURE:
 * 1. Take tasks from blueprint
 * 2. Compile queries from templates
 * 3. Retrieve via provider (LLM for now, Valyu later)
 * 4. Extract structured facts into typed artifact values
 * 5. Validate with Zod
 * 6. Write to RTDB
 * 
 * @version 2.0
 */

import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import { getDb } from '../utils';
import { stripUndefinedDeep } from './rtdb-utils';
import { 
  ArtifactEnvelopeType,
  MissingArtifactType,
  validateArtifactV2,
  getArtifactKey,
  createBlankEnvelope,
  ArtifactScopeType,
  SourceTierType
} from './artifact-schemas';
import { 
  RetrievalTask, 
  MarketContext,
  getBlueprintV2 
} from './information-blueprints';
import { 
  compileQuery, 
  QueryTemplateId, 
  QueryTemplateParams,
  QueryTemplate 
} from './query-templates';
import { NarrativeEventClass } from './event-classifier';

const geminiApiKey = defineSecret('GEMINI_API_KEY');

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export interface RetrievalProvider {
  name: string;
  
  /**
   * Execute a retrieval query
   */
  retrieve(
    query: string,
    constraints: RetrievalConstraints
  ): Promise<RetrievalResponse>;
}

export interface RetrievalConstraints {
  maxSources: number;
  preferredTiers: SourceTierType[];
  domainAllowlist?: string[];
  domainBlocklist?: string[];
  recencyDays: number;
  extractionHints: string[];
}

export interface RetrievalResponse {
  success: boolean;
  sources: SourceDocument[];
  error?: string;
}

export interface SourceDocument {
  url?: string;
  title?: string;
  publisher?: string;
  publishedAt?: string;
  content: string;
  tier?: SourceTierType;
}

export interface TaskResult {
  task: RetrievalTask;
  success: boolean;
  artifact?: ArtifactEnvelopeType;
  missing?: MissingArtifactType;
  error?: string;
  durationMs: number;
}

export interface BatchRetrievalResultV2 {
  marketContext: MarketContext;
  eventClass: NarrativeEventClass;
  results: TaskResult[];
  summary: {
    total: number;
    successful: number;
    failed: number;
    skipped: number;
  };
  durationMs: number;
}

// ═══════════════════════════════════════════════════════════════════════════════
// PROVIDERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * LLM-based retrieval provider (default)
 * Uses Gemini to search and extract facts
 */
export class LLMRetrievalProvider implements RetrievalProvider {
  name = 'llm';
  
  async retrieve(
    query: string,
    constraints: RetrievalConstraints
  ): Promise<RetrievalResponse> {
    try {
      const apiKey = geminiApiKey.value();
      
      const systemPrompt = `You are a research assistant retrieving factual information.

RULES:
1. Return ONLY factual information from reliable sources
2. Do NOT include predictions, forecasts, or probability estimates
3. Do NOT use words like "likely", "unlikely", "expected to", "on track to"
4. Include source attribution for each fact
5. Prefer recent information within the last ${constraints.recencyDays} days
6. Prioritize sources from: ${constraints.preferredTiers.join(', ')} tier

EXTRACTION HINTS:
${constraints.extractionHints.map(h => `- ${h}`).join('\n')}

OUTPUT FORMAT:
Return a JSON object with:
{
  "facts": [
    {
      "fact": "...",
      "source": "...",
      "date": "YYYY-MM-DD",
      "confidence": "high|medium|low"
    }
  ],
  "summary": "Brief factual summary"
}`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ 
              role: 'user', 
              parts: [{ text: `${systemPrompt}\n\nQuery: ${query}` }] 
            }],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 2048
            }
          })
        }
      );

      if (!response.ok) {
        return {
          success: false,
          sources: [],
          error: `API error: ${response.status}`
        };
      }

      const data = await response.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      
      // Parse JSON from response
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        return {
          success: false,
          sources: [],
          error: 'No valid JSON in response'
        };
      }
      
      const parsed = JSON.parse(jsonMatch[0]);
      
      // Convert to source documents - avoid undefined values
      const sources: SourceDocument[] = (parsed.facts || []).map((fact: any) => {
        const doc: SourceDocument = {
          content: fact.fact || '',
          tier: fact.confidence === 'high' ? 'A' : fact.confidence === 'medium' ? 'B' : 'C'
        };
        if (fact.source) doc.publisher = fact.source;
        if (fact.date) doc.publishedAt = fact.date;
        return doc;
      });
      
      // Add summary as a source
      if (parsed.summary) {
        sources.unshift({
          content: parsed.summary,
          tier: 'B'
        });
      }
      
      return {
        success: true,
        sources
      };
      
    } catch (error: any) {
      logger.error('[LLMProvider] Retrieval failed:', error.message);
      return {
        success: false,
        sources: [],
        error: error.message
      };
    }
  }
}

/**
 * Valyu retrieval provider (placeholder)
 * TODO: Implement when Valyu keys are available
 */
export class ValyuRetrievalProvider implements RetrievalProvider {
  name = 'valyu';
  
  async retrieve(
    query: string,
    constraints: RetrievalConstraints
  ): Promise<RetrievalResponse> {
    // Placeholder - swap in actual Valyu API when ready
    logger.warn('[ValyuProvider] Not implemented, falling back to LLM');
    
    const llmProvider = new LLMRetrievalProvider();
    return llmProvider.retrieve(query, constraints);
  }
}

/**
 * Manual data provider (for testing/seeding)
 */
export class ManualDataProvider implements RetrievalProvider {
  name = 'manual';
  private data: Map<string, SourceDocument[]> = new Map();
  
  setData(query: string, sources: SourceDocument[]): void {
    this.data.set(query, sources);
  }
  
  async retrieve(
    query: string,
    constraints: RetrievalConstraints
  ): Promise<RetrievalResponse> {
    const sources = this.data.get(query);
    if (sources) {
      return { success: true, sources };
    }
    return {
      success: false,
      sources: [],
      error: 'No manual data for query'
    };
  }
}

// Provider registry
const PROVIDERS: Record<string, RetrievalProvider> = {
  llm: new LLMRetrievalProvider(),
  valyu: new ValyuRetrievalProvider(),
  manual: new ManualDataProvider()
};

/**
 * Get a retrieval provider by name
 */
export function getProvider(name: string): RetrievalProvider {
  const provider = PROVIDERS[name];
  if (!provider) {
    logger.warn(`[Retriever] Unknown provider ${name}, using llm`);
    return PROVIDERS.llm;
  }
  return provider;
}

// ═══════════════════════════════════════════════════════════════════════════════
// ARTIFACT EXTRACTION
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extract structured artifact from sources using LLM
 */
async function extractArtifact(
  task: RetrievalTask,
  sources: SourceDocument[],
  context: MarketContext
): Promise<{ artifact?: ArtifactEnvelopeType; error?: string }> {
  try {
    const apiKey = geminiApiKey.value();
    
    const sourcesText = sources.map((s, i) => 
      `Source ${i + 1}: ${s.publisher || 'Unknown'} (${s.publishedAt || 'Unknown date'})\n${s.content}`
    ).join('\n\n');
    
    const extractionPrompt = `Extract structured data for artifact type: ${task.artifactType}

SOURCES:
${sourcesText}

RULES:
1. Extract ONLY facts present in sources
2. Do NOT add information not in sources
3. Do NOT use probability language
4. Use ISO date format (YYYY-MM-DD)
5. Return valid JSON matching the artifact schema

Return a JSON object with the extracted value for this artifact type.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ 
            role: 'user', 
            parts: [{ text: extractionPrompt }] 
          }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 2048
          }
        })
      }
    );

    if (!response.ok) {
      return { error: `Extraction API error: ${response.status}` };
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      return { error: 'No valid JSON in extraction response' };
    }
    
    const extractedValue = JSON.parse(jsonMatch[0]);
    
    // Build artifact envelope WITHOUT undefined values
    const now = new Date().toISOString();
    const artifact: Record<string, unknown> = {
      artifactType: task.artifactType,
      scope: task.scope,
      asOf: sources[0]?.publishedAt || now,
      retrievedAt: now,
      ttlDays: task.ttlDays,
      source: {
        provider: 'llm',
        tier: sources[0]?.tier || 'C'
      },
      extraction: {
        method: 'llm_extract',
        extractorModel: 'gemini-2.0-flash'
      },
      value: extractedValue
    };
    
    // CRITICAL: Only add region/marketId for non-global scope
    if (task.scope !== 'global') {
      artifact.region = context.region;
      if (task.scope === 'market') artifact.marketId = context.marketId;
    }
    
    // Add optional source fields only if present
    if (sources[0]?.publisher) (artifact.source as Record<string, unknown>).publisher = sources[0].publisher;
    if (sources[0]?.publishedAt) (artifact.source as Record<string, unknown>).publishedAt = sources[0].publishedAt;
    
    // Validate
    const validation = validateArtifactV2(task.artifactType, artifact as ArtifactEnvelopeType);
    if (!validation.valid) {
      logger.warn(`[Retriever] Artifact validation warnings:`, validation.errors);
      // Continue anyway - validation warnings don't block
    }
    
    return { artifact: artifact as ArtifactEnvelopeType };
    
  } catch (error: any) {
    logger.error('[Retriever] Extraction failed:', error.message);
    return { error: error.message };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN RETRIEVAL FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Execute a single retrieval task
 */
export async function executeTask(
  task: RetrievalTask,
  context: MarketContext,
  providerName: string = 'llm'
): Promise<TaskResult> {
  const startTime = Date.now();
  
  try {
    // Compile query
    const params = task.getParams(context);
    const { query, template } = compileQuery(task.queryTemplateId, params);
    
    logger.info(`[Retriever] Executing task ${task.artifactType} with query: ${query.substring(0, 100)}...`);
    
    // Get provider
    const provider = getProvider(providerName);
    
    // Build constraints
    const constraints: RetrievalConstraints = {
      maxSources: template.maxSources,
      preferredTiers: task.tierPreferences,
      domainAllowlist: template.domainAllowlist,
      domainBlocklist: template.domainBlocklist,
      recencyDays: template.defaultRecencyDays,
      extractionHints: template.extractionHints
    };
    
    // Retrieve
    const response = await provider.retrieve(query, constraints);
    
    if (!response.success || response.sources.length === 0) {
      return {
        task,
        success: false,
        missing: {
          artifactType: task.artifactType,
          scope: task.scope,
          region: context.region,
          marketId: context.marketId,
          status: 'UNRETRIEVABLE',
          required: task.required,
          reason: response.error || 'No sources found',
          whyItMatters: task.whyItMatters,
          lastAttemptedAt: new Date().toISOString()
        },
        error: response.error,
        durationMs: Date.now() - startTime
      };
    }
    
    // Extract artifact
    const { artifact, error: extractionError } = await extractArtifact(
      task,
      response.sources,
      context
    );
    
    if (!artifact) {
      return {
        task,
        success: false,
        missing: {
          artifactType: task.artifactType,
          scope: task.scope,
          region: context.region,
          marketId: context.marketId,
          status: 'UNRETRIEVABLE',
          required: task.required,
          reason: extractionError || 'Extraction failed',
          whyItMatters: task.whyItMatters,
          lastAttemptedAt: new Date().toISOString()
        },
        error: extractionError,
        durationMs: Date.now() - startTime
      };
    }
    
    // Store artifact
    await storeArtifactV2(artifact, context);
    
    logger.info(`[Retriever] Successfully retrieved ${task.artifactType}`);
    
    return {
      task,
      success: true,
      artifact,
      durationMs: Date.now() - startTime
    };
    
  } catch (error: any) {
    logger.error(`[Retriever] Task ${task.artifactType} failed:`, error.message);
    
    return {
      task,
      success: false,
      missing: {
        artifactType: task.artifactType,
        scope: task.scope,
        region: context.region,
        marketId: context.marketId,
        status: 'UNRETRIEVABLE',
        required: task.required,
        reason: error.message,
        whyItMatters: task.whyItMatters,
        lastAttemptedAt: new Date().toISOString()
      },
      error: error.message,
      durationMs: Date.now() - startTime
    };
  }
}

/**
 * Execute all retrieval tasks for an event class
 */
export async function executeAllTasks(
  context: MarketContext,
  options: {
    providerName?: string;
    skipCached?: boolean;
    requiredOnly?: boolean;
  } = {}
): Promise<BatchRetrievalResultV2> {
  const { 
    providerName = 'llm',
    skipCached = true,
    requiredOnly = false 
  } = options;
  
  const startTime = Date.now();
  const blueprint = getBlueprintV2(context.eventClass);
  
  let tasks = blueprint.retrievalTasks;
  if (requiredOnly) {
    tasks = tasks.filter(t => t.required);
  }
  
  const results: TaskResult[] = [];
  let skipped = 0;
  
  for (const task of tasks) {
    // Check cache if skipCached
    if (skipCached) {
      const cached = await getCachedArtifact(task, context);
      if (cached) {
        logger.info(`[Retriever] Using cached ${task.artifactType}`);
        results.push({
          task,
          success: true,
          artifact: cached,
          durationMs: 0
        });
        skipped++;
        continue;
      }
    }
    
    // Execute task
    const result = await executeTask(task, context, providerName);
    results.push(result);
    
    // Rate limit between tasks
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  const successful = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;
  
  // Log retrieval
  await logRetrievalRun(context, results);
  
  return {
    marketContext: context,
    eventClass: context.eventClass,
    results,
    summary: {
      total: tasks.length,
      successful,
      failed,
      skipped
    },
    durationMs: Date.now() - startTime
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Store artifact to RTDB
 */
export async function storeArtifactV2(
  artifact: ArtifactEnvelopeType,
  context: MarketContext
): Promise<void> {
  const db = getDb();
  
  let path: string;
  
  if (artifact.scope === 'global') {
    // Global artifacts use daily bucket
    const date = new Date().toISOString().split('T')[0];
    path = getArtifactKey(artifact.artifactType, 'global', undefined, undefined, 'daily', date);
  } else if (artifact.scope === 'region') {
    path = getArtifactKey(artifact.artifactType, 'region', context.region);
  } else {
    path = getArtifactKey(artifact.artifactType, 'market', context.region, context.marketId);
  }
  
  await db.ref(path).set(stripUndefinedDeep(artifact));
  logger.info(`[Retriever] Stored artifact at ${path}`);
}

/**
 * Get cached artifact if fresh
 */
export async function getCachedArtifact(
  task: RetrievalTask,
  context: MarketContext
): Promise<ArtifactEnvelopeType | null> {
  const db = getDb();
  
  let path: string;
  
  if (task.scope === 'global') {
    // Check latest daily bucket
    const date = new Date().toISOString().split('T')[0];
    path = getArtifactKey(task.artifactType, 'global', undefined, undefined, 'daily', date);
  } else if (task.scope === 'region') {
    path = getArtifactKey(task.artifactType, 'region', context.region);
  } else {
    path = getArtifactKey(task.artifactType, 'market', context.region, context.marketId);
  }
  
  const snapshot = await db.ref(path).once('value');
  if (!snapshot.exists()) {
    return null;
  }
  
  const artifact = snapshot.val() as ArtifactEnvelopeType;
  
  // Check freshness
  if (task.ttlDays !== null) {
    const asOf = new Date(artifact.asOf);
    const now = new Date();
    const daysDiff = (now.getTime() - asOf.getTime()) / (1000 * 60 * 60 * 24);
    
    if (daysDiff > task.ttlDays) {
      return null; // Stale
    }
  }
  
  return artifact;
}

/**
 * Log retrieval run for audit
 */
async function logRetrievalRun(
  context: MarketContext,
  results: TaskResult[]
): Promise<void> {
  const db = getDb();
  const runId = `run_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  const logEntry = {
    runId,
    marketId: context.marketId,
    region: context.region,
    eventClass: context.eventClass,
    timestamp: new Date().toISOString(),
    results: results.map(r => {
      const entry: Record<string, unknown> = {
        artifactType: r.task.artifactType,
        success: r.success,
        durationMs: r.durationMs
      };
      // Only add error if present
      if (r.error) entry.error = r.error;
      return entry;
    }),
    summary: {
      total: results.length,
      successful: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length
    }
  };
  
  await db.ref(`narratives/retrieval_logs/${context.region}/${context.marketId}/${runId}`).set(stripUndefinedDeep(logEntry));
}

// ═══════════════════════════════════════════════════════════════════════════════
// BACKWARD-COMPATIBLE ALIASES
// ═══════════════════════════════════════════════════════════════════════════════

/** @deprecated Use executeAllTasks instead */
export const retrieveArtifacts = executeAllTasks;

/** @deprecated Use MarketContext from information-blueprints */
export type RetrievalContext = import('./information-blueprints').MarketContext;

/** @deprecated Use BatchRetrievalResultV2 instead */
export type BatchRetrievalResult = BatchRetrievalResultV2;

/** @deprecated Use storeArtifactV2 instead */
export const storeArtifact = storeArtifactV2;

/** Check if content contains forbidden language */
export function containsForbiddenContent(text: string): { forbidden: boolean; violations: string[] } {
  const forbiddenPatterns = [
    { pattern: /\b(?:will|would|shall)\s+(?:likely|probably|definitely|certainly)\b/i, name: 'prediction language' },
    { pattern: /\b(?:guaranteed|certain|inevitable)\b/i, name: 'certainty language' },
    { pattern: /\bprediction[s]?\b/i, name: 'prediction term' },
    { pattern: /\bforecast[s]?\b/i, name: 'forecast term' },
    { pattern: /\b(?:we predict|we forecast|we expect)\b/i, name: 'predictive assertion' }
  ];
  
  const violations: string[] = [];
  for (const { pattern, name } of forbiddenPatterns) {
    if (pattern.test(text)) {
      violations.push(`Contains ${name}`);
    }
  }
  
  return {
    forbidden: violations.length > 0,
    violations
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS (all items exported inline above)
// ═══════════════════════════════════════════════════════════════════════════════
