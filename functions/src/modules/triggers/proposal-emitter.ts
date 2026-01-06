/**
 * PROPOSAL EMITTER TRIGGER
 * 
 * FIX #3: Anti-thrash guards integrated.
 * Debounces proposal emission and skip retries.
 * 
 * @version 1.1.0
 */

import * as functions from 'firebase-functions/v1';
import { getDb } from '../../utils';
import { logger } from 'firebase-functions';

import {
  tryGenerateProposal,
  writeProposal,
  checkDuplicateProposal
} from '../world-model-proposals';

import { getCanonicalActorId } from '../core/actor-canonicalization';
import { getSourceTier } from '../core/source-registry';
import {
  canEmitProposal,
  recordProposalEmission,
  canTriggerSkipRetry,
  recordSkipRetryTrigger,
  detectBurst,
  getPacketEmissionStats
} from '../core/anti-thrash';

// ═══════════════════════════════════════════════════════════════════════════════
// ENTITY EXTRACTION (STUB)
// ═══════════════════════════════════════════════════════════════════════════════

interface ExtractedEntities {
  actorName?: string;
  organizationName?: string;
  role?: string;
}

/**
 * Extract entities from packet text.
 * TODO: Replace with actual NER or LLM extraction.
 */
function extractEntities(text: string): ExtractedEntities | null {
  // Simple regex-based extraction (placeholder)
  const appointmentMatch = text.match(/([A-Z][a-z]+ [A-Z][a-z]+) (?:appointed|named|became) (?:as )?(?:the )?(.+?) (?:of|at) (.+)/i);
  
  if (appointmentMatch) {
    return {
      actorName: appointmentMatch[1],
      role: appointmentMatch[2],
      organizationName: appointmentMatch[3]
    };
  }
  
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// OSINT PACKET TRIGGER
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Fires when a new OSINT packet is created.
 * Path: osint_packets/{country}/packets/{packetId}
 * 
 * FIX #3: Includes anti-thrash guards.
 */
export const onOsintPacketCreate = functions
  .runWith({ timeoutSeconds: 60 })
  .database.ref('osint_packets/{country}/packets/{packetId}')
  .onCreate(async (snapshot, context) => {
    const { country, packetId } = context.params;
    const packet = snapshot.val();
    
    // FIX #3: Burst detection
    if (detectBurst(country)) {
      logger.warn(`[ProposalEmitter] Burst mode for ${country}, processing with caution`);
    }
    
    logger.info(`[ProposalEmitter] New packet: ${packetId} (${country})`);
    
    try {
      const text = packet.text || packet.content || '';
      if (!text || text.length < 50) {
        return null; // Too short to analyze
      }
      
      // FIX #3: Check emission cap
      if (!(await canEmitProposal(packetId))) {
        const stats = getPacketEmissionStats(packetId);
        logger.info(`[ProposalEmitter] Cap reached for ${packetId}: ${stats.count} proposals`);
        return null;
      }
      
      // Extract entities
      const entities = extractEntities(text);
      if (!entities?.actorName) {
        return null; // No structural claim detected
      }
      
      // Build emission context
      const sourceId = packet.source || packet.channel || 'unknown';
      const sourceTier = getSourceTier(sourceId);
      const sourceReliability = sourceTier === 1 ? 0.9 : sourceTier === 2 ? 0.7 : 0.5;
      
      const actorId = getCanonicalActorId(entities.actorName);
      const orgId = entities.organizationName 
        ? entities.organizationName.toLowerCase().replace(/\s+/g, '_')
        : undefined;
      
      // Try to generate proposal
      const proposal = tryGenerateProposal(
        {
          claimText: text,
          sourcePacketId: packetId,
          sourceReliability,
          country,
          claimTimestamp: packet.timestamp 
            ? new Date(packet.timestamp).toISOString()
            : new Date().toISOString(),
          assessmentId: undefined
        },
        {
          actorId,
          actorName: entities.actorName,
          organizationId: orgId,
          organizationName: entities.organizationName,
          role: entities.role
        }
      );
      
      if (!proposal) {
        return null;
      }
      
      // Check for duplicates
      const isDupe = await checkDuplicateProposal(country, proposal.contentHash!);
      if (isDupe) {
        logger.info(`[ProposalEmitter] Duplicate detected: ${proposal.proposalId}`);
        return null;
      }
      
      // Write proposal
      const result = await writeProposal(proposal);
      
      if (result.success) {
        // FIX #3: Record emission
        recordProposalEmission(packetId);
        logger.info(`[ProposalEmitter] Created proposal: ${proposal.proposalId}`);
      } else {
        logger.warn(`[ProposalEmitter] Failed: ${result.error}`);
      }
      
    } catch (error: any) {
      logger.error(`[ProposalEmitter] Error: ${error.message}`);
    }
    
    // FIX #3: Debounced skip retry trigger
    await triggerSkipRetryForCountryDebounced(country);
    
    return null;
  });

// ═══════════════════════════════════════════════════════════════════════════════
// SKIP RETRY TRIGGER (DEBOUNCED)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * When new OSINT arrives, check if any skipped markets for that country
 * should be retried. Debounced per-country.
 * 
 * FIX #3: 15-minute debounce window.
 */
async function triggerSkipRetryForCountryDebounced(country: string): Promise<void> {
  // FIX #3: Check debounce
  if (!(await canTriggerSkipRetry(country))) {
    return; // Within debounce window
  }
  
  try {
    const db = getDb();
    
    // Find markets for this country
    const marketsSnap = await db.ref('markets')
      .orderByChild('country')
      .equalTo(country)
      .once('value');
    
    if (!marketsSnap.exists()) return;
    
    const marketIds: string[] = [];
    marketsSnap.forEach((child: any) => {
      marketIds.push(child.key);
    });
    
    let triggeredCount = 0;
    
    // Check each market's skip records
    for (const marketId of marketIds) {
      const skipsSnap = await db.ref(`assessment_skips/${marketId}`)
        .orderByKey()
        .limitToLast(1)
        .once('value');
      
      if (!skipsSnap.exists()) continue;
      
      let latestSkip: any = null;
      skipsSnap.forEach((child: any) => {
        latestSkip = child.val();
      });
      
      if (latestSkip?.retryable && 
          ['NO_RECENT_PACKETS', 'LOW_EVIDENCE_MASS'].includes(latestSkip.skipReason)) {
        // New data arrived - mark for retry
        await db.ref(`assessment_retry_queue/${marketId}`).set({
          triggeredAt: new Date().toISOString(),
          reason: 'new_osint_packet',
          country
        });
        triggeredCount++;
      }
    }
    
    if (triggeredCount > 0) {
      // FIX #3: Record trigger to prevent rapid re-triggers
      await recordSkipRetryTrigger(country);
      logger.info(`[ProposalEmitter] Triggered ${triggeredCount} retries for ${country}`);
    }
    
  } catch (error: any) {
    logger.error(`[ProposalEmitter] Retry trigger failed: ${error.message}`);
  }
}
