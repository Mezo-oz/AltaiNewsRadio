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

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { getDb, handleCors, getAxios } from '../../utils';

// Secrets for external services
const DISCORD_WEBHOOK_URL = defineSecret('DISCORD_WEBHOOK_URL');
const ALERT_EMAIL = defineSecret('ALERT_EMAIL');

// ============================================================
// TYPES
// ============================================================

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

interface AlertThresholds {
  ingestionStallMinutes: number;
  ingestionDropPercent: number;
  assessmentLatencyMs: number;
  errorRatePercent: number;
  jsonParseErrorCount: number;
  ensembleDriftPercent: number;
}

// Default thresholds
const DEFAULT_THRESHOLDS: AlertThresholds = {
  ingestionStallMinutes: 120,      // 2 hours without new intel
  ingestionDropPercent: 70,        // 70% drop from average
  assessmentLatencyMs: 45000,      // 45 second p95
  errorRatePercent: 10,            // 10% error rate
  jsonParseErrorCount: 5,          // 5 JSON errors in an hour
  ensembleDriftPercent: 25         // 25% divergence from Polymarket
};

// Cooldown periods to prevent alert spam (in minutes)
const ALERT_COOLDOWNS: Record<string, number> = {
  'ingestion_stall': 60,
  'ingestion_drop': 30,
  'high_latency': 30,
  'high_error_rate': 15,
  'json_parse_errors': 30,
  'ensemble_drift': 60,
  'critical_failure': 5
};

// Helper to get alert configuration
async function getAlertConfig(): Promise<{ discordWebhook?: string; alertEmail?: string }> {
  const db = getDb();
  const configSnap = await db.ref('system/alertConfig').once('value');
  return configSnap.val() || {};
}

// ============================================================
// ALERT CREATION & STORAGE
// ============================================================

/**
 * Create and store an alert
 */
export async function createAlert(
  type: string,
  severity: AlertSeverity,
  title: string,
  message: string,
  details?: Record<string, any>,
  channels: AlertChannel[] = ['dashboard']
): Promise<Alert | null> {
  const db = getDb();
  
  // Check cooldown
  const cooldownKey = `system/alertCooldowns/${type}`;
  const cooldownSnap = await db.ref(cooldownKey).once('value');
  const lastAlert = cooldownSnap.val();
  const cooldownMinutes = ALERT_COOLDOWNS[type] || 30;
  
  if (lastAlert && Date.now() - lastAlert < cooldownMinutes * 60 * 1000) {
    logger.debug(`Alert ${type} on cooldown, skipping`);
    return null;
  }
  
  const alertId = `alert_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  
  const alert: Alert = {
    id: alertId,
    type,
    severity,
    title,
    message,
    details,
    timestamp: Date.now(),
    acknowledged: false,
    channels,
    sent: {
      dashboard: true
    }
  };
  
  // Store alert
  await db.ref(`system/alerts/${alertId}`).set(alert);
  
  // Update cooldown
  await db.ref(cooldownKey).set(Date.now());
  
  // Update unacknowledged count
  await db.ref('system/alertStats/unacknowledged').transaction((count: number) => (count || 0) + 1);
  
  logger.info(`Alert created: ${severity.toUpperCase()} - ${title}`);
  
  return alert;
}

// ============================================================
// NOTIFICATION CHANNELS
// ============================================================

/**
 * Send alert to Discord webhook
 */
async function sendDiscordAlert(alert: Alert, webhookUrl: string): Promise<boolean> {
  try {
    const axios = getAxios();
    
    // Color based on severity
    const colors: Record<AlertSeverity, number> = {
      critical: 0xFF0000, // Red
      warning: 0xFFA500,  // Orange
      info: 0x0099FF      // Blue
    };
    
    const embed = {
      title: `${alert.severity === 'critical' ? '🚨' : alert.severity === 'warning' ? '⚠️' : 'ℹ️'} ${alert.title}`,
      description: alert.message,
      color: colors[alert.severity],
      fields: alert.details ? Object.entries(alert.details).map(([key, value]) => ({
        name: key,
        value: String(value),
        inline: true
      })) : [],
      timestamp: new Date(alert.timestamp).toISOString(),
      footer: {
        text: `AIE Alert System | ${alert.type}`
      }
    };
    
    await axios.post(webhookUrl, {
      username: 'AIE Alerts',
      embeds: [embed]
    });
    
    logger.info(`Discord alert sent: ${alert.id}`);
    return true;
    
  } catch (error) {
    logger.error('Discord alert failed:', error);
    return false;
  }
}

/**
 * Send alert via email (using external service like SendGrid/Mailgun)
 * This is a placeholder - implement with your preferred email service
 */
async function sendEmailAlert(alert: Alert, email: string): Promise<boolean> {
  try {
    // TODO: Implement with SendGrid, Mailgun, or similar
    // For now, just log
    logger.info(`Email alert would be sent to ${email}: ${alert.title}`);
    
    // Example SendGrid implementation:
    // const sgMail = require('@sendgrid/mail');
    // sgMail.setApiKey(process.env.SENDGRID_API_KEY);
    // await sgMail.send({
    //   to: email,
    //   from: 'alerts@your-domain.com',
    //   subject: `[AIE ${alert.severity.toUpperCase()}] ${alert.title}`,
    //   text: `${alert.message}\n\nDetails: ${JSON.stringify(alert.details, null, 2)}`,
    //   html: `<h2>${alert.title}</h2><p>${alert.message}</p><pre>${JSON.stringify(alert.details, null, 2)}</pre>`
    // });
    
    return true;
    
  } catch (error) {
    logger.error('Email alert failed:', error);
    return false;
  }
}

/**
 * Dispatch alert to all configured channels
 */
export async function dispatchAlert(alert: Alert): Promise<void> {
  const db = getDb();
  const channels = alert.channels.includes('all') 
    ? ['discord', 'email', 'dashboard'] as AlertChannel[]
    : alert.channels;
  
  // Get config
  const configSnap = await db.ref('system/alertConfig').once('value');
  const config = configSnap.val() || {};
  
  // Discord
  if (channels.includes('discord') && config.discordWebhook) {
    const sent = await sendDiscordAlert(alert, config.discordWebhook);
    await db.ref(`system/alerts/${alert.id}/sent/discord`).set(sent);
  }
  
  // Email
  if (channels.includes('email') && config.alertEmail) {
    const sent = await sendEmailAlert(alert, config.alertEmail);
    await db.ref(`system/alerts/${alert.id}/sent/email`).set(sent);
  }
}

// ============================================================
// THRESHOLD MONITORING
// ============================================================

/**
 * Check all thresholds and create alerts as needed
 */
export async function checkThresholds(): Promise<{
  checked: string[];
  alertsCreated: string[];
}> {
  const db = getDb();
  const now = Date.now();
  const alertsCreated: string[] = [];
  
  // Get thresholds (allow override from DB)
  const thresholdSnap = await db.ref('system/alertThresholds').once('value');
  const thresholds: AlertThresholds = { ...DEFAULT_THRESHOLDS, ...(thresholdSnap.val() || {}) };
  
  // 1. Check ingestion stall
  try {
    const lastPacketSnap = await db.ref('osint_packets/ukraine/packets')
      .orderByChild('timestamp')
      .limitToLast(1)
      .once('value');
    
    const packets = lastPacketSnap.val() || {};
    const lastPacket = Object.values(packets)[0] as any;
    
    if (lastPacket) {
      const minutesSinceLastPacket = (now - lastPacket.timestamp) / (60 * 1000);
      
      if (minutesSinceLastPacket > thresholds.ingestionStallMinutes) {
        const alert = await createAlert(
          'ingestion_stall',
          'critical',
          'Intel Ingestion Stalled',
          `No new intel packets in ${Math.round(minutesSinceLastPacket)} minutes`,
          { lastPacketTime: new Date(lastPacket.timestamp).toISOString(), minutesAgo: Math.round(minutesSinceLastPacket) },
          ['all']
        );
        if (alert) {
          alertsCreated.push(alert.id);
          await dispatchAlert(alert);
        }
      }
    }
  } catch (error) {
    logger.warn('Ingestion stall check failed:', error);
  }
  
  // 2. Check telemetry for error rates
  try {
    const lastHour = now - 60 * 60 * 1000;
    const hourKey = Math.floor(lastHour / (60 * 60 * 1000)) * (60 * 60 * 1000);
    
    const ingestionSnap = await db.ref(`telemetry/metrics/ingestion/count/${hourKey}`).once('value');
    const errorSnap = await db.ref(`telemetry/metrics/ingestion/errors/${hourKey}`).once('value');
    
    const ingestionData = ingestionSnap.val() || {};
    const errorData = errorSnap.val() || {};
    
    const totalIngestion = Object.keys(ingestionData).length;
    const totalErrors = Object.keys(errorData).length;
    
    if (totalIngestion > 10) { // Only check if meaningful sample
      const errorRate = (totalErrors / totalIngestion) * 100;
      
      if (errorRate > thresholds.errorRatePercent) {
        const alert = await createAlert(
          'high_error_rate',
          'warning',
          'High Ingestion Error Rate',
          `Error rate is ${errorRate.toFixed(1)}% (threshold: ${thresholds.errorRatePercent}%)`,
          { errorRate: errorRate.toFixed(1), totalIngestion, totalErrors },
          ['discord', 'dashboard']
        );
        if (alert) {
          alertsCreated.push(alert.id);
          await dispatchAlert(alert);
        }
      }
    }
  } catch (error) {
    logger.warn('Error rate check failed:', error);
  }
  
  // 3. Check assessment latency
  try {
    const lastHour = now - 60 * 60 * 1000;
    const hourKey = Math.floor(lastHour / (60 * 60 * 1000)) * (60 * 60 * 1000);
    
    const latencySnap = await db.ref(`telemetry/metrics/assessment/latency/${hourKey}`).once('value');
    const latencyData = latencySnap.val() || {};
    
    const latencies = Object.values(latencyData).map((d: any) => d.value).sort((a: number, b: number) => a - b);
    
    if (latencies.length >= 5) {
      const p95 = latencies[Math.floor(latencies.length * 0.95)];
      
      if (p95 > thresholds.assessmentLatencyMs) {
        const alert = await createAlert(
          'high_latency',
          'warning',
          'High Assessment Latency',
          `P95 latency is ${(p95 / 1000).toFixed(1)}s (threshold: ${(thresholds.assessmentLatencyMs / 1000)}s)`,
          { p95Ms: p95, thresholdMs: thresholds.assessmentLatencyMs, sampleSize: latencies.length },
          ['discord', 'dashboard']
        );
        if (alert) {
          alertsCreated.push(alert.id);
          await dispatchAlert(alert);
        }
      }
    }
  } catch (error) {
    logger.warn('Latency check failed:', error);
  }
  
  // 4. Check ensemble drift (detailed check in separate function)
  try {
    const driftResult = await checkEnsembleDrift(thresholds.ensembleDriftPercent);
    if (driftResult.hasDrift) {
      const alert = await createAlert(
        'ensemble_drift',
        driftResult.severity,
        'Ensemble Prediction Drift Detected',
        driftResult.message,
        driftResult.details,
        ['all']
      );
      if (alert) {
        alertsCreated.push(alert.id);
        await dispatchAlert(alert);
      }
    }
  } catch (error) {
    logger.warn('Ensemble drift check failed:', error);
  }
  
  return {
    checked: ['ingestion_stall', 'error_rate', 'latency', 'ensemble_drift'],
    alertsCreated
  };
}

// ============================================================
// ENSEMBLE DRIFT MONITORING
// ============================================================

interface DriftResult {
  hasDrift: boolean;
  severity: AlertSeverity;
  message: string;
  details: Record<string, any>;
}

/**
 * Check for ensemble prediction drift vs Polymarket
 */
export async function checkEnsembleDrift(thresholdPercent: number = 25): Promise<DriftResult> {
  const db = getDb();
  const drifts: Array<{ marketId: string; aie: number; polymarket: number; drift: number }> = [];
  
  try {
    // Get recent AIE assessments
    const regionsToCheck = ['ukraine', 'israel', 'gaza', 'iran', 'china'];
    
    for (const region of regionsToCheck) {
      const marketsSnap = await db.ref(`polymarketMarkets/${region}`).once('value');
      const markets = marketsSnap.val() || {};
      
      for (const [marketId, market] of Object.entries(markets) as [string, any][]) {
        // Get latest deep assessment
        const assessmentSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
        const assessment = assessmentSnap.val();
        
        if (!assessment || !assessment.probability) continue;
        
        // Get Polymarket price
        const polymarketPrice = market.outcomePrices?.[0] 
          ? parseFloat(market.outcomePrices[0]) * 100 
          : null;
        
        if (polymarketPrice === null) continue;
        
        const aiePrice = assessment.probability;
        const drift = Math.abs(aiePrice - polymarketPrice);
        
        drifts.push({
          marketId,
          aie: aiePrice,
          polymarket: polymarketPrice,
          drift
        });
      }
    }
    
    if (drifts.length === 0) {
      return { hasDrift: false, severity: 'info', message: 'No data to check', details: {} };
    }
    
    // Calculate stats
    const avgDrift = drifts.reduce((sum, d) => sum + d.drift, 0) / drifts.length;
    const maxDrift = Math.max(...drifts.map(d => d.drift));
    const highDriftCount = drifts.filter(d => d.drift > thresholdPercent).length;
    
    // Store drift metrics
    await db.ref('system/driftMetrics').push({
      timestamp: Date.now(),
      avgDrift,
      maxDrift,
      highDriftCount,
      totalMarkets: drifts.length
    });
    
    // Check thresholds
    if (maxDrift > 40 || highDriftCount >= 3) {
      return {
        hasDrift: true,
        severity: 'critical',
        message: `Severe ensemble drift detected: ${highDriftCount} markets diverge >25% from Polymarket`,
        details: {
          avgDrift: avgDrift.toFixed(1) + '%',
          maxDrift: maxDrift.toFixed(1) + '%',
          highDriftCount,
          totalMarkets: drifts.length,
          worstMarkets: drifts
            .sort((a, b) => b.drift - a.drift)
            .slice(0, 3)
            .map(d => `${d.marketId}: AIE ${d.aie.toFixed(0)}% vs PM ${d.polymarket.toFixed(0)}%`)
        }
      };
    }
    
    if (avgDrift > thresholdPercent || highDriftCount >= 1) {
      return {
        hasDrift: true,
        severity: 'warning',
        message: `Ensemble drift detected: avg ${avgDrift.toFixed(1)}% divergence from Polymarket`,
        details: {
          avgDrift: avgDrift.toFixed(1) + '%',
          maxDrift: maxDrift.toFixed(1) + '%',
          highDriftCount,
          totalMarkets: drifts.length
        }
      };
    }
    
    return { hasDrift: false, severity: 'info', message: 'No significant drift', details: { avgDrift: avgDrift.toFixed(1) + '%' } };
    
  } catch (error) {
    logger.error('Ensemble drift check error:', error);
    return { hasDrift: false, severity: 'info', message: 'Check failed', details: { error: (error as Error).message } };
  }
}

// ============================================================
// HTTP ENDPOINTS
// ============================================================

/**
 * Get active alerts
 */
export const getAlerts = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const includeAcknowledged = req.query.includeAcknowledged === 'true';
      const limit = parseInt(req.query.limit as string) || 50;
      
      let query = db.ref('system/alerts')
        .orderByChild('timestamp')
        .limitToLast(limit);
      
      const snap = await query.once('value');
      const alerts = snap.val() || {};
      
      let alertList = Object.values(alerts) as Alert[];
      
      if (!includeAcknowledged) {
        alertList = alertList.filter(a => !a.acknowledged);
      }
      
      // Sort by timestamp descending
      alertList.sort((a, b) => b.timestamp - a.timestamp);
      
      // Get stats
      const statsSnap = await db.ref('system/alertStats').once('value');
      const stats = statsSnap.val() || { unacknowledged: 0 };
      
      res.json({
        ok: true,
        alerts: alertList,
        stats: {
          total: alertList.length,
          unacknowledged: stats.unacknowledged || alertList.filter(a => !a.acknowledged).length
        }
      });
      
    } catch (error: any) {
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Acknowledge an alert
 */
export const acknowledgeAlert = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const { alertId, userId } = req.body;
      
      if (!alertId) {
        res.status(400).json({ ok: false, error: 'alertId required' });
        return;
      }
      
      const db = getDb();
      
      await db.ref(`system/alerts/${alertId}`).update({
        acknowledged: true,
        acknowledgedAt: Date.now(),
        acknowledgedBy: userId || 'unknown'
      });
      
      // Decrement unacknowledged count
      await db.ref('system/alertStats/unacknowledged').transaction((count: number) => Math.max(0, (count || 1) - 1));
      
      res.json({ ok: true, acknowledged: alertId });
      
    } catch (error: any) {
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Configure alert settings
 */
export const configureAlerts = onRequest(
  { cors: true, secrets: [DISCORD_WEBHOOK_URL, ALERT_EMAIL] },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const { discordWebhook, alertEmail, thresholds } = req.body;
      
      const config: Record<string, any> = {};
      
      // Use provided values or secrets
      if (discordWebhook) {
        config.discordWebhook = discordWebhook;
      } else if (DISCORD_WEBHOOK_URL.value()) {
        config.discordWebhook = DISCORD_WEBHOOK_URL.value();
      }
      
      if (alertEmail) {
        config.alertEmail = alertEmail;
      } else if (ALERT_EMAIL.value()) {
        config.alertEmail = ALERT_EMAIL.value();
      }
      
      if (Object.keys(config).length > 0) {
        await db.ref('system/alertConfig').update(config);
      }
      
      if (thresholds) {
        await db.ref('system/alertThresholds').update(thresholds);
      }
      
      res.json({
        ok: true,
        message: 'Alert configuration updated',
        config: {
          discordConfigured: !!config.discordWebhook,
          emailConfigured: !!config.alertEmail,
          thresholds: thresholds || DEFAULT_THRESHOLDS
        }
      });
      
    } catch (error: any) {
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Test alert system
 */
export const testAlert = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const channel = (req.query.channel as AlertChannel) || 'dashboard';
      
      const alert = await createAlert(
        'test',
        'info',
        'Test Alert',
        'This is a test alert to verify the alerting system is working correctly.',
        { timestamp: new Date().toISOString(), requestedChannel: channel },
        [channel]
      );
      
      if (alert && channel !== 'dashboard') {
        await dispatchAlert(alert);
      }
      
      res.json({
        ok: true,
        message: `Test alert created and dispatched to ${channel}`,
        alertId: alert?.id
      });
      
    } catch (error: any) {
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Manual threshold check
 */
export const runThresholdCheck = onRequest(
  { cors: true, timeoutSeconds: 60 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const result = await checkThresholds();
      
      res.json({
        ok: true,
        ...result,
        timestamp: Date.now()
      });
      
    } catch (error: any) {
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Get ensemble drift report
 */
export const getEnsembleDrift = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const threshold = parseInt(req.query.threshold as string) || 25;
      const result = await checkEnsembleDrift(threshold);
      
      // Get historical drift
      const db = getDb();
      const historySnap = await db.ref('system/driftMetrics')
        .orderByChild('timestamp')
        .limitToLast(24)
        .once('value');
      
      const history = historySnap.val() || {};
      
      res.json({
        ok: true,
        current: result,
        history: Object.values(history).sort((a: any, b: any) => a.timestamp - b.timestamp)
      });
      
    } catch (error: any) {
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

// ============================================================
// SCHEDULED CHECKS
// ============================================================

/**
 * Run threshold checks every 15 minutes
 */
export const scheduledThresholdCheck = onSchedule(
  { schedule: 'every 15 minutes', memory: '256MiB', timeoutSeconds: 120 },
  async () => {
    logger.info('Running scheduled threshold check');
    
    try {
      const result = await checkThresholds();
      logger.info('Threshold check complete', result);
      
    } catch (error) {
      logger.error('Scheduled threshold check failed:', error);
      
      // Try to create a critical alert about the failure
      try {
        await createAlert(
          'critical_failure',
          'critical',
          'Alert System Failure',
          'The scheduled threshold check itself failed',
          { error: (error as Error).message },
          ['all']
        );
      } catch {
        // Last resort logging
        logger.error('Failed to create alert about threshold check failure');
      }
    }
  }
);

/**
 * Hourly ensemble drift check
 */
export const hourlyDriftCheck = onSchedule(
  { schedule: 'every 1 hours', memory: '256MiB', timeoutSeconds: 60 },
  async () => {
    logger.info('Running hourly drift check');
    
    try {
      const result = await checkEnsembleDrift(25);
      
      if (result.hasDrift) {
        const alert = await createAlert(
          'ensemble_drift',
          result.severity,
          'Ensemble Prediction Drift',
          result.message,
          result.details,
          result.severity === 'critical' ? ['all'] : ['discord', 'dashboard']
        );
        
        if (alert) {
          await dispatchAlert(alert);
        }
      }
      
      logger.info('Drift check complete', result);
      
    } catch (error) {
      logger.error('Hourly drift check failed:', error);
    }
  }
);

// ============================================================
// DAILY HEALTH REPORT - Automated System Summary
// ============================================================

interface HealthReportData {
  date: string;
  ingestion: {
    totalPackets24h: number;
    avgPerHour: number;
    sources: Record<string, number>;
    stalls: number;
  };
  assessments: {
    total24h: number;
    avgLatency: number;
    errorRate: number;
  };
  drift: {
    avgDrift: number;
    maxDrift: number;
    highDriftMarkets: string[];
  };
  validation: {
    testsRun: number;
    testsPassed: number;
    failedTests: string[];
  };
  alerts: {
    critical: number;
    warning: number;
    unacknowledged: number;
  };
  overallHealth: 'healthy' | 'degraded' | 'critical';
}

async function generateHealthReport(): Promise<HealthReportData> {
  const db = getDb();
  const now = Date.now();
  const yesterday = now - 24 * 60 * 60 * 1000;
  
  // Get ingestion stats
  const ingestSnap = await db.ref('system/telemetry/ingestion').once('value');
  const ingestData = ingestSnap.val() || {};
  
  let totalPackets = 0;
  const sources: Record<string, number> = {};
  
  Object.values(ingestData).forEach((entry: any) => {
    if (entry.timestamp > yesterday) {
      totalPackets += entry.count || 1;
      const source = entry.source || 'unknown';
      sources[source] = (sources[source] || 0) + 1;
    }
  });
  
  // Get assessment stats
  const assessSnap = await db.ref('system/telemetry/assessments').once('value');
  const assessData = assessSnap.val() || {};
  
  let totalAssessments = 0;
  let totalLatency = 0;
  let errorCount = 0;
  
  Object.values(assessData).forEach((entry: any) => {
    if (entry.timestamp > yesterday) {
      totalAssessments++;
      totalLatency += entry.latency || 0;
      if (entry.error) errorCount++;
    }
  });
  
  // Get drift metrics
  const driftSnap = await db.ref('system/driftMetrics').orderByChild('timestamp').startAt(yesterday).once('value');
  const driftData = driftSnap.val() || {};
  
  let totalDrift = 0;
  let maxDrift = 0;
  let driftCount = 0;
  const highDriftMarkets: string[] = [];
  
  Object.values(driftData).forEach((entry: any) => {
    totalDrift += entry.avgDrift || 0;
    maxDrift = Math.max(maxDrift, entry.maxDrift || 0);
    driftCount++;
    if (entry.highDriftMarkets) {
      highDriftMarkets.push(...entry.highDriftMarkets);
    }
  });
  
  // Get alert stats
  const alertsSnap = await db.ref('system/alerts').orderByChild('timestamp').startAt(yesterday).once('value');
  const alertsData = alertsSnap.val() || {};
  
  let criticalAlerts = 0;
  let warningAlerts = 0;
  let unacknowledged = 0;
  
  Object.values(alertsData).forEach((alert: any) => {
    if (alert.severity === 'critical') criticalAlerts++;
    if (alert.severity === 'warning') warningAlerts++;
    if (!alert.acknowledged) unacknowledged++;
  });
  
  // Get validation results
  const validationSnap = await db.ref('system/validation/history').limitToLast(1).once('value');
  const validationData = validationSnap.val() || {};
  const lastValidation = Object.values(validationData)[0] as any || {};
  
  const testsRun = lastValidation.totalTests || 0;
  const testsPassed = lastValidation.passedTests || 0;
  const failedTests = lastValidation.failures?.map((f: any) => f.test) || [];
  
  // Determine overall health
  let overallHealth: 'healthy' | 'degraded' | 'critical' = 'healthy';
  
  if (criticalAlerts > 0 || maxDrift > 40 || (testsRun > 0 && testsPassed / testsRun < 0.7)) {
    overallHealth = 'critical';
  } else if (warningAlerts > 2 || maxDrift > 25 || totalPackets < 10) {
    overallHealth = 'degraded';
  }
  
  return {
    date: new Date().toISOString().split('T')[0],
    ingestion: {
      totalPackets24h: totalPackets,
      avgPerHour: Math.round(totalPackets / 24),
      sources,
      stalls: totalPackets < 10 ? 1 : 0
    },
    assessments: {
      total24h: totalAssessments,
      avgLatency: totalAssessments > 0 ? Math.round(totalLatency / totalAssessments) : 0,
      errorRate: totalAssessments > 0 ? Math.round((errorCount / totalAssessments) * 100) : 0
    },
    drift: {
      avgDrift: driftCount > 0 ? Math.round(totalDrift / driftCount) : 0,
      maxDrift: Math.round(maxDrift),
      highDriftMarkets: [...new Set(highDriftMarkets)].slice(0, 5)
    },
    validation: {
      testsRun,
      testsPassed,
      failedTests
    },
    alerts: {
      critical: criticalAlerts,
      warning: warningAlerts,
      unacknowledged
    },
    overallHealth
  };
}

function formatHealthReportForDiscord(report: HealthReportData): { title: string; message: string; color: number } {
  const healthEmoji = report.overallHealth === 'healthy' ? '🟢' : report.overallHealth === 'degraded' ? '🟡' : '🔴';
  const healthColor = report.overallHealth === 'healthy' ? 0x4ade80 : report.overallHealth === 'degraded' ? 0xfbbf24 : 0xf87171;
  
  const title = `${healthEmoji} Daily Health Report - ${report.date}`;
  
  const message = `
**System Status: ${report.overallHealth.toUpperCase()}**

📥 **Ingestion (24h)**
• Total packets: ${report.ingestion.totalPackets24h}
• Avg/hour: ${report.ingestion.avgPerHour}
• Sources: ${Object.entries(report.ingestion.sources).map(([k, v]) => `${k}: ${v}`).join(', ') || 'none'}

🧠 **Assessments (24h)**
• Total: ${report.assessments.total24h}
• Avg latency: ${report.assessments.avgLatency}ms
• Error rate: ${report.assessments.errorRate}%

📊 **Drift**
• Average: ${report.drift.avgDrift}%
• Maximum: ${report.drift.maxDrift}%
${report.drift.highDriftMarkets.length > 0 ? `• High drift: ${report.drift.highDriftMarkets.join(', ')}` : ''}

✅ **Validation**
• Tests: ${report.validation.testsPassed}/${report.validation.testsRun} passed
${report.validation.failedTests.length > 0 ? `• Failed: ${report.validation.failedTests.join(', ')}` : ''}

🚨 **Alerts (24h)**
• Critical: ${report.alerts.critical}
• Warning: ${report.alerts.warning}
• Unacknowledged: ${report.alerts.unacknowledged}
`.trim();

  return { title, message, color: healthColor };
}

// Scheduled daily health report - runs at 3 AM UTC
export const dailyHealthReport = onSchedule(
  {
    schedule: '0 3 * * *', // 3 AM UTC daily
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 120
  },
  async () => {
    try {
      logger.info('Generating daily health report...');
      
      const report = await generateHealthReport();
      
      // Store report
      const db = getDb();
      await db.ref(`system/healthReports/${report.date}`).set({
        ...report,
        generatedAt: Date.now()
      });
      
      // Send to Discord
      const config = await getAlertConfig();
      if (config.discordWebhook) {
        const { title, message, color } = formatHealthReportForDiscord(report);
        
        await fetch(config.discordWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            embeds: [{
              title,
              description: message,
              color,
              footer: { text: 'AIE Daily Health Report' },
              timestamp: new Date().toISOString()
            }]
          })
        });
      }
      
      logger.info('Daily health report generated', report);
      
    } catch (error) {
      logger.error('Daily health report failed:', error);
    }
  }
);

// Manual trigger for health report
export const getHealthReport = onRequest(
  { cors: true, timeoutSeconds: 60 },
  async (req, res) => {
    try {
      const report = await generateHealthReport();
      res.json({ ok: true, report });
    } catch (error: any) {
      logger.error('Health report error:', error);
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

// ============================================================
// WHAT CHANGED DELTA - Track and Explain Probability Shifts
// ============================================================

interface DeltaChange {
  marketId: string;
  region: string;
  question: string;
  previousProb: number;
  currentProb: number;
  delta: number;
  direction: 'up' | 'down' | 'stable';
  newIntelCount: number;
  removedIntelCount: number;
  keyChanges: string[];
  timestamp: number;
}

async function computeMarketDelta(region: string, marketId: string): Promise<DeltaChange | null> {
  const db = getDb();
  
  // Get current assessment
  const currentSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/deepAssessment`).once('value');
  const current = currentSnap.val();
  
  if (!current) return null;
  
  // Get previous assessment from history
  const historySnap = await db.ref(`assessmentHistory/${region}/${marketId}`)
    .orderByChild('timestamp')
    .limitToLast(2)
    .once('value');
  
  const history = historySnap.val() || {};
  const historyArray = Object.values(history) as any[];
  
  if (historyArray.length < 2) {
    // No previous to compare
    return null;
  }
  
  // Sort by timestamp descending
  historyArray.sort((a, b) => b.timestamp - a.timestamp);
  const previous = historyArray[1]; // Second most recent
  
  const previousProb = previous.probability;
  const currentProb = current.probability;
  const delta = currentProb - previousProb;
  
  if (Math.abs(delta) < 2) {
    // No significant change
    return null;
  }
  
  // Get market question
  const marketSnap = await db.ref(`polymarketMarkets/${region}/${marketId}/question`).once('value');
  const question = marketSnap.val() || marketId;
  
  // Analyze what changed
  const keyChanges: string[] = [];
  
  // Check key evidence changes
  const prevEvidence = new Set(previous.keyEvidence || []);
  const currEvidence = new Set(current.keyEvidence || []);
  
  let newIntelCount = 0;
  let removedIntelCount = 0;
  
  currEvidence.forEach(e => {
    if (!prevEvidence.has(e)) {
      newIntelCount++;
      if (keyChanges.length < 3) {
        keyChanges.push(`+ New evidence: ${(e as string).substring(0, 80)}...`);
      }
    }
  });
  
  prevEvidence.forEach(e => {
    if (!currEvidence.has(e)) {
      removedIntelCount++;
    }
  });
  
  // Check confidence change
  if (previous.confidence !== current.confidence) {
    keyChanges.push(`Confidence changed: ${previous.confidence} → ${current.confidence}`);
  }
  
  // Check stance change
  if (previous.stance !== current.stance) {
    keyChanges.push(`Stance changed: ${previous.stance} → ${current.stance}`);
  }
  
  if (keyChanges.length === 0) {
    keyChanges.push('Minor probability adjustment based on updated analysis');
  }
  
  return {
    marketId,
    region,
    question,
    previousProb,
    currentProb,
    delta,
    direction: delta > 2 ? 'up' : delta < -2 ? 'down' : 'stable',
    newIntelCount,
    removedIntelCount,
    keyChanges,
    timestamp: Date.now()
  };
}

async function getRecentDeltas(region?: string): Promise<DeltaChange[]> {
  const db = getDb();
  const deltas: DeltaChange[] = [];
  
  // Get regions to check
  const regions = region ? [region] : ['ukraine', 'gaza', 'israel', 'china', 'iran', 'middleeast'];
  
  for (const r of regions) {
    const marketsSnap = await db.ref(`polymarketMarkets/${r}`).once('value');
    const markets = marketsSnap.val() || {};
    
    for (const marketId of Object.keys(markets)) {
      const delta = await computeMarketDelta(r, marketId);
      if (delta && Math.abs(delta.delta) >= 3) {
        deltas.push(delta);
      }
    }
  }
  
  // Sort by absolute delta descending
  deltas.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  
  return deltas.slice(0, 10); // Top 10 changes
}

// API endpoint for What Changed
export const getWhatChanged = onRequest(
  { cors: true, timeoutSeconds: 60 },
  async (req, res) => {
    try {
      const region = req.query.region as string | undefined;
      const marketId = req.query.marketId as string | undefined;
      
      if (marketId && region) {
        // Single market delta
        const delta = await computeMarketDelta(region, marketId);
        res.json({ ok: true, delta });
      } else {
        // All recent deltas
        const deltas = await getRecentDeltas(region);
        res.json({ ok: true, deltas, count: deltas.length });
      }
      
    } catch (error: any) {
      logger.error('What changed error:', error);
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

// Format delta for Discord notification
function formatDeltaForDiscord(delta: DeltaChange): string {
  const arrow = delta.direction === 'up' ? '📈' : delta.direction === 'down' ? '📉' : '➡️';
  const sign = delta.delta > 0 ? '+' : '';
  
  return `
${arrow} **${delta.question}**
Probability: ${delta.previousProb}% → ${delta.currentProb}% (${sign}${delta.delta}pp)
${delta.newIntelCount > 0 ? `• ${delta.newIntelCount} new intel items` : ''}
${delta.keyChanges.map(c => `• ${c}`).join('\n')}
`.trim();
}

// Scheduled delta check - runs every 6 hours
export const scheduledDeltaCheck = onSchedule(
  {
    schedule: '0 */6 * * *', // Every 6 hours
    timeZone: 'UTC',
    memory: '512MiB',
    timeoutSeconds: 120
  },
  async () => {
    try {
      logger.info('Running scheduled delta check...');
      
      const deltas = await getRecentDeltas();
      
      if (deltas.length === 0) {
        logger.info('No significant probability changes');
        return;
      }
      
      // Store deltas
      const db = getDb();
      const timestamp = Date.now();
      await db.ref(`system/deltas/${timestamp}`).set({
        deltas,
        timestamp,
        count: deltas.length
      });
      
      // Send to Discord if significant changes
      const significantDeltas = deltas.filter(d => Math.abs(d.delta) >= 5);
      
      if (significantDeltas.length > 0) {
        const config = await getAlertConfig();
        if (config.discordWebhook) {
          const message = significantDeltas.slice(0, 5).map(formatDeltaForDiscord).join('\n\n---\n\n');
          
          await fetch(config.discordWebhook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              embeds: [{
                title: '📊 Probability Changes Detected',
                description: message,
                color: 0xa78bfa,
                footer: { text: `${significantDeltas.length} significant changes` },
                timestamp: new Date().toISOString()
              }]
            })
          });
        }
      }
      
      logger.info('Delta check complete', { count: deltas.length, significant: significantDeltas.length });
      
    } catch (error) {
      logger.error('Scheduled delta check failed:', error);
    }
  }
);
