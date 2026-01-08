### API Key Management

#### `POST /getNewApiKey`
*Requires Firebase Auth*

Generate a new API key for authenticated user.

**Headers:**
```
Authorization: Bearer FIREBASE_ID_TOKEN
```

**Response:**
```json
{
  "apiKey": "ak_live_xxxxxxxxxxxxxxxxxxxx",
  "createdAt": "2025-01-08T12:00:00Z",
  "tier": "free"
}
```

---

#### `POST /rotateApiKey`
*Requires Firebase Auth*

Rotate (regenerate) API key.

**Headers:**
```
Authorization: Bearer FIREBASE_ID_TOKEN
```

**Response:**
```json
{
  "apiKey": "ak_live_yyyyyyyyyyyyyyyyyyyy",
  "rotatedAt": "2025-01-08T12:00:00Z",
  "previousKeyRevoked": true
}