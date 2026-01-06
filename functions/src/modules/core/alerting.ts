/**
 * ALERTING SYSTEM
 * 
 * Sends alerts to Slack on anomalies and failures.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import { getSlackWebhookUrl } from './config';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type AlertSeverity = 'info' | 'warning' | 'critical';

export type AlertType =
  | 'STALE_COUNTRIES'
  | 'SILENT_SOURCES'
  | 'HIGH_FALLBACK_RATE'
  | 'PROMOTION_FAILED'
  | 'INGESTION_STOPPED'
  | 'ASSESSMENT_ERROR'
  | 'PENDING_PROPOSALS_BACKLOG'
  | 'COST_SPIKE'
  | 'ANOMALY';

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

// ═══════════════════════════════════════════════════════════════════════════════
// SLACK FORMATTING
// ═══════════════════════════════════════════════════════════════════════════════

const SEVERITY_EMOJI: Record<AlertSeverity, string> = {
  info: 'ℹ️',
  warning: '⚠️',
  critical: '🚨'
};

const SEVERITY_COLOR: Record<AlertSeverity, string> = {
  info: '#36a64f',
  warning: '#ffcc00',
  critical: '#ff0000'
};

function formatSlackMessage(alert: Alert): object {
  return {
    attachments: [
      {
        color: SEVERITY_COLOR[alert.severity],
        blocks: [
          {
            type: 'header',
            text: {
              type: 'plain_text',
              text: `${SEVERITY_EMOJI[alert.severity]} ${alert.title}`,
              emoji: true
            }
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: alert.message
            }
          },
          {
            type: 'context',
            elements: [
              {
                type: 'mrkdwn',
                text: `*Type:* ${alert.type} | *Time:* ${new Date(alert.createdAt).toLocaleString()}`
              }
            ]
          }
        ]
      }
    ]
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// SEND ALERT
// ═══════════════════════════════════════════════════════════════════════════════

async function sendToSlack(alert: Alert): Promise<boolean> {
  try {
    const webhookUrl = await getSlackWebhookUrl();
    
    if (!webhookUrl) {
      logger.warn('[Alerting] Slack webhook not configured');
      return false;
    }
    
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formatSlackMessage(alert))
    });
    
    if (!response.ok) {
      logger.error(`[Alerting] Slack failed: ${response.status}`);
      return false;
    }
    
    return true;
    
  } catch (error: any) {
    logger.error(`[Alerting] Slack error: ${error.message}`);
    return false;
  }
}

async function saveAlert(alert: Alert): Promise<void> {
  try {
    const db = getDb();
    await db.ref(`alerts/${alert.id}`).set(alert);
  } catch (error: any) {
    logger.error(`[Alerting] Save failed: ${error.message}`);
  }
}

export async function sendAlert(
  type: AlertType,
  severity: AlertSeverity,
  title: string,
  message: string,
  data?: Record<string, any>
): Promise<Alert> {
  const alert: Alert = {
    id: `alert_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    type,
    severity,
    title,
    message,
    data,
    createdAt: new Date().toISOString()
  };
  
  // Save to database
  await saveAlert(alert);
  
  // Send to Slack for warning/critical
  if (severity !== 'info') {
    await sendToSlack(alert);
  }
  
  logger.info(`[Alerting] ${severity.toUpperCase()}: ${title}`);
  return alert;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONVENIENCE FUNCTIONS
// ═══════════════════════════════════════════════════════════════════════════════

export async function alertStaleCountries(countries: string[]): Promise<void> {
  if (countries.length === 0) return;
  
  await sendAlert(
    'STALE_COUNTRIES',
    countries.length > 3 ? 'critical' : 'warning',
    'Stale Countries Detected',
    `No OSINT received in 24h: ${countries.join(', ')}`,
    { countries }
  );
}

export async function alertSilentSources(sources: string[]): Promise<void> {
  if (sources.length === 0) return;
  
  await sendAlert(
    'SILENT_SOURCES',
    'warning',
    'Silent Sources',
    `No activity in 24h: ${sources.join(', ')}`,
    { sources }
  );
}

export async function alertHighFallbackRate(rate: number): Promise<void> {
  if (rate < 50) return;
  
  await sendAlert(
    'HIGH_FALLBACK_RATE',
    rate > 80 ? 'critical' : 'warning',
    'High Fallback Rate',
    `${rate.toFixed(1)}% of assessments used fallback path`,
    { rate }
  );
}

export async function alertPendingProposalsBacklog(count: number, oldestHours: number): Promise<void> {
  if (count < 10 || oldestHours < 48) return;
  
  await sendAlert(
    'PENDING_PROPOSALS_BACKLOG',
    oldestHours > 72 ? 'critical' : 'warning',
    'Proposal Review Backlog',
    `${count} pending proposals, oldest is ${oldestHours.toFixed(0)} hours old`,
    { count, oldestHours }
  );
}

export async function alertPromotionFailed(proposalId: string, error: string): Promise<void> {
  await sendAlert(
    'PROMOTION_FAILED',
    'critical',
    'Promotion Failed',
    `Proposal ${proposalId} failed: ${error}`,
    { proposalId, error }
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// ACKNOWLEDGMENT
// ═══════════════════════════════════════════════════════════════════════════════

export async function acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<void> {
  try {
    const db = getDb();
    await db.ref(`alerts/${alertId}`).update({
      acknowledged: true,
      acknowledgedAt: new Date().toISOString(),
      acknowledgedBy
    });
  } catch (error: any) {
    logger.error(`[Alerting] Acknowledge failed: ${error.message}`);
  }
}

export async function getUnacknowledgedAlerts(): Promise<Alert[]> {
  try {
    const db = getDb();
    const snap = await db.ref('alerts')
      .orderByChild('acknowledged')
      .equalTo(null)
      .limitToLast(50)
      .once('value');
    
    if (!snap.exists()) return [];
    
    const alerts: Alert[] = [];
    snap.forEach((child: any) => { alerts.push(child.val()); });
    
    return alerts.sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    
  } catch (error: any) {
    logger.error(`[Alerting] Get unacked failed: ${error.message}`);
    return [];
  }
}
