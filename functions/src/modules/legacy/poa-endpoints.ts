/**
 * PoA Chain Endpoints
 * 
 * HTTP endpoints for interacting with the PoA chain.
 * These provide a public "System Health Ledger" for transparency.
 * 
 * Add to: functions/src/modules/poa-endpoints.ts
 */

import { onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import { getDb, setCorsHeaders } from '../utils';
import { 
  checkCadenceViolations, 
  verifyReceiptChain, 
  emitHeartbeat,
  Component,
  EXPECTED_CADENCES
} from './receipts';

// ============================================================
// CONFIGURATION
// ============================================================

// In production, this would be your PoA server URL
const POA_SERVER_URL = process.env.POA_SERVER_URL || 'http://localhost:3030';

// ============================================================
// PUBLIC LEDGER ENDPOINT
// ============================================================

/**
 * Public system health ledger
 * Shows receipt statistics, chain status, and any violations
 */
export const getSystemLedger = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  const db = getDb();

  try {
    // Get latest receipts for each component
    const components: Component[] = [
      'scrapers', 'rss-feeds', 'telegram-api', 'assessments',
      'deepAssessmentV2', 'resolutions', 'calibration', 'polymarket',
      'smartTrigger', 'system'
    ];

    const latestReceipts: Record<string, any> = {};
    
    for (const component of components) {
      const snap = await db.ref(`receipts/_latest/${component}`).once('value');
      latestReceipts[component] = snap.val();
    }

    // Check for cadence violations
    const cadenceStatus = await checkCadenceViolations();

    // Get receipt counts
    const receiptsSnap = await db.ref('receipts').once('value');
    const receiptsData = receiptsSnap.val() || {};
    
    let totalReceipts = 0;
    let successCount = 0;
    let failureCount = 0;
    
    for (const component of components) {
      if (receiptsData[component]) {
        const componentReceipts = Object.values(receiptsData[component]) as any[];
        totalReceipts += componentReceipts.length;
        successCount += componentReceipts.filter((r: any) => r.success).length;
        failureCount += componentReceipts.filter((r: any) => !r.success).length;
      }
    }

    // Build response
    const ledger = {
      status: cadenceStatus.violations.length === 0 ? 'HEALTHY' : 'DEGRADED',
      timestamp: Date.now(),
      
      summary: {
        totalReceipts,
        successCount,
        failureCount,
        successRate: totalReceipts > 0 ? ((successCount / totalReceipts) * 100).toFixed(2) + '%' : 'N/A',
        componentsMonitored: components.length,
        healthyComponents: cadenceStatus.healthy.length,
        violatingComponents: cadenceStatus.violations.length
      },
      
      components: latestReceipts,
      
      cadence: {
        violations: cadenceStatus.violations.map(v => ({
          component: v.component,
          lastRun: new Date(v.lastRun).toISOString(),
          overdueByMinutes: Math.round(v.overdueBy / 60000)
        })),
        healthy: cadenceStatus.healthy,
        expectations: EXPECTED_CADENCES.map(e => ({
          component: e.component,
          expectedEvery: `${e.expectedIntervalMs / 60000} minutes`,
          grace: `${e.graceMs / 60000} minutes`
        }))
      },
      
      // For transparency
      verificationNote: 'All receipt hashes are cryptographically linked. Chain integrity can be verified via /verifyReceiptChain endpoint.'
    };

    res.json(ledger);

  } catch (error: any) {
    logger.error('[Ledger] Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// CHAIN VERIFICATION ENDPOINT
// ============================================================

/**
 * Verify receipt chain integrity for a component
 */
export const verifyReceiptChainEndpoint = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  const component = (req.query.component || 'system') as Component;
  const limit = parseInt(req.query.limit as string) || 100;

  try {
    const result = await verifyReceiptChain(component, limit);
    res.json({
      component,
      ...result,
      verifiedAt: Date.now()
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// RECEIPT LOOKUP
// ============================================================

/**
 * Look up a specific receipt by hash
 */
export const getReceiptByHash = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  const hash = req.query.hash as string;
  
  if (!hash) {
    res.status(400).json({ error: 'Missing hash parameter' });
    return;
  }

  const db = getDb();

  try {
    // Look up in hash index
    const indexSnap = await db.ref(`receipts/_byHash/${hash}`).once('value');
    const index = indexSnap.val();

    if (!index) {
      res.status(404).json({ error: 'Receipt not found', hash });
      return;
    }

    // Get full receipt
    const receiptSnap = await db.ref(`receipts/${index.component}/${index.receiptId}`).once('value');
    const receipt = receiptSnap.val();

    res.json({
      found: true,
      receipt,
      verification: {
        hashMatch: receipt?.receiptHash === hash,
        component: index.component,
        timestamp: new Date(index.timestamp).toISOString()
      }
    });

  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// RECENT RECEIPTS
// ============================================================

/**
 * Get recent receipts for a component
 */
export const getRecentReceipts = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  const component = req.query.component as Component;
  const limit = parseInt(req.query.limit as string) || 20;

  const db = getDb();

  try {
    if (component) {
      // Single component
      const snap = await db.ref(`receipts/${component}`)
        .orderByChild('endTime')
        .limitToLast(limit)
        .once('value');
      
      const receipts = snap.val() ? Object.values(snap.val()) : [];
      res.json({ component, receipts: receipts.reverse() });
    } else {
      // All components - get latest from each
      const components: Component[] = [
        'scrapers', 'rss-feeds', 'telegram-api', 'deepAssessmentV2',
        'polymarket', 'smartTrigger', 'system'
      ];
      
      const all: any[] = [];
      
      for (const c of components) {
        const snap = await db.ref(`receipts/${c}`)
          .orderByChild('endTime')
          .limitToLast(5)
          .once('value');
        
        if (snap.val()) {
          const receipts = Object.values(snap.val()) as any[];
          receipts.forEach(r => all.push({ ...r, _component: c }));
        }
      }
      
      // Sort by time, most recent first
      all.sort((a, b) => b.endTime - a.endTime);
      
      res.json({ receipts: all.slice(0, limit) });
    }

  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// SCHEDULED HEARTBEAT
// ============================================================

/**
 * Emit system heartbeat every 15 minutes
 */
export const systemHeartbeat = onSchedule({
  schedule: '*/15 * * * *',  // Every 15 minutes
  timeZone: 'UTC'
}, async (event) => {
  logger.info('[Heartbeat] Emitting system heartbeat...');
  
  try {
    const receipt = await emitHeartbeat();
    logger.info(`[Heartbeat] Success: ${receipt.receiptHash.substring(0, 16)}...`);
  } catch (error: any) {
    logger.error('[Heartbeat] Failed:', error);
  }
});

/**
 * Manual heartbeat trigger for testing
 */
export const triggerHeartbeat = onRequest({
  cors: true
}, async (req, res) => {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') { res.status(204).send(''); return; }

  try {
    const receipt = await emitHeartbeat();
    res.json({ success: true, receipt });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================================
// CADENCE ALERTS CHECK
// ============================================================

/**
 * Check for cadence violations and alert
 * Run every 30 minutes
 */
export const checkCadenceAlerts = onSchedule({
  schedule: '*/30 * * * *',
  timeZone: 'UTC'
}, async (event) => {
  logger.info('[Cadence] Checking for violations...');
  
  const { violations, healthy } = await checkCadenceViolations();
  
  if (violations.length > 0) {
    logger.warn(`[Cadence] ${violations.length} VIOLATIONS DETECTED:`);
    for (const v of violations) {
      logger.warn(`  - ${v.component}: overdue by ${Math.round(v.overdueBy / 60000)} minutes`);
    }
    
    // Store alert
    const db = getDb();
    await db.ref('alerts').push({
      type: 'CADENCE_VIOLATION',
      severity: 'high',
      violations,
      timestamp: Date.now(),
      read: false
    });
  } else {
    logger.info(`[Cadence] All ${healthy.length} components healthy`);
  }
});
