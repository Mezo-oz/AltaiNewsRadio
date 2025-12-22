# Telegram Post Parser

Cloud Run service that parses Telegram posts and extracts media metadata.

## Key Features

- ✅ **Media proxy**: Small videos (≤20MB) served via same-origin proxy
- ✅ **Video handling fixed**: Large videos (>20MB) return `videoExternal: true`
- ✅ **Never drops video**: Always returns `videoUrl` when video exists
- ✅ **Dual strategy**: Bot API first, HTML scraping fallback
- ✅ **Thumbnail extraction**: Works for both photos and videos

## Video Handling Logic

```
IF message has video/animation/document(video):
  IF file_size ≤ 20MB AND Bot API accessible:
    videoUrl = PROXY URL (/media/:fileId)  ← NEW!
    videoExternal = false  → plays inline, no CSP issues
  ELSE:
    videoUrl = original Telegram post URL
    videoExternal = true   → opens Telegram when clicked
```

**CRITICAL**: Video is NEVER dropped just because it's too large.

## API

### POST /

Parse a Telegram post.

**Request:**
```json
{
  "url": "https://t.me/channel/12345"
}
```

**Response:**
```json
{
  "ok": true,
  "post": {
    "channel": "war_noir",
    "messageId": 22506,
    "title": "Breaking: Strike reported...",
    "text": "Full post text...",
    "url": "https://t.me/war_noir/22506",
    "thumbnailUrl": "https://...",
    "videoUrl": "https://parsepost-xxx.run.app/media/BAACAgIAAxk...",
    "videoExternal": false,
    "location": null
  }
}
```

### GET /media/:fileId

Proxy endpoint for video files ≤20MB.

**Response:**
- `Content-Type: video/mp4`
- `Accept-Ranges: bytes` (supports seeking)
- `Cache-Control: public, max-age=86400`

**Error responses:**
- `404` - File not found or exceeds size limit
- `413` - File exceeds 20MB limit
- `502` - Failed to fetch from Telegram

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | Yes | Bot API token for media access |
| `SERVICE_BASE_URL` | Yes | Full URL of this service (for proxy URLs) |
| `PORT` | No | Server port (default: 8080) |

## Local Development

```bash
# Install dependencies
npm install

# Set environment
export TELEGRAM_BOT_TOKEN=123456:ABC-xxx
export SERVICE_BASE_URL=http://localhost:8080

# Run in development
npm run dev

# Build for production
npm run build
npm start
```

## Deployment

### 1. Build and Deploy to Cloud Run

```bash
# Set your project
export PROJECT_ID=your-project-id
export REGION=us-central1
export SERVICE_NAME=parsepost
export BOT_TOKEN=your-bot-token-here

# Deploy with gcloud (builds in Cloud Build)
gcloud run deploy $SERVICE_NAME \
  --source . \
  --project $PROJECT_ID \
  --region $REGION \
  --platform managed \
  --allow-unauthenticated \
  --memory 512Mi \
  --timeout 60s \
  --set-env-vars "TELEGRAM_BOT_TOKEN=$BOT_TOKEN"

# Get the service URL
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME \
  --project $PROJECT_ID \
  --region $REGION \
  --format 'value(status.url)')

# Update with SERVICE_BASE_URL
gcloud run services update $SERVICE_NAME \
  --project $PROJECT_ID \
  --region $REGION \
  --set-env-vars "TELEGRAM_BOT_TOKEN=$BOT_TOKEN,SERVICE_BASE_URL=$SERVICE_URL"

echo "Service deployed at: $SERVICE_URL"
```

### 2. One-liner Deploy (if you know the URL)

```bash
gcloud run deploy parsepost \
  --source . \
  --project YOUR_PROJECT \
  --region us-central1 \
  --platform managed \
  --allow-unauthenticated \
  --memory 512Mi \
  --timeout 60s \
  --set-env-vars "TELEGRAM_BOT_TOKEN=xxx,SERVICE_BASE_URL=https://parsepost-xxx-uc.a.run.app"
```

### 3. Update Firebase Proxy

After deployment, update your Firebase function to point to the new URL:

```typescript
// functions/src/modules/parse-telegram-proxy.ts
const CLOUD_RUN_PARSER_URL = 'https://parsepost-xxxxx-uc.a.run.app';
```

## Frontend Integration

The frontend should handle `videoExternal` like this:

```javascript
if (post.videoUrl && post.videoExternal) {
  // Large video - show thumbnail with "View in Telegram" overlay
  // Clicking opens post.videoUrl in new tab
} else if (post.videoUrl && !post.videoExternal) {
  // Small video - play inline with <video> tag
  // src = post.videoUrl (now points to /media/:fileId proxy)
} else if (post.thumbnailUrl) {
  // Photo only - show as image
}
```

**No frontend changes required!** The proxy URL works identically to a direct MP4 URL.

## Troubleshooting

### Videos show as thumbnails only

1. Check Cloud Run logs for video detection:
   ```
   [parsePost] Video media found: { type: 'video', file_size: 5242880 }
   [parsePost] Using PROXY for video (5120KB)
   ```

2. Verify response includes proxy URL:
   ```json
   {
     "videoUrl": "https://parsepost-xxx.run.app/media/BAACAgIAAxk...",
     "videoExternal": false
   }
   ```

### Media proxy 404

- Check `TELEGRAM_BOT_TOKEN` is set
- Verify bot has access to the channel
- File may have expired (Telegram file_ids are temporary)

### Media proxy 413

- File exceeds 20MB limit
- Should not happen (parse logic should set videoExternal=true)

### CSP errors

- Ensure `SERVICE_BASE_URL` is correctly set
- Proxy URL should be same-origin or CORS-enabled

## License

Internal use only.
