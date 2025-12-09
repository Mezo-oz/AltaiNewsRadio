/**
 * Alerting System Module
 *
 * Production alerting for AIE:
 * - Discord webhook notifications
 * - Email alerts (via external service)
 * - Admin dashboard alerts
 * - Configurable thresholds
 * - Alert deduplication
 */
export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertChannel = 'discord' | 'email' | 'dashboard' | 'all';
export interface Alert {
    id: string;
    type: string;
    severity: AlertSeverity;
    title: string;
    message: string;
    details?: Record<string, any>;
    timestamp: number;
    acknowledged: boolean;
    acknowledgedAt?: number;
    acknowledgedBy?: string;
    channels: AlertChannel[];
    sent: {
        discord?: boolean;
        email?: boolean;
        dashboard: boolean;
    };
}
/**
 * Create and store an alert
 */
export declare function createAlert(type: string, severity: AlertSeverity, title: string, message: string, details?: Record<string, any>, channels?: AlertChannel[]): Promise<Alert | null>;
/**
 * Dispatch alert to all configured channels
 */
export declare function dispatchAlert(alert: Alert): Promise<void>;
/**
 * Check all thresholds and create alerts as needed
 */
export declare function checkThresholds(): Promise<{
    checked: string[];
    alertsCreated: string[];
}>;
interface DriftResult {
    hasDrift: boolean;
    severity: AlertSeverity;
    message: string;
    details: Record<string, any>;
}
/**
 * Check for ensemble prediction drift vs Polymarket
 */
export declare function checkEnsembleDrift(thresholdPercent?: number): Promise<DriftResult>;
/**
 * Get active alerts
 */
export declare const getAlerts: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Acknowledge an alert
 */
export declare const acknowledgeAlert: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Configure alert settings
 */
export declare const configureAlerts: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Test alert system
 */
export declare const testAlert: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Manual threshold check
 */
export declare const runThresholdCheck: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Get ensemble drift report
 */
export declare const getEnsembleDrift: import("firebase-functions/v2/https").HttpsFunction;
/**
 * Run threshold checks every 15 minutes
 */
export declare const scheduledThresholdCheck: import("firebase-functions/v2/scheduler").ScheduleFunction;
/**
 * Hourly ensemble drift check
 */
export declare const hourlyDriftCheck: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const dailyHealthReport: import("firebase-functions/v2/scheduler").ScheduleFunction;
export declare const getHealthReport: import("firebase-functions/v2/https").HttpsFunction;
export declare const getWhatChanged: import("firebase-functions/v2/https").HttpsFunction;
export declare const scheduledDeltaCheck: import("firebase-functions/v2/scheduler").ScheduleFunction;
export {};
//# sourceMappingURL=alerting.d.ts.map