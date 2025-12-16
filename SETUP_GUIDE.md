# Stripe Integration Setup Guide

## Overview
This setup provides secure payment processing with:
- **$15/month** for monthly subscriptions
- **$10/month** ($120/year) for annual subscriptions

## Security Features
✅ Passwords handled by Firebase Auth (bcrypt-like hashing, never stored in database)  
✅ Subscription status ONLY writable by server (Cloud Functions)  
✅ Webhook signature verification prevents fake events  
✅ User cannot edit their own subscription status  
✅ Admin-only access to sensitive data  

---

## Step 1: Set Up Stripe Account

1. Go to https://dashboard.stripe.com
2. Create an account (or use existing)
3. Get your API keys from **Developers > API Keys**:
   - `Publishable key` (pk_live_xxx or pk_test_xxx)
   - `Secret key` (sk_live_xxx or sk_test_xxx)

---

## Step 2: Create Stripe Products & Prices

In Stripe Dashboard > **Products**:

### Product: "Altai Pro"

Create two prices:

| Price Name | Amount | Billing | Price ID |
|------------|--------|---------|----------|
| Monthly | $15.00 | Monthly | price_xxx (copy this) |
| Annual | $120.00 | Yearly | price_yyy (copy this) |

---

## Step 3: Set Up Webhook

In Stripe Dashboard > **Developers > Webhooks**:

1. Click **Add endpoint**
2. URL: `https://us-central1-anrtestmap.cloudfunctions.net/stripeWebhook`
3. Select events:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`
4. Copy the **Signing secret** (whsec_xxx)

---

## Step 4: Configure Firebase Functions

### Install dependencies:
```bash
cd functions
npm install
```

### Set environment variables:
```bash
firebase functions:config:set \
  stripe.secret_key="sk_live_xxx" \
  stripe.webhook_secret="whsec_xxx" \
  stripe.price_monthly="price_xxx" \
  stripe.price_annual="price_yyy"
```

### Deploy functions:
```bash
firebase deploy --only functions
```

---

## Step 5: Update Database Rules

Replace your `database.rules.json` with the secure version provided:

```bash
firebase deploy --only database
```

**CRITICAL**: The new rules prevent users from editing their own subscription!

---

## Step 6: Update Frontend

Copy these files to your `src/` folder:
- `src/hooks/useAuth.ts`
- `src/hooks/usePayments.ts`
- `src/components/AuthModal.tsx`
- `src/components/PricingPage.tsx`

Update your firebase.ts to include Functions:
```typescript
import { getFunctions } from 'firebase/functions';
export const functions = getFunctions(app);
```

---

## Step 7: Set Up Stripe Customer Portal

In Stripe Dashboard > **Settings > Billing > Customer Portal**:

1. Enable the portal
2. Configure allowed actions:
   - ✅ Update payment method
   - ✅ View invoice history
   - ✅ Cancel subscription
3. Set business info and branding

---

## Testing (Use Test Mode)

1. Use Stripe test keys (pk_test_xxx, sk_test_xxx)
2. Test card number: `4242 4242 4242 4242`
3. Any future expiry, any CVC

---

## File Structure

```
/
├── functions/
│   ├── src/
│   │   └── index.ts          # Cloud Functions (Stripe handlers)
│   ├── package.json
│   └── tsconfig.json
├── src/
│   ├── hooks/
│   │   ├── useAuth.ts        # Authentication hook
│   │   └── usePayments.ts    # Stripe payments hook
│   ├── components/
│   │   ├── AuthModal.tsx     # Login/Signup modal
│   │   └── PricingPage.tsx   # Pricing page
│   └── ...
├── database.rules.json       # Secure rules (subscription write = admin only)
└── firebase.json
```

---

## Security Checklist

- [ ] Database rules deployed (subscription not user-writable)
- [ ] Webhook secret configured
- [ ] Using LIVE keys in production (not test keys)
- [ ] Customer portal configured
- [ ] Functions deployed and working
- [ ] Test purchase successful

---

## Troubleshooting

### "Permission denied" when subscribing
→ User not authenticated. Check auth state.

### Webhook events not processing
→ Check webhook URL and signing secret match.

### Subscription not updating after payment
→ Check Cloud Functions logs: `firebase functions:log`

### User can still edit subscription
→ Database rules not deployed. Run `firebase deploy --only database`

---

## Support

For issues with:
- **Stripe**: https://stripe.com/docs
- **Firebase Functions**: https://firebase.google.com/docs/functions
- **This integration**: Check Cloud Functions logs first
