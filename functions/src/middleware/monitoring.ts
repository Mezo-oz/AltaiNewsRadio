/**
 * Monitoring & Alerting
 * 
 * Structured logs for:
 * - Rate limit blocks
 * - Auth failures
 * - Premium gating
 * - LLM calls (counts + cost estimates)
 * 
 * Alerts via Discord for:
 * - Request spikes
 * - Error spikes
 * - LLM spend thresholds
 */

import { logger } from 'firebase-functions';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const firestore = getFirestore();

// Discord webhook for ops alerts
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK_INGESTION || '';

// ============================================================
// STRUCTURED LOGGING
// ============================================================

interface BaseLogEvent {
  timestamp: number;
  service: string;
  environment: string;
}

interface RateLimitEvent extends BaseLogEvent {
  type: 'rate_limit';
  policy: string;
  identifier: string;  // Hashed IP or UID
  blocked: boolean;
  remaining: number;
}

interface AuthEvent extends BaseLogEvent {
  type: 'auth_failure' | 'auth_success';
  uid?: string;
  reason?: string;
  endpoint: string;
}

interface PremiumGateEvent extends BaseLogEvent {
  type: 'premium_gate';
  uid: string;
  allowed: boolean;
  endpoint: string;
}

interface LLMCallEvent extends BaseLogEvent {
  type: 'llm_call';
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCost: number;
  latencyMs: number;
  success: boolean;
  uid?: string;
  endpoint: string;
}

interface ErrorEvent extends BaseLogEvent {
  type: 'error';
  errorCode: string;
  errorMessage: string;
  endpoint: string;
  stack?: string;
}

type LogEvent = RateLimitEvent | AuthEvent | PremiumGateEvent | LLMCallEvent | ErrorEvent;

/**
 * Log structured event
 */
function logEvent(event: LogEvent): void {
  // Add common fields
  const enriched = {
    ...event,
    timestamp: Date.now(),
    environment: process.env.NODE_ENV || 'development'
  };
  
  // Log to Cloud Logging (structured)
  logger.info(JSON.stringify(enriched));
  
  // Also write to Firestore for querying (optional, disable if cost concern)
  if (event.type === 'error' || event.type === 'llm_call') {
    writeToFirestore(enriched).catch(() => {});
  }
}

/**
 * Write critical events to Firestore for querying
 */
async function writeToFirestore(event: LogEvent): Promise<void> {
  try {
    await firestore.collection('monitoring_events').add({
      ...event,
      createdAt: FieldValue.serverTimestamp()
    });
  } catch (error) {
    // Don't log recursively
  }
}

// ============================================================
// EVENT LOGGERS
// ============================================================

export function logRateLimit(params: {
  policy: string;
  identifier: string;
  blocked: boolean;
  remaining: number;
}): void {
  logEvent({
    type: 'rate_limit',
    service: 'api',
    ...params
  } as RateLimitEvent);
}

export function logAuthFailure(params: {
  reason: string;
  endpoint: string;
  uid?: string;
}): void {
  logEvent({
    type: 'auth_failure',
    service: 'auth',
    ...params
  } as AuthEvent);
}

export function logAuthSuccess(params: {
  uid: string;
  endpoint: string;
}): void {
  logEvent({
    type: 'auth_success',
    service: 'auth',
    ...params
  } as AuthEvent);
}

export function logPremiumGate(params: {
  uid: string;
  allowed: boolean;
  endpoint: string;
}): void {
  logEvent({
    type: 'premium_gate',
    service: 'billing',
    ...params
  } as PremiumGateEvent);
}

export function logLLMCall(params: {
  model: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  success: boolean;
  uid?: string;
  endpoint: string;
}): void {
  const totalTokens = params.promptTokens + params.completionTokens;
  
  // Estimate cost (rough, update with actual pricing)
  const costPer1kTokens: Record<string, number> = {
    'gemini-1.5-pro': 0.00125,
    'gemini-1.5-flash': 0.000075,
    'gpt-4-turbo': 0.01,
    'gpt-4o': 0.005,
    'gpt-3.5-turbo': 0.0005
  };
  
  const rate = costPer1kTokens[params.model] || 0.001;
  const estimatedCost = (totalTokens / 1000) * rate;
  
  logEvent({
    type: 'llm_call',
    service: 'llm',
    totalTokens,
    estimatedCost,
    ...params
  } as LLMCallEvent);
  
  // Update daily cost tracker
  updateDailyCost(estimatedCost).catch(() => {});
}

export function logError(params: {
  errorCode: string;
  errorMessage: string;
  endpoint: string;
  stack?: string;
}): void {
  logEvent({
    type: 'error',
    service: 'api',
    ...params
  } as ErrorEvent);
}

// ============================================================
// COST TRACKING
// ============================================================

/**
 * Update daily LLM cost counter
 */
async function updateDailyCost(cost: number): Promise<void> {
  const today = new Date().toISOString().split('T')[0];
  const docRef = firestore.doc(`monitoring_daily/${today}`);
  
  try {
    await firestore.runTransaction(async (tx) => {
      const doc = await tx.get(docRef);
      
      if (doc.exists) {
        tx.update(docRef, {
          llmCost: FieldValue.increment(cost),
          llmCalls: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp()
        });
      } else {
        tx.set(docRef, {
          date: today,
          llmCost: cost,
          llmCalls: 1,
          errors: 0,
          rateLimitBlocks: 0,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    });
  } catch (error) {
    // Non-critical
  }
}

/**
 * Get daily cost summary
 */
export async function getDailyCost(date?: string): Promise<{
  llmCost: number;
  llmCalls: number;
  errors: number;
} | null> {
  const targetDate = date || new Date().toISOString().split('T')[0];
  
  try {
    const doc = await firestore.doc(`monitoring_daily/${targetDate}`).get();
    return doc.exists ? doc.data() as any : null;
  } catch {
    return null;
  }
}

// ============================================================
// ALERTING
// ============================================================

/**
 * Send alert to Discord
 */
async function sendDiscordAlert(
  title: string,
  message: string,
  color: number = 0xFF0000
): Promise<void> {
  if (!DISCORD_WEBHOOK) return;
  
  try {
    await fetch(DISCORD_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        embeds: [{
          title,
          description: message.slice(0, 4000),
          color,
          timestamp: new Date().toISOString(),
          footer: { text: 'ALTAI Monitoring' }
        }]
      })
    });
  } catch (error) {
    logger.error('[Monitoring] Failed to send Discord alert');
  }
}

/**
 * Check and alert on thresholds
 * Run this periodically (e.g., every hour)
 */
export async function checkAlertThresholds(): Promise<void> {
  const today = new Date().toISOString().split('T')[0];
  const stats = await getDailyCost(today);
  
  if (!stats) return;
  
  // LLM cost threshold ($10/day default)
  const LLM_COST_THRESHOLD = parseFloat(process.env.LLM_COST_ALERT_THRESHOLD || '10');
  if (stats.llmCost > LLM_COST_THRESHOLD) {
    await sendDiscordAlert(
      '💸 LLM Cost Alert',
      `Daily LLM cost has exceeded $${LLM_COST_THRESHOLD}.\n\nCurrent: $${stats.llmCost.toFixed(2)}\nCalls: ${stats.llmCalls}`,
      0xFF8C00
    );
  }
  
  // Error spike threshold
  const ERROR_THRESHOLD = parseInt(process.env.ERROR_ALERT_THRESHOLD || '100', 10);
  if (stats.errors > ERROR_THRESHOLD) {
    await sendDiscordAlert(
      '🚨 Error Spike Alert',
      `Daily error count has exceeded ${ERROR_THRESHOLD}.\n\nCurrent: ${stats.errors}`,
      0xFF0000
    );
  }
}

/**
 * Alert on immediate critical errors
 */
export async function alertCriticalError(
  errorCode: string,
  message: string,
  context?: object
): Promise<void> {
  await sendDiscordAlert(
    `🚨 Critical Error: ${errorCode}`,
    `${message}\n\n\`\`\`json\n${JSON.stringify(context || {}, null, 2).slice(0, 1500)}\n\`\`\``,
    0xFF0000
  );
}

/**
 * Alert on security events
 */
export async function alertSecurityEvent(
  eventType: string,
  details: object
): Promise<void> {
  await sendDiscordAlert(
    `🔐 Security Event: ${eventType}`,
    `\`\`\`json\n${JSON.stringify(details, null, 2).slice(0, 1500)}\n\`\`\``,
    0xFF00FF
  );
}