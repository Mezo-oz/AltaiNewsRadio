/**
 * Patch Types and Utilities for Safe JSON Updates
 * Ensures atomic, auditable, reversible changes to structured intelligence data
 */

import * as admin from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';

// ============================================================================
// TYPES
// ============================================================================

export interface PatchOperation {
  file: string;
  operation: 'update' | 'append' | 'remove' | 'append_event' | 'update_indicator';
  path: string;
  oldValue?: any;
  newValue: any;
  reason: string;
  sources: string[];
  confidence: 'high' | 'medium' | 'low';
  eventDate?: string;
}

export interface PatchBatch {
  region: string;
  timestamp: string;
  patches: PatchOperation[];
  overallConfidence: 'high' | 'medium' | 'low';
}

export interface PatchResult {
  success: boolean;
  patchId: string;
  appliedAt: string;
  errors?: string[];
  archivedVersion?: string;
}

export interface UpdateLog {
  id: string;
  timestamp: string;
  region: string;
  file: string;
  operation: string;
  path: string;
  oldValue: any;
  newValue: any;
  reason: string;
  sources: string[];
  confidence: string;
  status: 'applied' | 'rejected' | 'pending_review';
  reviewedBy?: string;
  reviewedAt?: string;
}

// ============================================================================
// PATH UTILITIES
// ============================================================================

/**
 * Safely get a nested value from an object using a path string
 * e.g., "leaders[0].name" or "political.regimeStability.score"
 */
export function getValueAtPath(obj: any, pathStr: string): any {
  const parts = pathStr.split(/\.|\[|\]/).filter(Boolean);
  let current = obj;
  
  for (const part of parts) {
    if (current === undefined || current === null) return undefined;
    current = current[part];
  }
  
  return current;
}

/**
 * Safely set a nested value in an object using a path string
 */
export function setValueAtPath(obj: any, pathStr: string, value: any): void {
  const parts = pathStr.split(/\.|\[|\]/).filter(Boolean);
  let current = obj;
  
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (current[part] === undefined) {
      // Create array or object based on next part
      const nextPart = parts[i + 1];
      current[part] = /^\d+$/.test(nextPart) ? [] : {};
    }
    current = current[part];
  }
  
  current[parts[parts.length - 1]] = value;
}

/**
 * Deep clone an object
 */
export function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

// ============================================================================
// PATCH APPLICATION
// ============================================================================

/**
 * Apply a single patch operation to a JSON object
 */
export function applyPatch(data: any, patch: PatchOperation): { success: boolean; error?: string } {
  try {
    const cloned = deepClone(data);
    
    switch (patch.operation) {
      case 'update': {
        const currentValue = getValueAtPath(cloned, patch.path);
        if (patch.oldValue !== undefined && JSON.stringify(currentValue) !== JSON.stringify(patch.oldValue)) {
          return { 
            success: false, 
            error: `Current value doesn't match expected oldValue. Expected: ${JSON.stringify(patch.oldValue)}, Got: ${JSON.stringify(currentValue)}` 
          };
        }
        setValueAtPath(cloned, patch.path, patch.newValue);
        break;
      }
      
      case 'append': {
        const arr = getValueAtPath(cloned, patch.path);
        if (!Array.isArray(arr)) {
          return { success: false, error: `Path ${patch.path} is not an array` };
        }
        arr.push(patch.newValue);
        break;
      }
      
      case 'append_event': {
        // Special handling for timeline events
        const events = getValueAtPath(cloned, 'events');
        if (!Array.isArray(events)) {
          return { success: false, error: 'events is not an array' };
        }
        // Insert in chronological order
        const newEvent = patch.newValue;
        const insertIndex = events.findIndex((e: any) => e.date > newEvent.date);
        if (insertIndex === -1) {
          events.push(newEvent);
        } else {
          events.splice(insertIndex, 0, newEvent);
        }
        break;
      }
      
      case 'update_indicator': {
        // Special handling for indicator updates
        const indicator = getValueAtPath(cloned, patch.path);
        if (!indicator || typeof indicator !== 'object') {
          return { success: false, error: `Indicator at ${patch.path} not found` };
        }
        Object.assign(indicator, patch.newValue);
        break;
      }
      
      case 'remove': {
        const parts = patch.path.split(/\.|\[|\]/).filter(Boolean);
        const parentPath = parts.slice(0, -1).join('.');
        const key = parts[parts.length - 1];
        const parent = parentPath ? getValueAtPath(cloned, parentPath) : cloned;
        
        if (Array.isArray(parent)) {
          parent.splice(parseInt(key), 1);
        } else if (parent && typeof parent === 'object') {
          delete parent[key];
        }
        break;
      }
      
      default:
        return { success: false, error: `Unknown operation: ${patch.operation}` };
    }
    
    // Update lastUpdated field
    if (cloned.lastUpdated) {
      cloned.lastUpdated = new Date().toISOString().split('T')[0];
    }
    
    // Copy back to original
    Object.keys(data).forEach(k => delete data[k]);
    Object.assign(data, cloned);
    
    return { success: true };
  } catch (error) {
    return { success: false, error: `Patch application failed: ${error}` };
  }
}

// ============================================================================
// ARCHIVE & VERSIONING
// ============================================================================

const db = admin.firestore();

/**
 * Archive the current version of a file before applying updates
 */
export async function archiveVersion(
  region: string, 
  fileType: string, 
  currentData: any
): Promise<string> {
  const timestamp = new Date().toISOString();
  const archiveId = `${region}_${fileType}_${timestamp}`;
  
  await db.collection('data_archives').doc(archiveId).set({
    region,
    fileType,
    timestamp,
    data: currentData,
  });
  
  return archiveId;
}

/**
 * Get the previous version of a file
 */
export async function getPreviousVersion(
  region: string, 
  fileType: string
): Promise<any | null> {
  const snapshot = await db.collection('data_archives')
    .where('region', '==', region)
    .where('fileType', '==', fileType)
    .orderBy('timestamp', 'desc')
    .limit(1)
    .get();
  
  if (snapshot.empty) return null;
  return snapshot.docs[0].data().data;
}

/**
 * Rollback to a previous version
 */
export async function rollbackToVersion(archiveId: string): Promise<any | null> {
  const doc = await db.collection('data_archives').doc(archiveId).get();
  if (!doc.exists) return null;
  return doc.data()?.data;
}

// ============================================================================
// UPDATE LOGGING
// ============================================================================

/**
 * Log an update for audit trail
 */
export async function logUpdate(
  patch: PatchOperation,
  region: string,
  status: 'applied' | 'rejected' | 'pending_review',
  error?: string
): Promise<string> {
  const logEntry: UpdateLog = {
    id: `update_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    timestamp: new Date().toISOString(),
    region,
    file: patch.file,
    operation: patch.operation,
    path: patch.path,
    oldValue: patch.oldValue,
    newValue: patch.newValue,
    reason: patch.reason,
    sources: patch.sources,
    confidence: patch.confidence,
    status,
  };
  
  await db.collection('update_logs').doc(logEntry.id).set({
    ...logEntry,
    error: error || null,
  });
  
  return logEntry.id;
}

/**
 * Get recent update logs for a region
 */
export async function getUpdateLogs(
  region: string,
  limit: number = 50
): Promise<UpdateLog[]> {
  const snapshot = await db.collection('update_logs')
    .where('region', '==', region)
    .orderBy('timestamp', 'desc')
    .limit(limit)
    .get();
  
  return snapshot.docs.map(doc => doc.data() as UpdateLog);
}

/**
 * Mark an update as reviewed
 */
export async function reviewUpdate(
  logId: string,
  reviewedBy: string,
  approved: boolean
): Promise<void> {
  await db.collection('update_logs').doc(logId).update({
    status: approved ? 'applied' : 'rejected',
    reviewedBy,
    reviewedAt: new Date().toISOString(),
  });
}

// ============================================================================
// BATCH PROCESSING
// ============================================================================

/**
 * Generate a unique patch batch ID
 */
export function generatePatchBatchId(): string {
  return `batch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Save a pending patch batch for review
 */
export async function savePendingPatchBatch(batch: PatchBatch): Promise<string> {
  const batchId = generatePatchBatchId();
  
  await db.collection('pending_patches').doc(batchId).set({
    ...batch,
    batchId,
    createdAt: new Date().toISOString(),
    status: 'pending',
  });
  
  return batchId;
}

/**
 * Get all pending patch batches
 */
export async function getPendingPatches(): Promise<(PatchBatch & { batchId: string })[]> {
  const snapshot = await db.collection('pending_patches')
    .where('status', '==', 'pending')
    .orderBy('createdAt', 'desc')
    .get();
  
  return snapshot.docs.map(doc => doc.data() as PatchBatch & { batchId: string });
}

/**
 * Approve or reject a pending patch batch
 */
export async function resolvePatchBatch(
  batchId: string,
  approved: boolean,
  reviewedBy: string
): Promise<void> {
  await db.collection('pending_patches').doc(batchId).update({
    status: approved ? 'approved' : 'rejected',
    reviewedBy,
    reviewedAt: new Date().toISOString(),
  });
}
