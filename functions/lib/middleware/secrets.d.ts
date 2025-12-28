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
export declare const SECRET_NAMES: {
    readonly GEMINI_API_KEY: "gemini-api-key";
    readonly OPENAI_API_KEY: "openai-api-key";
    readonly TELEGRAM_API_ID: "telegram-api-id";
    readonly TELEGRAM_API_HASH: "telegram-api-hash";
    readonly DISCORD_WEBHOOK_AUDIT: "discord-webhook-audit";
    readonly DISCORD_WEBHOOK_INGESTION: "discord-webhook-ingestion";
    readonly PINECONE_API_KEY: "pinecone-api-key";
    readonly SENDGRID_API_KEY: "sendgrid-api-key";
    readonly STRIPE_SECRET_KEY: "stripe-secret-key";
    readonly STRIPE_WEBHOOK_SECRET: "stripe-webhook-secret";
};
type SecretName = keyof typeof SECRET_NAMES;
/**
 * Get secret from Secret Manager
 *
 * For now, falls back to environment variables.
 * Migrate to Secret Manager for production.
 */
export declare function getSecret(name: SecretName): Promise<string | null>;
/**
 * Get required secret (throws if not found)
 */
export declare function requireSecret(name: SecretName): Promise<string>;
/**
 * Clear secret cache (for testing)
 */
export declare function clearSecretCache(): void;
/**
 * Redact sensitive values from logs
 *
 * Use before logging any object that might contain secrets.
 */
export declare function redactSecrets(obj: any): any;
/**
 * Safe logger that redacts secrets
 */
export declare const safeLogger: {
    info: (message: string, data?: any) => void;
    warn: (message: string, data?: any) => void;
    error: (message: string, data?: any) => void;
    debug: (message: string, data?: any) => void;
};
export {};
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
//# sourceMappingURL=secrets.d.ts.map