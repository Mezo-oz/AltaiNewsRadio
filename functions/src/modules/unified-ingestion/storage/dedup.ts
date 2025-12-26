import { getDb } from "../context";
import type { Article } from "../core/types";

/**
 * Check for duplicates using URL + hash + fingerprint
 * Per ChatGPT review: some sources republish with tiny changes
 */
export async function checkDuplicate(article: Article): Promise<{ isDuplicate: boolean; reason?: string }> {
  const db = getDb();
  
  // Level 1: Canonical URL (primary)
  const urlKey = article.canonicalUrl.replace(/[.#$\/\[\]]/g, '_');
  const urlSnap = await db.ref(`dedup/urls/${urlKey}`).once('value');
  if (urlSnap.exists()) {
    return { isDuplicate: true, reason: 'canonical_url' };
  }
  
  // Level 2: Content hash (secondary)
  const hashSnap = await db.ref(`content_hashes/${article.audit.contentHash}`).once('value');
  if (hashSnap.exists()) {
    return { isDuplicate: true, reason: 'content_hash' };
  }
  
  // Level 3: Fingerprint - title + first 400 chars (tertiary)
  if (article.audit.fingerprint) {
    const fpSnap = await db.ref(`dedup/fingerprints/${article.audit.fingerprint}`).once('value');
    if (fpSnap.exists()) {
      return { isDuplicate: true, reason: 'fingerprint' };
    }
  }
  
  return { isDuplicate: false };
}