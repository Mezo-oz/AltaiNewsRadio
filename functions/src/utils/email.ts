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

import sgMail from '@sendgrid/mail';

export interface EmailParams {
  to: string;
  subject: string;
  html: string;
  from?: string;
}

// Default sender - verified domain
const DEFAULT_FROM = 'Altai News Radio <newsletter@altainewsrad.io>';

/**
 * Send newsletter email via SendGrid
 */
export async function sendNewsletterEmail(params: EmailParams): Promise<void> {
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
  
  sgMail.setApiKey(apiKey);
  
  try {
    const response = await sgMail.send({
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
  } catch (error: unknown) {
    const err = error as { response?: { body?: unknown } };
    console.error('[Email] SendGrid error:', err.response?.body || error);
    throw new Error(`Failed to send email to ${to}`);
  }
}

/**
 * Send transactional email (password reset, verification, etc.)
 * Future use - same SendGrid integration
 */
export async function sendTransactionalEmail(params: EmailParams): Promise<void> {
  return sendNewsletterEmail({
    ...params,
    from: params.from || 'noreply@altainewsrad.io'
  });
}