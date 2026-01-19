/**
 * SCHEDULED MARKER CLEANUP
 *
 * Runs daily to delete markers older than 7 days from RTDB /features.
 * This enforces the same TTL concept used client-side in useMarkers.ts.
 *
 * Schedule: Every day at 00:00 UTC
 *
 * @module functions/scheduled-marker-cleanup
 */

import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger } from 'firebase-functions';
import * as admin from 'firebase-admin';

// Initialize Firebase Admin if needed
if (!admin.apps.length) {
  admin.initializeApp();
}

// TTL: 7 days in milliseconds (matches editor-react/src/lib/config.ts)
const MARKER_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Daily cleanup of expired markers from RTDB /features
 * Runs at midnight UTC every day
 */
export const scheduledMarkerCleanup = onSchedule(
  {
    schedule: '0 0 * * *', // Every day at 00:00 UTC
    timeZone: 'UTC',
    memory: '256MiB',
    timeoutSeconds: 60,
  },
  async () => {
    const db = admin.database();
    const now = Date.now();
    const cutoff = now - MARKER_TTL_MS;

    logger.info('[MarkerCleanup] Starting cleanup', {
      cutoffDate: new Date(cutoff).toISOString(),
      ttlDays: 7,
    });

    try {
      const snapshot = await db.ref('features').once('value');
      const features = snapshot.val() || {};

      let total = 0;
      let deletedCount = 0;
      const toDelete: string[] = [];

      for (const [id, feature] of Object.entries(features)) {
        total++;
        const f = feature as any;
        const createdAt =
          f.properties?.createdAt ||
          f.properties?.timestamp ||
          f.updatedAt ||
          0;

        if (createdAt < cutoff) {
          toDelete.push(id);
          const ageInDays = Math.floor((now - createdAt) / (24 * 60 * 60 * 1000));
          logger.info('[MarkerCleanup] Marking for deletion', { id, ageInDays });
        }
      }

      if (toDelete.length > 0) {
        const updates: Record<string, null> = {};
        for (const id of toDelete) {
          updates[id] = null;
        }
        await db.ref('features').update(updates);
        deletedCount = toDelete.length;
        logger.info('[MarkerCleanup] Deleted expired markers', { deletedCount });
      }

      logger.info('[MarkerCleanup] Cleanup complete', {
        totalMarkers: total,
        deletedMarkers: deletedCount,
        remainingMarkers: total - deletedCount,
      });
    } catch (error: any) {
      logger.error('[MarkerCleanup] Error during cleanup', {
        message: error.message,
      });
      throw error;
    }
  }
);
