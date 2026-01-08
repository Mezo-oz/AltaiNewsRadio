### Ensemble & Calibration

#### `GET /getEnsembleForecast`
*Authenticated*

Get ensemble model forecast combining multiple signals.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| `marketId` | string | Yes | Market slug or ID |

**Response:**
```json
{
  "marketId": "will-russia-use-nuclear-weapons",
  "ensemble": {
    "probability": 0.048,
    "components": [
      { "model": "base_rate", "weight": 0.2, "probability": 0.02 },
      { "model": "indicator_model", "weight": 0.3, "probability": 0.05 },
      { "model": "llm_assessment", "weight": 0.3, "probability": 0.06 },
      { "model": "market_informed", "weight": 0.2, "probability": 0.04 }
    ]
  }
}
```

---

#### `GET /getCalibrationReport`
*Authenticated*

Get model calibration metrics.

**Response:**
```json
{
  "period": "2024-01-01 to 2025-01-08",
  "resolvedMarkets": 156,
  "brierScore": 0.142,
  "calibration": [
    { "bucket": "0-10%", "predicted": 0.05, "actual": 0.04, "count": 42 },
    { "bucket": "10-20%", "predicted": 0.15, "actual": 0.18, "count": 28 }
  ],
  "comparisonToMarket": {
    "altaiBrier": 0.142,
    "marketBrier": 0.158,
    "improvement": "10.1%"
  }
}