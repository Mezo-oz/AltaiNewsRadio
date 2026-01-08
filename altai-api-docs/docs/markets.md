### Markets

#### `GET /listMarketsForRegion`

List all tracked markets for a region.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| `region` | string | Yes | Region ID: `ukraine`, `taiwan`, `iran`, `global` |

**Response:**
```json
{
  "markets": [
    {
      "id": "will-russia-use-nuclear-weapons",
      "question": "Will Russia use nuclear weapons in Ukraine by Dec 31, 2025?",
      "probability": 0.03,
      "altaiProbability": 0.05,
      "delta": 2,
      "lastUpdated": "2025-01-08T12:00:00Z",
      "region": "ukraine"
    }
  ],
  "count": 42
}
```

---

#### `GET /getMarketDetail`

Get detailed information about a specific market.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| `marketId` | string | Yes | Market slug or ID |

**Response:**
```json
{
  "id": "will-russia-use-nuclear-weapons",
  "question": "Will Russia use nuclear weapons in Ukraine by Dec 31, 2025?",
  "probability": 0.03,
  "altaiProbability": 0.05,
  "delta": 2,
  "volume": 1250000,
  "deadline": "2025-12-31",
  "polymarketUrl": "https://polymarket.com/event/...",
  "region": "ukraine",
  "lastUpdated": "2025-01-08T12:00:00Z"
}
```

---

#### `GET /getMarketsWithDivergence`

Get markets where Altai's assessment diverges significantly from market price.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| `minDelta` | number | No | Minimum absolute delta (default: 5) |
| `region` | string | No | Filter by region |

**Response:**
```json
{
  "markets": [
    {
      "id": "will-ukraine-join-nato-2025",
      "question": "Will Ukraine join NATO by end of 2025?",
      "marketProbability": 0.08,
      "altaiProbability": 0.02,
      "delta": -6,
      "signal": "ALTAI_LOWER"
    }
  ],
  "count": 12
}