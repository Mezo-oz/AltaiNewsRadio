### Assessments

#### `GET /getMarketAssessment` 
*Public*

Get Altai's current assessment for a market.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| `marketId` | string | Yes | Market slug or ID |

**Response:**
```json
{
  "marketId": "will-russia-use-nuclear-weapons",
  "probability": 0.05,
  "confidence": "medium",
  "lastUpdated": "2025-01-08T12:00:00Z",
  "drivers": [
    "No tactical military necessity identified",
    "Severe international consequences remain deterrent",
    "Recent rhetoric unchanged from baseline"
  ]
}
```

---

#### `GET /getDeepAssessment`
*Pro Only*

Deep assessments are generated only when the system determines
that evidence justifies an update. Pro access does not force reassessment.

Get full AI-generated deep assessment with sources and reasoning.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| `marketId` | string | Yes | Market slug or ID |

**Response:**
```json
{
  "marketId": "will-russia-use-nuclear-weapons",
  "probability": 0.05,
  "confidence": "medium",
  "assessment": {
    "summary": "Nuclear weapon use remains highly unlikely...",
    "keyDrivers": [
      {
        "factor": "Military Necessity",
        "direction": "decreases_probability",
        "weight": 0.3,
        "explanation": "Conventional forces achieving objectives..."
      }
    ],
    "uncertainties": [
      "Unpredictable escalation dynamics",
      "Leadership decision-making opacity"
    ],
    "sources": [
      {
        "title": "ISW Assessment - Jan 7, 2025",
        "url": "https://...",
        "relevance": "Primary military analysis",
        "tier": 1
      }
    ]
  },
  "generatedAt": "2025-01-08T12:00:00Z"
}
```

**Errors:**
| Code | Message | Reason |
|------|---------|--------|
| 403 | `Active subscription required` | User does not have Pro subscription |

---

#### `GET /getAssessmentDelta`
*Pro Only*

Get changes in assessment over time.

**Parameters:**
| Name | Type | Required | Description |
|------|------|----------|-------------|
| `marketId` | string | Yes | Market slug or ID |
| `since` | string | No | ISO timestamp (default: 7 days ago) |

**Response:**
```json
{
  "marketId": "will-russia-use-nuclear-weapons",
  "currentProbability": 0.05,
  "history": [
    {
      "timestamp": "2025-01-07T00:00:00Z",
      "probability": 0.04,
      "delta": 1,
      "trigger": "New OSINT signal detected"
    },
    {
      "timestamp": "2025-01-01T00:00:00Z", 
      "probability": 0.03,
      "delta": 0,
      "trigger": "Scheduled reassessment"
    }
  ]
}