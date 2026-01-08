## Rate Limits

Rate limits are applied per API key:

| Tier | Requests/Hour | Burst |
|------|---------------|-------|
| Public (no key) | 100 | 10/min |
| Free | 500 | 50/min |
| Pro | 5000 | 200/min |

Rate limit headers are included in responses:

```
X-RateLimit-Limit: 500
X-RateLimit-Remaining: 487
X-RateLimit-Reset: 1704722400