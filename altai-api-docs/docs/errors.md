## Error Handling

All errors return JSON with consistent structure:

```json
{
  "error": "Error Type",
  "message": "Human-readable description",
  "code": "ERROR_CODE"
}
```

### Error Codes

| HTTP | Code | Description |
|------|------|-------------|
| 400 | `INVALID_REQUEST` | Missing or invalid parameters |
| 401 | `UNAUTHORIZED` | Missing or invalid API key/token |
| 403 | `FORBIDDEN` | Valid auth but insufficient permissions |
| 403 | `SUBSCRIPTION_REQUIRED` | Pro endpoint without active subscription |
| 404 | `NOT_FOUND` | Resource does not exist |
| 429 | `RATE_LIMITED` | Too many requests |
| 500 | `INTERNAL_ERROR` | Server error |