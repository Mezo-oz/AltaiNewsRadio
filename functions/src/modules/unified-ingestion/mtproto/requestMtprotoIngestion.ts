import { logger, getDb } from "../context";


/**
 * Request MTProto ingestion for a channel
 * 
 * This is now the PRIMARY ingestion path, not a fallback.
 * Called by scheduler for ALL channels.
 * Rate limited: 1 request per channel per 30 minutes
 * 
 * @param sourceKey - Internal registry key (for tracking/logging)
 * @param target - REAL Telegram identifier (username or ID) - what MTProto fetches
 * @param tier - Source tier (1, 2, or 3)
 * @param reason - Why this request was made
 */
export async function requestMtprotoIngestion(
  sourceKey: string, 
  target: string, 
  tier: number, 
  reason: string
): Promise<void> {
  const db = getDb();
  const now = Date.now();
  const key = `${now}`;

  // Rate limit: 1 request per target per 30 minutes
  const last = await db.ref(`system/mtproto/lastRequestByChannel/${target}`).once('value');
  if (last.exists() && now - last.val() < 30 * 60 * 1000) {
    logger.debug(`[MTProto] Rate limited for ${target} (source: ${sourceKey})`);
    return;
  }

  // Store request with BOTH sourceKey (internal) and target (Telegram identifier)
  // Pi worker MUST use 'target' field to fetch, NOT 'channel' or 'sourceKey'
  await db.ref(`mtproto_requests/telegram/${target}/${key}`).set({
    sourceKey,          // Internal registry key (for tracking)
    target,             // ← THIS IS WHAT PI MUST FETCH
    channel: target,    // Backward compatibility (deprecated, Pi should use 'target')
    tier,
    reason,
    requestedAt: now,
    status: 'pending',
    limit: 50,
    windowMinutes: 240
  });

  await db.ref(`system/mtproto/lastRequestByChannel/${target}`).set(now);
  logger.info(`[MTProto] Request enqueued: sourceKey=${sourceKey}, target=${target}`);
}

/**
 * Expire stale MTProto requests that Pi never processed
 * Prevents zombie "pending" state if Pi is down
 */
export async function expireStaleRequests(): Promise<number> {
  const db = getDb();
  const now = Date.now();
  const EXPIRE_AFTER_MS = 30 * 60 * 1000;  // 30 minutes
  
  let expired = 0;
  
  const requestsSnap = await db.ref('mtproto_requests/telegram').once('value');
  const requests = requestsSnap.val() || {};
  
  for (const [channel, channelRequests] of Object.entries<any>(requests)) {
    for (const [reqId, req] of Object.entries<any>(channelRequests || {})) {
      if (req.status !== 'pending') continue;
      
      const age = now - req.requestedAt;
      if (age > EXPIRE_AFTER_MS) {
        await db.ref(`mtproto_requests/telegram/${channel}/${reqId}/status`).set('expired');
        await db.ref(`mtproto_requests/telegram/${channel}/${reqId}/expiredAt`).set(now);
        logger.warn(`[MTProto] Expired stale request for ${channel}/${reqId} (age: ${Math.round(age / 60000)}min)`);
        expired++;
      }
    }
  }
  
  if (expired > 0) {
    logger.info(`[MTProto] Expired ${expired} stale requests`);
  }
  
  return expired;
}

/**
 * Record MTProto usage for proof-of-non-use auditing
 * Tracks daily totals at /system/mtproto/usage/{YYYY-MM-DD}
 */
export async function recordMtprotoUsage(ingested: number, curated: number = 0): Promise<void> {
  if (ingested === 0 && curated === 0) return;  // Don't write zeros
  
  const db = getDb();
  const date = new Date().toISOString().split('T')[0];  // YYYY-MM-DD
  
  await db.ref(`system/mtproto/usage/${date}`).transaction((current: any) => {
    const existing = current || { totalArticles: 0, totalCurated: 0, runs: 0 };
    return {
      totalArticles: existing.totalArticles + ingested,
      totalCurated: existing.totalCurated + curated,
      runs: existing.runs + 1,
      lastRunAt: Date.now()
    };
  });
  
  logger.info(`[MTProto] Recorded usage: +${ingested} articles (+${curated} curated) for ${date}`);
}