### System Status

#### `GET /getApiMeta`
*Public*

Get API version and status.

**Response:**
```json
{
  "version": "1.0.0",
  "status": "operational",
  "regions": ["ukraine", "taiwan", "iran", "global"],
  "marketCount": 120,
  "lastUpdate": "2025-01-08T12:00:00Z"
}
```

---

#### `GET /getBridgeStatus`
*Public*

Get Polymarket bridge sync status.

**Response:**
```json
{
  "status": "healthy",
  "lastSync": "2025-01-08T11:55:00Z",
  "marketsTracked": 120,
  "syncLag": "5m"
}