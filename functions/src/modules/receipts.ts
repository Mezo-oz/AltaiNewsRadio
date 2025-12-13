/**
 * Execution Receipts - Cryptographic Pipeline Audit Trail
 * 
 * Emits hash-linked receipts for every critical pipeline step.
 * Receipts are stored in Firebase and hashes are sent to PoA chain.
 * 
 * Add to: functions/src/modules/receipts.ts
 */

import { createHash } from 'crypto';
import { logger } from 'firebase-functions';
import { getDb } from '../utils';

// ============================================================
// RECEIPT TYPES
// ============================================================

export type ReceiptType = 
  | 'SCRAPER_RUN'
  | 'RSS_INGESTION'
  | 'TELEGRAM_INGESTION'
  | 'LLM_ASSESSMENT'
  | 'DEEP_ASSESSMENT_V2'
  | 'RESOLUTION_PROCESSED'
  | 'CALIBRATION_UPDATE'
  | 'POLYMARKET_REFRESH'
  | 'SMART_TRIGGER'
  | 'SYSTEM_HEARTBEAT';

export type Component = 
  | 'scrapers'
  | 'rss-feeds'
  | 'telegram-api'
  | 'assessments'
  | 'deepAssessmentV2'
  | 'resolutions'
  | 'calibration'
  | 'polymarket'
  | 'smartTrigger'
  | 'system';

export interface ExecutionReceipt {
  // Identity
  receiptId: string;
  receiptType: ReceiptType;
  component: Component;
  runId: string;
  
  // Execution details
  functionName: string;
  startTime: number;
  endTime: number;
  durationMs: number;
  success: boolean;
  errorMessage?: string;
  
  // Hashes for integrity
  codeHash: string;        // Hash of function version/commit
  inputHash: string;       // Hash of inputs
  outputHash: string;      // Hash of outputs
  
  // Metrics
  metrics: {
    itemsProcessed?: number;
    itemsSucceeded?: number;
    itemsFailed?: number;
    bytesProcessed?: number;
    apiCallsMade?: number;
    tokensUsed?: number;
    [key: string]: any;
  };
  
  // Context
  region?: string;
  marketId?: string;
  triggeredBy?: string;
  
  // Chain linking
  previousReceiptHash?: string;
  receiptHash: string;
}

export interface ReceiptBlock {
  blockNumber: number;
  timestamp: number;
  receipts: string[];  // Array of receipt hashes
  previousBlockHash: string;
  blockHash: string;
  validatorSignature?: string;
}

// ============================================================
// HASHING UTILITIES
// ============================================================

/**
 * Create SHA-256 hash of any data
 */
export function sha256(data: any): string {
  const str = typeof data === 'string' ? data : JSON.stringify(data);
  return createHash('sha256').update(str).digest('hex');
}

/**
 * Hash function code/version for drift detection
 */
export function hashFunctionVersion(functionName: string, version: string = '1.0.0'): string {
  // In production, this would hash actual code or use git commit
  return sha256({ functionName, version, timestamp: Date.now() - (Date.now() % 86400000) });
}

/**
 * Generate unique receipt ID
 */
function generateReceiptId(type: ReceiptType, runId: string): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  return `${type}-${runId}-${timestamp}-${random}`;
}

// ============================================================
// RECEIPT EMITTER CLASS
// ============================================================

export class ReceiptEmitter {
  private db: any;
  private receiptType: ReceiptType;
  private component: Component;
  private functionName: string;
  private runId: string;
  private startTime: number;
  private inputs: any;
  private codeVersion: string;
  
  constructor(config: {
    receiptType: ReceiptType;
    component: Component;
    functionName: string;
    runId?: string;
    codeVersion?: string;
  }) {
    this.db = getDb();
    this.receiptType = config.receiptType;
    this.component = config.component;
    this.functionName = config.functionName;
    this.runId = config.runId || new Date().toISOString();
    this.codeVersion = config.codeVersion || '1.0.0';
    this.startTime = Date.now();
    this.inputs = {};
  }
  
  /**
   * Record inputs for hashing
   */
  recordInputs(inputs: any): void {
    this.inputs = inputs;
  }
  
  /**
   * Emit successful execution receipt
   */
  async emitSuccess(outputs: any, metrics: ExecutionReceipt['metrics'] = {}): Promise<ExecutionReceipt> {
    return this.emit(true, outputs, metrics);
  }
  
  /**
   * Emit failed execution receipt
   */
  async emitFailure(error: Error | string, partialOutputs?: any, metrics: ExecutionReceipt['metrics'] = {}): Promise<ExecutionReceipt> {
    const errorMessage = error instanceof Error ? error.message : error;
    return this.emit(false, partialOutputs || {}, metrics, errorMessage);
  }
  
  /**
   * Core emit function
   */
  private async emit(
    success: boolean, 
    outputs: any, 
    metrics: ExecutionReceipt['metrics'],
    errorMessage?: string
  ): Promise<ExecutionReceipt> {
    const endTime = Date.now();
    
    // Get previous receipt hash for chain linking
    const previousReceiptHash = await this.getPreviousReceiptHash();
    
    // Build receipt (without final hash)
    const receiptData = {
      receiptId: generateReceiptId(this.receiptType, this.runId),
      receiptType: this.receiptType,
      component: this.component,
      runId: this.runId,
      functionName: this.functionName,
      startTime: this.startTime,
      endTime,
      durationMs: endTime - this.startTime,
      success,
      errorMessage,
      codeHash: hashFunctionVersion(this.functionName, this.codeVersion),
      inputHash: sha256(this.inputs),
      outputHash: sha256(outputs),
      metrics,
      previousReceiptHash
    };
    
    // Calculate receipt hash (includes all fields)
    const receiptHash = sha256(receiptData);
    
    const receipt: ExecutionReceipt = {
      ...receiptData,
      receiptHash
    };
    
    // Store receipt
    await this.storeReceipt(receipt);
    
    // Log for debugging
    logger.info(`[Receipt] ${this.receiptType} | ${success ? 'SUCCESS' : 'FAILED'} | ${receipt.durationMs}ms | ${receiptHash.substring(0, 16)}...`);
    
    return receipt;
  }
  
  /**
   * Get the previous receipt hash for this component
   */
  private async getPreviousReceiptHash(): Promise<string | undefined> {
    try {
      const snap = await this.db.ref(`receipts/${this.component}`)
        .orderByChild('endTime')
        .limitToLast(1)
        .once('value');
      
      const data = snap.val();
      if (data) {
        const lastReceipt = Object.values(data)[0] as ExecutionReceipt;
        return lastReceipt.receiptHash;
      }
    } catch (error) {
      logger.warn('[Receipt] Could not fetch previous receipt hash');
    }
    return undefined;
  }
  
  /**
   * Store receipt in Firebase
   */
  private async storeReceipt(receipt: ExecutionReceipt): Promise<void> {
    const receiptPath = `receipts/${this.component}/${receipt.receiptId}`;
    const latestPath = `receipts/_latest/${this.component}`;
    const hashIndexPath = `receipts/_byHash/${receipt.receiptHash}`;
    
    await Promise.all([
      // Store full receipt
      this.db.ref(receiptPath).set(receipt),
      
      // Update latest pointer
      this.db.ref(latestPath).set({
        receiptId: receipt.receiptId,
        receiptHash: receipt.receiptHash,
        timestamp: receipt.endTime,
        success: receipt.success
      }),
      
      // Index by hash for verification
      this.db.ref(hashIndexPath).set({
        receiptId: receipt.receiptId,
        component: this.component,
        timestamp: receipt.endTime
      }),
      
      // Add to pending block queue
      this.db.ref(`receipts/_pendingBlock`).push({
        receiptHash: receipt.receiptHash,
        component: this.component,
        timestamp: receipt.endTime
      })
    ]);
  }
}

// ============================================================
// CONVENIENCE WRAPPERS
// ============================================================

/**
 * Wrap a function execution with automatic receipt emission
 */
export async function withReceipt<T>(
  config: {
    receiptType: ReceiptType;
    component: Component;
    functionName: string;
    inputs?: any;
    runId?: string;
  },
  fn: () => Promise<{ outputs: T; metrics?: ExecutionReceipt['metrics'] }>
): Promise<{ result: T; receipt: ExecutionReceipt }> {
  const emitter = new ReceiptEmitter(config);
  emitter.recordInputs(config.inputs || {});
  
  try {
    const { outputs, metrics } = await fn();
    const receipt = await emitter.emitSuccess(outputs, metrics);
    return { result: outputs, receipt };
  } catch (error: any) {
    const receipt = await emitter.emitFailure(error);
    throw error;  // Re-throw after recording
  }
}

// ============================================================
// HEARTBEAT RECEIPT
// ============================================================

/**
 * Emit a system heartbeat receipt
 * Call this from a scheduled function every 5-15 minutes
 */
export async function emitHeartbeat(): Promise<ExecutionReceipt> {
  const db = getDb();
  
  // Gather system health metrics
  const [
    latestScraperSnap,
    latestAssessmentSnap,
    latestPolymarketSnap
  ] = await Promise.all([
    db.ref('receipts/_latest/scrapers').once('value'),
    db.ref('receipts/_latest/deepAssessmentV2').once('value'),
    db.ref('receipts/_latest/polymarket').once('value')
  ]);
  
  const metrics = {
    scraperLastRun: latestScraperSnap.val()?.timestamp || 0,
    assessmentLastRun: latestAssessmentSnap.val()?.timestamp || 0,
    polymarketLastRun: latestPolymarketSnap.val()?.timestamp || 0,
    memoryUsage: process.memoryUsage().heapUsed,
    uptime: process.uptime()
  };
  
  const emitter = new ReceiptEmitter({
    receiptType: 'SYSTEM_HEARTBEAT',
    component: 'system',
    functionName: 'heartbeat'
  });
  
  return emitter.emitSuccess({ status: 'alive' }, metrics);
}

// ============================================================
// VERIFICATION UTILITIES
// ============================================================

/**
 * Verify a receipt hash matches its contents
 */
export function verifyReceiptIntegrity(receipt: ExecutionReceipt): boolean {
  const { receiptHash, ...receiptData } = receipt;
  const calculatedHash = sha256(receiptData);
  return calculatedHash === receiptHash;
}

/**
 * Verify chain of receipts for a component
 */
export async function verifyReceiptChain(component: Component, limit: number = 100): Promise<{
  valid: boolean;
  checkedCount: number;
  brokenAt?: string;
  issues: string[];
}> {
  const db = getDb();
  const issues: string[] = [];
  
  const snap = await db.ref(`receipts/${component}`)
    .orderByChild('endTime')
    .limitToLast(limit)
    .once('value');
  
  const receipts = snap.val() 
    ? Object.values(snap.val()) as ExecutionReceipt[]
    : [];
  
  // Sort by time
  receipts.sort((a, b) => a.endTime - b.endTime);
  
  let previousHash: string | undefined;
  
  for (const receipt of receipts) {
    // Check hash integrity
    if (!verifyReceiptIntegrity(receipt)) {
      issues.push(`Receipt ${receipt.receiptId} hash mismatch - possible tampering`);
      return { valid: false, checkedCount: receipts.indexOf(receipt), brokenAt: receipt.receiptId, issues };
    }
    
    // Check chain linking
    if (previousHash && receipt.previousReceiptHash !== previousHash) {
      issues.push(`Chain break at ${receipt.receiptId} - expected ${previousHash}, got ${receipt.previousReceiptHash}`);
      return { valid: false, checkedCount: receipts.indexOf(receipt), brokenAt: receipt.receiptId, issues };
    }
    
    previousHash = receipt.receiptHash;
  }
  
  return { valid: true, checkedCount: receipts.length, issues };
}

// ============================================================
// EXPECTED CADENCE MONITORING
// ============================================================

export interface CadenceExpectation {
  component: Component;
  receiptType: ReceiptType;
  expectedIntervalMs: number;
  graceMs: number;
}

export const EXPECTED_CADENCES: CadenceExpectation[] = [
  { component: 'scrapers', receiptType: 'SCRAPER_RUN', expectedIntervalMs: 24 * 60 * 60 * 1000, graceMs: 2 * 60 * 60 * 1000 },
  { component: 'rss-feeds', receiptType: 'RSS_INGESTION', expectedIntervalMs: 60 * 60 * 1000, graceMs: 15 * 60 * 1000 },
  { component: 'telegram-api', receiptType: 'TELEGRAM_INGESTION', expectedIntervalMs: 60 * 60 * 1000, graceMs: 15 * 60 * 1000 },
  { component: 'polymarket', receiptType: 'POLYMARKET_REFRESH', expectedIntervalMs: 60 * 60 * 1000, graceMs: 15 * 60 * 1000 },
  { component: 'system', receiptType: 'SYSTEM_HEARTBEAT', expectedIntervalMs: 15 * 60 * 1000, graceMs: 5 * 60 * 1000 },
];

/**
 * Check if any components are overdue
 */
export async function checkCadenceViolations(): Promise<{
  violations: { component: Component; lastRun: number; overdueBy: number }[];
  healthy: Component[];
}> {
  const db = getDb();
  const now = Date.now();
  const violations: { component: Component; lastRun: number; overdueBy: number }[] = [];
  const healthy: Component[] = [];
  
  for (const expectation of EXPECTED_CADENCES) {
    const snap = await db.ref(`receipts/_latest/${expectation.component}`).once('value');
    const latest = snap.val();
    
    const lastRun = latest?.timestamp || 0;
    const deadline = lastRun + expectation.expectedIntervalMs + expectation.graceMs;
    
    if (now > deadline) {
      violations.push({
        component: expectation.component,
        lastRun,
        overdueBy: now - deadline
      });
    } else {
      healthy.push(expectation.component);
    }
  }
  
  return { violations, healthy };
}
