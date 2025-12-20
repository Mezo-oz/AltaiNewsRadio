"use strict";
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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendNewsletterEmail = sendNewsletterEmail;
exports.sendTransactionalEmail = sendTransactionalEmail;
const mail_1 = __importDefault(require("@sendgrid/mail"));
// Default sender - verified domain
const DEFAULT_FROM = 'Altai News Radio <newsletter@altainewsrad.io>';
/**
 * Send newsletter email via SendGrid
 */
async function sendNewsletterEmail(params) {
    var _a;
    const { to, subject, html, from } = params;
    // Read from secrets (set via: firebase functions:secrets:set SENDGRID_API_KEY)
    const apiKey = process.env.SENDGRID_API_KEY;
    if (!apiKey) {
        // Fallback to stub mode if no API key
        console.log('[Email] STUB MODE - No SENDGRID_API_KEY set');
        console.log('[Email] Would send to:', to);
        console.log('[Email] Subject:', subject);
        console.log('[Email] HTML length:', html.length, 'chars');
        return;
    }
    mail_1.default.setApiKey(apiKey);
    try {
        const response = await mail_1.default.send({
            to,
            from: from || DEFAULT_FROM,
            replyTo: 'noreply@altainewsrad.io',
            subject,
            text: 'View this newsletter at https://altainewsrad.io',
            html,
            headers: {
                'List-Unsubscribe': '<https://altainewsrad.io/unsubscribe>'
            }
        });
        console.log('[Email] Sent successfully to:', to, 'Status:', response[0].statusCode);
    }
    catch (error) {
        const err = error;
        console.error('[Email] SendGrid error:', ((_a = err.response) === null || _a === void 0 ? void 0 : _a.body) || error);
        throw new Error(`Failed to send email to ${to}`);
    }
}
/**
 * Send transactional email (password reset, verification, etc.)
 * Future use - same SendGrid integration
 */
async function sendTransactionalEmail(params) {
    return sendNewsletterEmail(Object.assign(Object.assign({}, params), { from: params.from || 'noreply@altainewsrad.io' }));
}
//# sourceMappingURL=email.js.map