/**
 * Zod Validation Schemas
 * 
 * Runtime validation for API inputs and database objects.
 * Use these to validate data at boundaries.
 */

import { z } from 'zod';

// ============================================================
// COMMON SCHEMAS
// ============================================================

export const RegionSchema = z.enum([
  'ukraine', 'israel', 'iran', 'gaza', 'china',
  'syria', 'yemen', 'korea', 'venezuela', 'global'
]);

export const ConfidenceSchema = z.enum(['low', 'medium', 'high']);

export const SentimentSchema = z.enum(['positive', 'negative', 'neutral']);

// ============================================================
// OSINT SCHEMAS
// ============================================================

export const OSINTPacketSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1).max(500),
  summary: z.string().min(1).max(2000),
  content: z.string().max(50000).optional(),
  source: z.string().min(1),
  sourceType: z.enum(['rss', 'telegram', 'isw', 'manual', 'scraper']),
  url: z.string().url().optional(),
  region: RegionSchema,
  timestamp: z.number().int().positive(),
  reliability: z.number().min(0).max(1),
  sentiment: SentimentSchema.optional(),
  entities: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  linkedMarkets: z.array(z.string()).optional()
});

export type OSINTPacketInput = z.infer<typeof OSINTPacketSchema>;

// ============================================================
// MARKET SCHEMAS
// ============================================================

export const PolymarketOutcomeSchema = z.object({
  name: z.string(),
  price: z.number().min(0).max(1)
});

export const MarketAssessmentSchema = z.object({
  probability: z.number().min(0).max(100),
  confidence: ConfidenceSchema,
  summary: z.string().min(1).max(5000),
  reasoning: z.string().max(10000).optional(),
  keyFactors: z.array(z.string()).optional(),
  generatedAt: z.number().int().positive(),
  model: z.string(),
  intelSources: z.number().int().optional()
});

export const PolymarketMarketSchema = z.object({
  id: z.string(),
  slug: z.string(),
  question: z.string().min(1).max(500),
  description: z.string().max(5000).optional(),
  outcomes: z.array(PolymarketOutcomeSchema),
  probability: z.number().min(0).max(1),
  volume: z.number().min(0),
  liquidity: z.number().min(0),
  endDate: z.string().optional(),
  resolved: z.boolean(),
  resolution: z.enum(['YES', 'NO']).nullable().optional(),
  region: RegionSchema,
  lastUpdated: z.number().int().positive()
});

// ============================================================
// ENSEMBLE SCHEMAS
// ============================================================

export const LLMPredictionSchema = z.object({
  probability: z.number().min(0).max(1),
  confidence: ConfidenceSchema,
  reasoning: z.string().max(2000),
  model: z.string()
});

export const EnsembleWeightsSchema = z.object({
  llm_gpt4mini: z.number().min(0).max(1),
  llm_deepseek: z.number().min(0).max(1),
  llm_haiku: z.number().min(0).max(1),
  bayesian_base: z.number().min(0).max(1),
  market_momentum: z.number().min(0).max(1),
  osint_signals: z.number().min(0).max(1),
  crowd_wisdom: z.number().min(0).max(1)
}).refine(
  (weights) => {
    const sum = Object.values(weights).reduce((a, b) => a + b, 0);
    return Math.abs(sum - 1) < 0.01;
  },
  { message: 'Weights must sum to 1' }
);

export const EnsemblePredictionSchema = z.object({
  ensembleProbability: z.number().min(0).max(1),
  currentPolymarket: z.number().min(0).max(1),
  divergence: z.number(),
  modelDisagreement: z.number().min(0),
  confidence: ConfidenceSchema,
  weights: EnsembleWeightsSchema,
  timestamp: z.number().int().positive(),
  marketId: z.string()
});

// ============================================================
// API REQUEST SCHEMAS
// ============================================================

export const GetMarketRequestSchema = z.object({
  region: RegionSchema,
  marketId: z.string().min(1)
});

export const GetEnsembleRequestSchema = z.object({
  marketId: z.string().min(1),
  force: z.boolean().optional()
});

export const PaginationSchema = z.object({
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20)
});

export const DateRangeSchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional()
}).refine(
  (data) => {
    if (data.startDate && data.endDate) {
      return new Date(data.startDate) <= new Date(data.endDate);
    }
    return true;
  },
  { message: 'startDate must be before endDate' }
);

// ============================================================
// ALERT SCHEMAS
// ============================================================

export const AlertTypeSchema = z.enum([
  'divergence',
  'velocity',
  'intel_surge',
  'calibration_drift',
  'model_disagreement',
  'resolution'
]);

export const AlertSeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);

export const AlertSchema = z.object({
  id: z.string(),
  type: AlertTypeSchema,
  severity: AlertSeveritySchema,
  title: z.string().min(1).max(200),
  message: z.string().min(1).max(1000),
  marketId: z.string().optional(),
  region: RegionSchema.optional(),
  timestamp: z.number().int().positive(),
  read: z.boolean(),
  dismissed: z.boolean(),
  data: z.record(z.unknown()).optional()
});

// ============================================================
// TELEGRAM SCHEMAS
// ============================================================

export const TelegramChannelSchema = z.object({
  id: z.string(),
  username: z.string().min(1),
  title: z.string().min(1),
  region: RegionSchema,
  reliability: z.number().min(0).max(1),
  active: z.boolean(),
  lastScraped: z.number().int().positive().optional(),
  messageCount: z.number().int().optional()
});

export const AddTelegramChannelSchema = z.object({
  username: z.string().min(1).regex(/^[a-zA-Z0-9_]+$/),
  title: z.string().min(1).max(100),
  region: RegionSchema,
  reliability: z.number().min(0).max(1).default(0.5)
});

// ============================================================
// VALIDATION HELPERS
// ============================================================

/**
 * Safely validate and parse input, returning errors if invalid
 */
export function validateInput<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): { success: true; data: T } | { success: false; errors: string[] } {
  const result = schema.safeParse(data);
  
  if (result.success) {
    return { success: true, data: result.data };
  }
  
  const errors = result.error.errors.map(err => 
    `${err.path.join('.')}: ${err.message}`
  );
  
  return { success: false, errors };
}

/**
 * Validate or throw
 */
export function validateOrThrow<T>(schema: z.ZodSchema<T>, data: unknown): T {
  return schema.parse(data);
}

/**
 * Validate with default on failure
 */
export function validateWithDefault<T>(
  schema: z.ZodSchema<T>,
  data: unknown,
  defaultValue: T
): T {
  const result = schema.safeParse(data);
  return result.success ? result.data : defaultValue;
}
