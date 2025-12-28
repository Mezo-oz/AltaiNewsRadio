/**
 * Execution Receipts - Cryptographic Pipeline Audit Trail
 *
 * Emits hash-linked receipts for every critical pipeline step.
 * Receipts are stored in Firebase and hashes are sent to PoA chain.
 *
 * Add to: functions/src/modules/receipts.ts
 */
export type ReceiptType = 'SCRAPER_RUN' | 'RSS_INGESTION' | 'TELEGRAM_INGESTION' | 'LLM_ASSESSMENT' | 'DEEP_ASSESSMENT_V2' | 'RESOLUTION_PROCESSED' | 'CALIBRATION_UPDATE' | 'POLYMARKET_REFRESH' | 'SMART_TRIGGER' | 'SYSTEM_HEARTBEAT';
export type Component = 'scrapers' | 'rss-feeds' | 'telegram-api' | 'assessments' | 'deepAssessmentV2' | 'resolutions' | 'calibration' | 'polymarket' | 'smartTrigger' | 'system';
export interface ExecutionReceipt {
    receiptId: string;
    receiptType: ReceiptType;
    component: Component;
    runId: string;
    functionName: string;
    startTime: number;
    endTime: number;
    durationMs: number;
    success: boolean;
    errorMessage?: string;
    codeHash: string;
    inputHash: string;
    outputHash: string;
    metrics: {
        itemsProcessed?: number;
        itemsSucceeded?: number;
        itemsFailed?: number;
        bytesProcessed?: number;
        apiCallsMade?: number;
        tokensUsed?: number;
        [key: string]: any;
    };
    region?: string;
    marketId?: string;
    triggeredBy?: string;
    previousReceiptHash?: string;
    receiptHash: string;
}
export interface ReceiptBlock {
    blockNumber: number;
    timestamp: number;
    receipts: string[];
    previousBlockHash: string;
    blockHash: string;
    validatorSignature?: string;
}
/**
 * Create SHA-256 hash of any data
 */
export declare function sha256(data: any): string;
/**
 * Hash function code/version for drift detection
 */
export declare function hashFunctionVersion(functionName: string, version?: string): string;
export declare class ReceiptEmitter {
    private db;
    private receiptType;
    private component;
    private functionName;
    private runId;
    private startTime;
    private inputs;
    private codeVersion;
    constructor(config: {
        receiptType: ReceiptType;
        component: Component;
        functionName: string;
        runId?: string;
        codeVersion?: string;
    });
    /**
     * Record inputs for hashing
     */
    recordInputs(inputs: any): void;
    /**
     * Emit successful execution receipt
     */
    emitSuccess(outputs: any, metrics?: ExecutionReceipt['metrics']): Promise<ExecutionReceipt>;
    /**
     * Emit failed execution receipt
     */
    emitFailure(error: Error | string, partialOutputs?: any, metrics?: ExecutionReceipt['metrics']): Promise<ExecutionReceipt>;
    /**
     * Core emit function
     */
    private emit;
    /**
     * Get the previous receipt hash for this component
     */
    private getPreviousReceiptHash;
    /**
     * Store receipt in Firebase
     */
    private storeReceipt;
}
/**
 * Wrap a function execution with automatic receipt emission
 */
export declare function withReceipt<T>(config: {
    receiptType: ReceiptType;
    component: Component;
    functionName: string;
    inputs?: any;
    runId?: string;
}, fn: () => Promise<{
    outputs: T;
    metrics?: ExecutionReceipt['metrics'];
}>): Promise<{
    result: T;
    receipt: ExecutionReceipt;
}>;
/**
 * Emit a system heartbeat receipt
 * Call this from a scheduled function every 5-15 minutes
 */
export declare function emitHeartbeat(): Promise<ExecutionReceipt>;
/**
 * Verify a receipt hash matches its contents
 */
export declare function verifyReceiptIntegrity(receipt: ExecutionReceipt): boolean;
/**
 * Verify chain of receipts for a component
 */
export declare function verifyReceiptChain(component: Component, limit?: number): Promise<{
    valid: boolean;
    checkedCount: number;
    brokenAt?: string;
    issues: string[];
}>;
export interface CadenceExpectation {
    component: Component;
    receiptType: ReceiptType;
    expectedIntervalMs: number;
    graceMs: number;
}
export declare const EXPECTED_CADENCES: CadenceExpectation[];
/**
 * Check if any components are overdue
 */
export declare function checkCadenceViolations(): Promise<{
    violations: {
        component: Component;
        lastRun: number;
        overdueBy: number;
    }[];
    healthy: Component[];
}>;
//# sourceMappingURL=receipts.d.ts.map