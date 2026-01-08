### Subscription

#### `GET /checkSubscription`
*Requires Firebase Auth*

Check current subscription status.

**Headers:**
```
Authorization: Bearer FIREBASE_ID_TOKEN
```

**Response:**
```json
{
  "isPremium": true,
  "status": "active",
  "plan": "annual",
  "currentPeriodEnd": "2026-01-08T00:00:00Z",
  "cancelAtPeriodEnd": false
}
```

---

#### `POST /createCheckoutSession`
*Requires Firebase Auth*

Create Stripe checkout session for subscription.

**Headers:**
```
Authorization: Bearer FIREBASE_ID_TOKEN
Content-Type: application/json
```

**Body:**
```json
{
  "plan": "annual"
}
```

**Response:**
```json
{
  "url": "https://checkout.stripe.com/c/pay/cs_live_..."
}
```

---

#### `POST /createPortalSession`
*Requires Firebase Auth*

Create Stripe billing portal session.

**Response:**
```json
{
  "url": "https://billing.stripe.com/p/session/..."
}