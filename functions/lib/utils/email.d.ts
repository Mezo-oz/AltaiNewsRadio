/**
 * Email utilities for newsletter delivery
 *
 * Uses SendGrid for production email sending.
 *
 * Setup:
 * 1. npm install @sendgrid/mail
 * 2. firebase functions:secrets:set SENDGRID_API_KEY
 * 3. Verify sender domain in SendGrid
 */
export interface EmailParams {
    to: string;
    subject: string;
    html: string;
    from?: string;
}
/**
 * Send newsletter email via SendGrid
 */
export declare function sendNewsletterEmail(params: EmailParams): Promise<void>;
/**
 * Send transactional email (password reset, verification, etc.)
 * Future use - same SendGrid integration
 */
export declare function sendTransactionalEmail(params: EmailParams): Promise<void>;
//# sourceMappingURL=email.d.ts.map