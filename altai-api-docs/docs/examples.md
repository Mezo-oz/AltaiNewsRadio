## Code Examples

### JavaScript/Node.js

```javascript
const ALTAI_API_KEY = 'ak_live_xxxxx';
const BASE_URL = 'https://us-central1-anrtestmap.cloudfunctions.net';

async function getMarkets(region) {
  const response = await fetch(
    `${BASE_URL}/listMarketsForRegion?region=${region}`,
    {
      headers: {
        'Authorization': `Bearer ${ALTAI_API_KEY}`
      }
    }
  );
  return response.json();
}

async function getDeepAssessment(marketId) {
  const response = await fetch(
    `${BASE_URL}/getDeepAssessment?marketId=${marketId}`,
    {
      headers: {
        'Authorization': `Bearer ${ALTAI_API_KEY}`
      }
    }
  );
  
  if (response.status === 403) {
    throw new Error('Pro subscription required');
  }
  
  return response.json();
}
```

### Python

```python
import requests

ALTAI_API_KEY = 'ak_live_xxxxx'
BASE_URL = 'https://us-central1-anrtestmap.cloudfunctions.net'

def get_markets(region: str) -> dict:
    response = requests.get(
        f'{BASE_URL}/listMarketsForRegion',
        params={'region': region},
        headers={'Authorization': f'Bearer {ALTAI_API_KEY}'}
    )
    response.raise_for_status()
    return response.json()

def get_assessment(market_id: str) -> dict:
    response = requests.get(
        f'{BASE_URL}/getMarketAssessment',
        params={'marketId': market_id},
        headers={'Authorization': f'Bearer {ALTAI_API_KEY}'}
    )
    response.raise_for_status()
    return response.json()
```

### cURL

```bash
# List markets
curl "https://us-central1-anrtestmap.cloudfunctions.net/listMarketsForRegion?region=ukraine" \
  -H "Authorization: Bearer ak_live_xxxxx"

# Get assessment
curl "https://us-central1-anrtestmap.cloudfunctions.net/getMarketAssessment?marketId=will-russia-use-nuclear-weapons" \
  -H "Authorization: Bearer ak_live_xxxxx"

# Deep assessment (Pro only)
curl "https://us-central1-anrtestmap.cloudfunctions.net/getDeepAssessment?marketId=will-russia-use-nuclear-weapons" \
  -H "Authorization: Bearer ak_live_xxxxx"