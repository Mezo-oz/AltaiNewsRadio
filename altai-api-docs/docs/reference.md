### Reference Data

#### `GET /listRegions`
*Public*

List all supported regions.

**Response:**
```json
{
  "regions": [
    { "id": "ukraine", "name": "Ukraine/Russia", "marketCount": 42 },
    { "id": "taiwan", "name": "Taiwan Strait", "marketCount": 18 },
    { "id": "iran", "name": "Iran/Middle East", "marketCount": 24 },
    { "id": "global", "name": "Global", "marketCount": 36 }
  ]
}
```

---

#### `GET /listIndicators`
*Public*

List tracked indicators used in assessments.

**Response:**
```json
{
  "indicators": [
    {
      "id": "ru_nuclear_rhetoric",
      "name": "Russian Nuclear Rhetoric",
      "category": "signaling",
      "currentValue": "baseline",
      "lastUpdated": "2025-01-08T00:00:00Z"
    }
  ]
}
```

---

#### `GET /listSources`
*Public*

List OSINT sources used by the system.

**Response:**
```json
{
  "sources": [
    {
      "id": "isw",
      "name": "Institute for the Study of War",
      "tier": 1,
      "bias": "independent",
      "type": "analysis"
    },
    {
      "id": "rybar",
      "name": "Rybar",
      "tier": 2,
      "bias": "russian_milblog",
      "type": "osint"
    }
  ]
}
```

---

#### `GET /listTopics`
*Public*

List topic categories.

**Response:**
```json
{
  "topics": [
    { "id": "nuclear", "name": "Nuclear" },
    { "id": "territorial", "name": "Territorial Control" },
    { "id": "diplomatic", "name": "Diplomatic" },
    { "id": "military", "name": "Military Operations" }
  ]
}