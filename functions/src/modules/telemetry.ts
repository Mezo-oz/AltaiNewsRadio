/**
 * Telemetry Module
 * 
 * Production observability for AIE:
 * - Ingestion metrics
 * - LLM latency tracking
 * - Error rates
 * - Volume tracking
 * - Drift detection
 * - Quality histograms
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { getDb, handleCors } from '../utils';

// ============================================================
// TYPES
// ============================================================

interface MetricPoint {
  timestamp: number;
  value: number;
  labels?: Record<string, string>;
}

interface MetricSummary {
  count: number;
  sum: number;
  min: number;
  max: number;
  avg: number;
  p50?: number;
  p95?: number;
  p99?: number;
}

interface IngestionMetrics {
  totalPackets: number;
  byRegion: Record<string, number>;
  bySource: Record<string, number>;
  bySourceType: Record<string, number>;
  qualityDistribution: Record<string, number>; // 0-0.2, 0.2-0.4, etc.
  duplicateRate: number;
  errorRate: number;
  avgLatencyMs: number;
}

interface AssessmentMetrics {
  totalAssessments: number;
  avgLatencyMs: number;
  errorCount: number;
  jsonParseErrors: number;
  avgProbability: number;
  probabilityVariance: number;
  byRegion: Record<string, number>;
  confidenceDistribution: Record<string, number>;
}

interface SystemMetrics {
  uptime: number;
  lastIngestion: number;
  lastAssessment: number;
  activeRegions: number;
  totalPacketsLast24h: number;
  errorRateLast24h: number;
}

// ============================================================
// METRIC RECORDING FUNCTIONS
// ============================================================

/**
 * Record a single metric point
 */
export async function recordMetric(
  category: string,
  name: string,
  value: number,
  labels?: Record<string, string>
): Promise<void> {
  try {
    const db = getDb();
    const timestamp = Date.now();
    const hour = Math.floor(timestamp / (60 * 60 * 1000)) * (60 * 60 * 1000);
    
    const point: MetricPoint = {
      timestamp,
      value,
      ...(labels && { labels })
    };
    
    // Store in hourly buckets for efficient querying
    await db.ref(`telemetry/metrics/${category}/${name}/${hour}`).push(point);
    
    // Also update current summary
    const summaryRef = db.ref(`telemetry/current/${category}/${name}`);
    await summaryRef.transaction((current: any) => {
      if (!current) {
        return {
          count: 1,
          sum: value,
          min: value,
          max: value,
          lastValue: value,
          lastTimestamp: timestamp
        };
      }
      return {
        count: current.count + 1,
        sum: current.sum + value,
        min: Math.min(current.min, value),
        max: Math.max(current.max, value),
        lastValue: value,
        lastTimestamp: timestamp
      };
    });
    
  } catch (error) {
    logger.warn('Failed to record metric:', { category, name, error: (error as Error).message });
  }
}

/**
 * Record ingestion event
 */
export async function recordIngestion(
  region: string,
  source: string,
  sourceType: string,
  success: boolean,
  latencyMs: number,
  quality?: number
): Promise<void> {
  await recordMetric('ingestion', 'count', 1, { region, source, sourceType });
  await recordMetric('ingestion', 'latency', latencyMs, { region, sourceType });
  
  if (!success) {
    await recordMetric('ingestion', 'errors', 1, { region, source });
  }
  
  if (quality !== undefined) {
    const bucket = Math.floor(quality * 5) / 5; // 0, 0.2, 0.4, 0.6, 0.8
    await recordMetric('ingestion', 'quality', 1, { bucket: bucket.toString() });
  }
}

/**
 * Record assessment event
 */
export async function recordAssessment(
  region: string,
  marketId: string,
  success: boolean,
  latencyMs: number,
  probability?: number,
  confidence?: string
): Promise<void> {
  await recordMetric('assessment', 'count', 1, { region });
  await recordMetric('assessment', 'latency', latencyMs, { region });
  
  if (!success) {
    await recordMetric('assessment', 'errors', 1, { region });
  }
  
  if (probability !== undefined) {
    await recordMetric('assessment', 'probability', probability, { region });
  }
  
  if (confidence) {
    await recordMetric('assessment', 'confidence', 1, { confidence });
  }
}

/**
 * Record LLM API call
 */
export async function recordLLMCall(
  model: string,
  success: boolean,
  latencyMs: number,
  inputTokens?: number,
  outputTokens?: number
): Promise<void> {
  await recordMetric('llm', 'calls', 1, { model });
  await recordMetric('llm', 'latency', latencyMs, { model });
  
  if (!success) {
    await recordMetric('llm', 'errors', 1, { model });
  }
  
  if (inputTokens) {
    await recordMetric('llm', 'inputTokens', inputTokens, { model });
  }
  
  if (outputTokens) {
    await recordMetric('llm', 'outputTokens', outputTokens, { model });
  }
}

// ============================================================
// AGGREGATION FUNCTIONS
// ============================================================

/**
 * Get metrics for a time range
 */
async function getMetricsForRange(
  category: string,
  name: string,
  startTime: number,
  endTime: number
): Promise<MetricPoint[]> {
  const db = getDb();
  const points: MetricPoint[] = [];
  
  // Calculate hour buckets
  const startHour = Math.floor(startTime / (60 * 60 * 1000)) * (60 * 60 * 1000);
  const endHour = Math.floor(endTime / (60 * 60 * 1000)) * (60 * 60 * 1000);
  
  for (let hour = startHour; hour <= endHour; hour += 60 * 60 * 1000) {
    try {
      const snap = await db.ref(`telemetry/metrics/${category}/${name}/${hour}`).once('value');
      const hourData = snap.val() || {};
      
      for (const point of Object.values(hourData) as MetricPoint[]) {
        if (point.timestamp >= startTime && point.timestamp <= endTime) {
          points.push(point);
        }
      }
    } catch {
      // Hour bucket doesn't exist
    }
  }
  
  return points.sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Calculate summary statistics
 */
function calculateSummary(points: MetricPoint[]): MetricSummary {
  if (points.length === 0) {
    return { count: 0, sum: 0, min: 0, max: 0, avg: 0 };
  }
  
  const values = points.map(p => p.value).sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  
  return {
    count: values.length,
    sum,
    min: values[0],
    max: values[values.length - 1],
    avg: sum / values.length,
    p50: values[Math.floor(values.length * 0.5)],
    p95: values[Math.floor(values.length * 0.95)],
    p99: values[Math.floor(values.length * 0.99)]
  };
}

// ============================================================
// PUBLIC ENDPOINTS
// ============================================================

/**
 * Get current telemetry dashboard data
 */
export const getTelemetryDashboard = onRequest(
  { cors: true, memory: '256MiB', timeoutSeconds: 30 },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const now = Date.now();
      const last24h = now - 24 * 60 * 60 * 1000;
      const lastHour = now - 60 * 60 * 1000;
      
      // Get current summaries
      const currentSnap = await db.ref('telemetry/current').once('value');
      const current = currentSnap.val() || {};
      
      // Get recent ingestion metrics
      const ingestionPoints = await getMetricsForRange('ingestion', 'count', last24h, now);
      const ingestionErrors = await getMetricsForRange('ingestion', 'errors', last24h, now);
      const ingestionLatency = await getMetricsForRange('ingestion', 'latency', last24h, now);
      
      // Get recent assessment metrics
      const assessmentPoints = await getMetricsForRange('assessment', 'count', last24h, now);
      const assessmentErrors = await getMetricsForRange('assessment', 'errors', last24h, now);
      const assessmentLatency = await getMetricsForRange('assessment', 'latency', last24h, now);
      
      // Calculate summaries
      const ingestionSummary = calculateSummary(ingestionPoints);
      const assessmentSummary = calculateSummary(assessmentPoints);
      
      // Count by region
      const byRegion: Record<string, number> = {};
      for (const point of ingestionPoints) {
        const region = point.labels?.region || 'unknown';
        byRegion[region] = (byRegion[region] || 0) + 1;
      }
      
      // Count by source
      const bySource: Record<string, number> = {};
      for (const point of ingestionPoints) {
        const source = point.labels?.source || 'unknown';
        bySource[source] = (bySource[source] || 0) + 1;
      }
      
      // Calculate error rates
      const ingestionErrorRate = ingestionPoints.length > 0 
        ? (ingestionErrors.length / ingestionPoints.length * 100).toFixed(2)
        : '0';
      
      const assessmentErrorRate = assessmentPoints.length > 0
        ? (assessmentErrors.length / assessmentPoints.length * 100).toFixed(2)
        : '0';
      
      // Get system health
      const heartbeatSnap = await db.ref('system/heartbeat').once('value');
      const heartbeat = heartbeatSnap.val() || {};
      
      const dashboard = {
        timestamp: now,
        period: '24h',
        
        ingestion: {
          total24h: ingestionSummary.count,
          lastHour: ingestionPoints.filter(p => p.timestamp >= lastHour).length,
          errorRate: ingestionErrorRate + '%',
          avgLatencyMs: calculateSummary(ingestionLatency).avg.toFixed(0),
          byRegion,
          bySource: Object.fromEntries(
            Object.entries(bySource)
              .sort((a, b) => b[1] - a[1])
              .slice(0, 10)
          )
        },
        
        assessments: {
          total24h: assessmentSummary.count,
          lastHour: assessmentPoints.filter(p => p.timestamp >= lastHour).length,
          errorRate: assessmentErrorRate + '%',
          avgLatencyMs: calculateSummary(assessmentLatency).avg.toFixed(0),
          p95LatencyMs: calculateSummary(assessmentLatency).p95?.toFixed(0) || 'N/A'
        },
        
        system: {
          lastHeartbeat: heartbeat.lastCheck,
          status: heartbeat.status,
          uptime: heartbeat.lastCheck ? now - heartbeat.lastCheck : null
        },
        
        currentMetrics: current
      };
      
      res.json({ ok: true, dashboard });
      
    } catch (error: any) {
      logger.error('getTelemetryDashboard error:', error);
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Get detailed metrics for a specific category
 */
export const getMetrics = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const category = (req.query.category as string) || 'ingestion';
      const name = (req.query.name as string) || 'count';
      const hours = parseInt(req.query.hours as string) || 24;
      
      const now = Date.now();
      const startTime = now - hours * 60 * 60 * 1000;
      
      const points = await getMetricsForRange(category, name, startTime, now);
      const summary = calculateSummary(points);
      
      // Group by hour for charting
      const hourlyBuckets: Record<string, number> = {};
      for (const point of points) {
        const hourKey = new Date(point.timestamp).toISOString().substring(0, 13);
        hourlyBuckets[hourKey] = (hourlyBuckets[hourKey] || 0) + point.value;
      }
      
      res.json({
        ok: true,
        category,
        name,
        hours,
        summary,
        pointCount: points.length,
        hourly: Object.entries(hourlyBuckets).map(([hour, value]) => ({ hour, value })),
        recentPoints: points.slice(-100) // Last 100 points for debugging
      });
      
    } catch (error: any) {
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

/**
 * Get ingestion histogram by source
 */
export const getIngestionHistogram = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const hours = parseInt(req.query.hours as string) || 24;
      const now = Date.now();
      const startTime = now - hours * 60 * 60 * 1000;
      
      const points = await getMetricsForRange('ingestion', 'count', startTime, now);
      
      // Group by various dimensions
      const bySource: Record<string, number> = {};
      const bySourceType: Record<string, number> = {};
      const byRegion: Record<string, number> = {};
      const byHour: Record<string, number> = {};
      
      for (const point of points) {
        const source = point.labels?.source || 'unknown';
        const sourceType = point.labels?.sourceType || 'unknown';
        const region = point.labels?.region || 'unknown';
        const hour = new Date(point.timestamp).toISOString().substring(0, 13);
        
        bySource[source] = (bySource[source] || 0) + 1;
        bySourceType[sourceType] = (bySourceType[sourceType] || 0) + 1;
        byRegion[region] = (byRegion[region] || 0) + 1;
        byHour[hour] = (byHour[hour] || 0) + 1;
      }
      
      res.json({
        ok: true,
        hours,
        totalPackets: points.length,
        bySource: Object.entries(bySource)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 20),
        bySourceType: Object.entries(bySourceType)
          .sort((a, b) => b[1] - a[1]),
        byRegion: Object.entries(byRegion)
          .sort((a, b) => b[1] - a[1]),
        byHour: Object.entries(byHour)
          .sort((a, b) => a[0].localeCompare(b[0]))
      });
      
    } catch (error: any) {
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

// ============================================================
// DRIFT DETECTION
// ============================================================

/**
 * Check for metric drift / anomalies
 */
export const checkDrift = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;
    
    try {
      const db = getDb();
      const now = Date.now();
      const lastHour = now - 60 * 60 * 1000;
      const last24h = now - 24 * 60 * 60 * 1000;
      const lastWeek = now - 7 * 24 * 60 * 60 * 1000;
      
      const alerts: { type: string; severity: string; message: string }[] = [];
      
      // Check ingestion volume
      const recentIngestion = await getMetricsForRange('ingestion', 'count', lastHour, now);
      const dailyIngestion = await getMetricsForRange('ingestion', 'count', last24h, now);
      
      const hourlyRate = recentIngestion.length;
      const dailyAvgHourly = dailyIngestion.length / 24;
      
      if (hourlyRate === 0 && dailyAvgHourly > 0) {
        alerts.push({
          type: 'ingestion_stall',
          severity: 'critical',
          message: 'No intel ingested in the last hour'
        });
      } else if (hourlyRate < dailyAvgHourly * 0.3) {
        alerts.push({
          type: 'ingestion_drop',
          severity: 'warning',
          message: `Ingestion rate dropped: ${hourlyRate}/hr vs ${dailyAvgHourly.toFixed(0)}/hr avg`
        });
      }
      
      // Check assessment latency
      const assessmentLatency = await getMetricsForRange('assessment', 'latency', lastHour, now);
      if (assessmentLatency.length > 0) {
        const summary = calculateSummary(assessmentLatency);
        if (summary.p95 && summary.p95 > 30000) {
          alerts.push({
            type: 'assessment_slow',
            severity: 'warning',
            message: `Assessment p95 latency: ${(summary.p95 / 1000).toFixed(1)}s`
          });
        }
      }
      
      // Check error rates
      const ingestionErrors = await getMetricsForRange('ingestion', 'errors', lastHour, now);
      const errorRate = recentIngestion.length > 0 
        ? ingestionErrors.length / recentIngestion.length
        : 0;
      
      if (errorRate > 0.1) {
        alerts.push({
          type: 'high_error_rate',
          severity: 'critical',
          message: `Ingestion error rate: ${(errorRate * 100).toFixed(1)}%`
        });
      } else if (errorRate > 0.05) {
        alerts.push({
          type: 'elevated_error_rate',
          severity: 'warning',
          message: `Elevated ingestion error rate: ${(errorRate * 100).toFixed(1)}%`
        });
      }
      
      // Check probability drift
      const probabilities = await getMetricsForRange('assessment', 'probability', last24h, now);
      if (probabilities.length >= 10) {
        const summary = calculateSummary(probabilities);
        const variance = probabilities.reduce((sum, p) => sum + Math.pow(p.value - summary.avg, 2), 0) / probabilities.length;
        
        if (variance > 400) { // High variance (std > 20%)
          alerts.push({
            type: 'probability_drift',
            severity: 'warning',
            message: `High probability variance: std=${Math.sqrt(variance).toFixed(1)}%`
          });
        }
      }
      
      // Store alerts if any
      if (alerts.length > 0) {
        for (const alert of alerts) {
          await db.ref(`system/alerts/drift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).set({
            ...alert,
            timestamp: now,
            autoGenerated: true
          });
        }
      }
      
      res.json({
        ok: true,
        timestamp: now,
        alertCount: alerts.length,
        alerts,
        metrics: {
          hourlyIngestion: hourlyRate,
          dailyAvgHourlyIngestion: dailyAvgHourly.toFixed(1),
          errorRate: (errorRate * 100).toFixed(2) + '%'
        }
      });
      
    } catch (error: any) {
      res.status(500).json({ ok: false, error: error.message });
    }
  }
);

// ============================================================
// SCHEDULED METRICS COLLECTION
// ============================================================

/**
 * Hourly metrics aggregation and cleanup
 */
export const hourlyMetricsRollup = onSchedule(
  { schedule: 'every 1 hours', memory: '256MiB', timeoutSeconds: 120 },
  async () => {
    logger.info('Running hourly metrics rollup');
    
    const db = getDb();
    const now = Date.now();
    
    try {
      // Get current hour stats
      const categories = ['ingestion', 'assessment', 'llm'];
      const summary: Record<string, any> = {};
      
      for (const cat of categories) {
        const currentSnap = await db.ref(`telemetry/current/${cat}`).once('value');
        summary[cat] = currentSnap.val() || {};
      }
      
      // Store hourly summary
      const hourKey = new Date(now).toISOString().substring(0, 13);
      await db.ref(`telemetry/hourly/${hourKey}`).set({
        timestamp: now,
        ...summary
      });
      
      // Cleanup old hourly metrics (keep 7 days)
      const cutoff = now - 7 * 24 * 60 * 60 * 1000;
      const cutoffHour = Math.floor(cutoff / (60 * 60 * 1000)) * (60 * 60 * 1000);
      
      for (const cat of categories) {
        const metricsRef = db.ref(`telemetry/metrics/${cat}`);
        const snap = await metricsRef.orderByKey().endAt(cutoffHour.toString()).limitToFirst(100).once('value');
        
        const toDelete = snap.val() || {};
        for (const key of Object.keys(toDelete)) {
          for (const metricName of Object.keys(toDelete[key])) {
            await db.ref(`telemetry/metrics/${cat}/${metricName}/${key}`).remove();
          }
        }
      }
      
      logger.info('Hourly metrics rollup complete', { summary });
      
    } catch (error) {
      logger.error('hourlyMetricsRollup error:', error);
    }
  }
);

/**
 * Daily drift check
 */
export const dailyDriftCheck = onSchedule(
  { schedule: 'every day 09:00', memory: '256MiB', timeoutSeconds: 60 },
  async () => {
    logger.info('Running daily drift check');
    
    const db = getDb();
    const now = Date.now();
    
    try {
      // Similar to checkDrift but stores results
      const last24h = now - 24 * 60 * 60 * 1000;
      
      const ingestion = await getMetricsForRange('ingestion', 'count', last24h, now);
      const errors = await getMetricsForRange('ingestion', 'errors', last24h, now);
      const assessments = await getMetricsForRange('assessment', 'count', last24h, now);
      
      const report = {
        timestamp: now,
        date: new Date(now).toISOString().substring(0, 10),
        ingestion: {
          total: ingestion.length,
          errors: errors.length,
          errorRate: ingestion.length > 0 ? (errors.length / ingestion.length * 100).toFixed(2) + '%' : '0%'
        },
        assessments: {
          total: assessments.length
        }
      };
      
      await db.ref(`telemetry/daily/${report.date}`).set(report);
      
      logger.info('Daily drift check complete', report);
      
    } catch (error) {
      logger.error('dailyDriftCheck error:', error);
    }
  }
);
