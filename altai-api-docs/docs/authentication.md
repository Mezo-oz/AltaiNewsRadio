### Authentication

All authenticated endpoints require an API key passed in the `Authorization` header:

```
Authorization: Bearer YOUR_API_KEY

### Tiers

| Tier | Access | Rate Limit |
|------|--------|------------|
| **Public** | Markets, regions, basic metadata | 100 req/hour |
| **Free** | + Personal assessments, API key | 500 req/hour |
| **Pro** | + Deep assessments, deltas, bulk export | 5000 req/hour |