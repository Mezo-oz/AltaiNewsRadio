/**
 * PROMPT VERSIONING SYSTEM
 * 
 * Immutable storage and retrieval of prompts.
 * Enables rollback, A/B testing, and audit trails.
 * 
 * @version 1.0.0
 */

import { getDb } from '../../utils';
import { logger } from 'firebase-functions';
import * as crypto from 'crypto';

// ═══════════════════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════════════════

export type PromptType = 
  | 'assessment_deep'
  | 'assessment_triage'
  | 'assessment_fallback'
  | 'proposal_extraction'
  | 'source_annotation';

export interface PromptVersion {
  id: string;
  type: PromptType;
  version: string;
  content: string;
  contentHash: string;           // SHA256 of content (first 16 chars)
  promptContentHash: string;     // FIX #5: Full SHA256 for immutability guarantee
  createdAt: string;
  createdBy: string;
  isActive: boolean;
  notes?: string;
  parentVersion?: string;
}

export interface PromptMetadata {
  type: PromptType;
  activeVersion: string;
  versions: string[];
  lastUpdated: string;
}

// ═══════════════════════════════════════════════════════════════════════════════
// STORAGE
// ═══════════════════════════════════════════════════════════════════════════════

function computePromptHash(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex').substring(0, 16);
}

function computeFullPromptHash(content: string): string {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function generateVersionId(type: PromptType): string {
  const timestamp = Date.now().toString(36);
  return `${type}_v${timestamp}`;
}

export async function createPromptVersion(
  type: PromptType,
  content: string,
  createdBy: string,
  notes?: string
): Promise<PromptVersion> {
  const db = getDb();
  
  const versionId = generateVersionId(type);
  const contentHash = computePromptHash(content);
  
  // Check for duplicate content
  const existing = await findPromptByHash(type, contentHash);
  if (existing) {
    logger.warn(`[Prompts] Duplicate content detected: ${existing.id}`);
    return existing;
  }
  
  // Get current active version
  const currentActive = await getActivePrompt(type);
  
  const promptVersion: PromptVersion = {
    id: versionId,
    type,
    version: versionId,
    content,
    contentHash,
    promptContentHash: computeFullPromptHash(content),  // FIX #5: Full hash
    createdAt: new Date().toISOString(),
    createdBy,
    isActive: false,
    notes,
    parentVersion: currentActive?.id
  };
  
  // Write to immutable path
  await db.ref(`prompts/${type}/${versionId}`).set(promptVersion);
  
  // Update metadata
  const metaRef = db.ref(`prompts/${type}/_metadata`);
  const metaSnap = await metaRef.once('value');
  const meta = metaSnap.val() || { type, versions: [], activeVersion: null };
  
  meta.versions.push(versionId);
  meta.lastUpdated = new Date().toISOString();
  await metaRef.set(meta);
  
  logger.info(`[Prompts] Created ${versionId}`);
  return promptVersion;
}

export async function activatePromptVersion(
  type: PromptType,
  versionId: string
): Promise<void> {
  const db = getDb();
  
  // Verify version exists
  const versionSnap = await db.ref(`prompts/${type}/${versionId}`).once('value');
  if (!versionSnap.exists()) {
    throw new Error(`Prompt version not found: ${versionId}`);
  }
  
  // Deactivate current active
  const currentActive = await getActivePrompt(type);
  if (currentActive) {
    await db.ref(`prompts/${type}/${currentActive.id}/isActive`).set(false);
  }
  
  // Activate new version
  await db.ref(`prompts/${type}/${versionId}/isActive`).set(true);
  
  // Update metadata
  await db.ref(`prompts/${type}/_metadata/activeVersion`).set(versionId);
  
  logger.info(`[Prompts] Activated ${versionId}`);
}

// ═══════════════════════════════════════════════════════════════════════════════
// RETRIEVAL
// ═══════════════════════════════════════════════════════════════════════════════

export async function getActivePrompt(type: PromptType): Promise<PromptVersion | null> {
  const db = getDb();
  
  const metaSnap = await db.ref(`prompts/${type}/_metadata`).once('value');
  if (!metaSnap.exists()) return null;
  
  const meta = metaSnap.val() as PromptMetadata;
  if (!meta.activeVersion) return null;
  
  const versionSnap = await db.ref(`prompts/${type}/${meta.activeVersion}`).once('value');
  return versionSnap.exists() ? versionSnap.val() : null;
}

export async function getPromptVersion(
  type: PromptType,
  versionId: string
): Promise<PromptVersion | null> {
  const db = getDb();
  
  const snap = await db.ref(`prompts/${type}/${versionId}`).once('value');
  return snap.exists() ? snap.val() : null;
}

export async function listPromptVersions(type: PromptType): Promise<PromptVersion[]> {
  const db = getDb();
  
  const snap = await db.ref(`prompts/${type}`).once('value');
  if (!snap.exists()) return [];
  
  const versions: PromptVersion[] = [];
  snap.forEach((child: any) => {
    if (child.key !== '_metadata') {
      versions.push(child.val());
    }
  });
  
  return versions.sort((a, b) => 
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

async function findPromptByHash(
  type: PromptType,
  contentHash: string
): Promise<PromptVersion | null> {
  const versions = await listPromptVersions(type);
  return versions.find(v => v.contentHash === contentHash) || null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// CONVENIENCE
// ═══════════════════════════════════════════════════════════════════════════════

export async function getActivePromptContent(type: PromptType): Promise<string | null> {
  const prompt = await getActivePrompt(type);
  return prompt?.content || null;
}

export async function getActivePromptVersionId(type: PromptType): Promise<string | null> {
  const prompt = await getActivePrompt(type);
  return prompt?.id || null;
}

/**
 * Rollback to a previous version.
 */
export async function rollbackPrompt(
  type: PromptType,
  targetVersionId: string
): Promise<void> {
  const target = await getPromptVersion(type, targetVersionId);
  if (!target) {
    throw new Error(`Cannot rollback: version ${targetVersionId} not found`);
  }
  
  await activatePromptVersion(type, targetVersionId);
  logger.info(`[Prompts] Rolled back ${type} to ${targetVersionId}`);
}
