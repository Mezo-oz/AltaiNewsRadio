/**
 * Secrets Management
 * 
 * Use Google Cloud Secret Manager for all sensitive values.
 * Never store secrets in code, environment variables, or logs.
 * 
 * Setup:
 * 1. Enable Secret Manager API in GCP Console
 * 2. Create secrets: gcloud secrets create SECRET_NAME --data-file=./secret.txt
 * 3. Grant access: gcloud secrets add-iam-policy-binding SECRET_NAME \
 *      --member="serviceAccount:YOUR_PROJECT@appspot.gserviceaccount.com" \
 *      --role="roles/secretmanager.secretAccessor"
 */

import { logger } from 'firebase-functions';

// Use Firebase Functions config for now, migrate to Secret Manager later
// import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

// Secret names (create these in Secret Manager)
export const SECRET_NAMES = {
  GEMINI_API_KEY: 'gemini-api-key',
  OPENAI_API_KEY: 'openai-api-key',
  TELEGRAM_API_ID: 'telegram-api-id',
  TELEGRAM_API_HASH: 'telegram-api-hash',
  DISCORD_WEBHOOK_AUDIT: 'discord-webhook-audit',
  DISCORD_WEBHOOK_INGESTION: 'discord-webhook-ingestion',
  PINECONE_API_KEY: 'pinecone-api-key',
  SENDGRID_API_KEY: 'sendgrid-api-key',
  STRIPE_SECRET_KEY: 'stripe-secret-key',
  STRIPE_WEBHOOK_SECRET: 'stripe-webhook-secret'
} as const;

type SecretName = keyof typeof SECRET_NAMES;

// Cache for loaded secrets (memory only, never logged)
const secretCache = new Map<string, string>();

/**
 * Get secret from Secret Manager
 * 
 * For now, falls back to environment variables.
 * Migrate to Secret Manager for production.
 */
export async function getSecret(name: SecretName): Promise<string | null> {
  const secretId = SECRET_NAMES[name];
  
  // Check cache first
  if (secretCache.has(secretId)) {
    return secretCache.get(secretId)!;
  }
  
  // Try environment variable first (for local dev / current setup)
  const envValue = process.env[name];
  if (envValue) {
    secretCache.set(secretId, envValue);
    return envValue;
  }
  
  // TODO: Uncomment when ready to use Secret Manager
  /*
  try {
    const client = new SecretManagerServiceClient();
    const projectId = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT;
    
    const [version] = await client.accessSecretVersion({
      name: `projects/${projectId}/secrets/${secretId}/versions/latest`
    });
    
    const payload = version.payload?.data?.toString();
    if (payload) {
      secretCache.set(secretId, payload);
      return payload;
    }
  } catch (error: any) {
    logger.error(`[Secrets] Failed to load ${secretId}:`, error.message);
  }
  */
  
  logger.warn(`[Secrets] Secret ${name} not found`);
  return null;
}

/**
 * Get required secret (throws if not found)
 */
export async function requireSecret(name: SecretName): Promise<string> {
  const value = await getSecret(name);
  if (!value) {
    throw new Error(`Required secret ${name} not configured`);
  }
  return value;
}

/**
 * Clear secret cache (for testing)
 */
export function clearSecretCache(): void {
  secretCache.clear();
}

/**
 * Redact sensitive values from logs
 * 
 * Use before logging any object that might contain secrets.
 */
export function redactSecrets(obj: any): any {
  if (!obj) return obj;
  if (typeof obj !== 'object') return obj;
  
  const sensitiveKeys = [
    'apiKey', 'api_key', 'apikey',
    'secret', 'secretKey', 'secret_key',
    'password', 'passwd', 'pwd',
    'token', 'accessToken', 'access_token',
    'authorization', 'auth',
    'key', 'privateKey', 'private_key',
    'webhook', 'webhookUrl'
  ];
  
  const redacted = { ...obj };
  
  for (const key of Object.keys(redacted)) {
    const lowerKey = key.toLowerCase();
    
    if (sensitiveKeys.some(s => lowerKey.includes(s))) {
      redacted[key] = '[REDACTED]';
    } else if (typeof redacted[key] === 'object') {
      redacted[key] = redactSecrets(redacted[key]);
    }
  }
  
  return redacted;
}

/**
 * Safe logger that redacts secrets
 */
export const safeLogger = {
  info: (message: string, data?: any) => {
    logger.info(message, data ? redactSecrets(data) : undefined);
  },
  warn: (message: string, data?: any) => {
    logger.warn(message, data ? redactSecrets(data) : undefined);
  },
  error: (message: string, data?: any) => {
    logger.error(message, data ? redactSecrets(data) : undefined);
  },
  debug: (message: string, data?: any) => {
    logger.debug(message, data ? redactSecrets(data) : undefined);
  }
};

/**
 * Migration checklist for Secret Manager
 * 
 * 1. Enable API:
 *    gcloud services enable secretmanager.googleapis.com
 * 
 * 2. Create secrets:
 *    echo -n "YOUR_API_KEY" | gcloud secrets create gemini-api-key --data-file=-
 *    echo -n "YOUR_API_KEY" | gcloud secrets create openai-api-key --data-file=-
 *    # ... repeat for all secrets
 * 
 * 3. Grant access to Cloud Functions service account:
 *    gcloud secrets add-iam-policy-binding gemini-api-key \
 *      --member="serviceAccount:anrtestmap@appspot.gserviceaccount.com" \
 *      --role="roles/secretmanager.secretAccessor"
 * 
 * 4. Install SDK:
 *    npm install @google-cloud/secret-manager
 * 
 * 5. Uncomment Secret Manager code above
 * 
 * 6. Remove environment variables from Cloud Functions config
 * 
 * 7. Rotate any keys that were ever in code/logs
 */