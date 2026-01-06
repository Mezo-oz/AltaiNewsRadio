/**
 * ALERTING SYSTEM
 *
 * Sends alerts to Slack on anomalies and failures.
 *
 * @version 1.0.0
 */
export type AlertSeverity = 'info' | 'warning' | 'critical';
export type AlertType = 'STALE_COUNTRIES' | 'SILENT_SOURCES' | 'HIGH_FALLBACK_RATE' | 'PROMOTION_FAILED' | 'INGESTION_STOPPED' | 'ASSESSMENT_ERROR' | 'PENDING_PROPOSALS_BACKLOG' | 'COST_SPIKE' | 'ANOMALY';
export interface Alert {
    id: string;
    type: AlertType;
    severity: AlertSeverity;
    title: string;
    message: string;
    data?: Record<string, any>;
    createdAt: string;
    acknowledged?: boolean;
    acknowledgedAt?: string;
    acknowledgedBy?: string;
}
export declare function sendAlert(type: AlertType, severity: AlertSeverity, title: string, message: string, data?: Record<string, any>): Promise<Alert>;
export declare function alertStaleCountries(countries: string[]): Promise<void>;
export declare function alertSilentSources(sources: string[]): Promise<void>;
export declare function alertHighFallbackRate(rate: number): Promise<void>;
export declare function alertPendingProposalsBacklog(count: number, oldestHours: number): Promise<void>;
export declare function alertPromotionFailed(proposalId: string, error: string): Promise<void>;
export declare function acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void>;
export declare function getUnacknowledgedAlerts(): Promise<Alert[]>;
//# sourceMappingURL=alerting.d.ts.map