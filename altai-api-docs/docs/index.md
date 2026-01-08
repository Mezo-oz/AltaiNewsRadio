# Altai Intelligence Engine — API Documentation

**Version:** v1  
**Base URL:** `https://us-central1-anrtestmap.cloudfunctions.net`

---

## Overview

The Altai Intelligence Engine API provides programmatic access to geopolitical intelligence forecasts, market assessments, and OSINT-derived analysis. 


## Quick Start

### 1. Get an API Key

```bash
# Requires Firebase Auth token
curl -X POST https://us-central1-anrtestmap.cloudfunctions.net/getNewApiKey \
  -H "Authorization: Bearer FIREBASE_ID_TOKEN" \
  -H "Content-Type: application/json"
```

### 2. List Available Markets

```bash
curl https://us-central1-anrtestmap.cloudfunctions.net/listMarketsForRegion?region=ukraine \
  -H "Authorization: Bearer YOUR_API_KEY"
```

### 3. Get a Market Assessment

```bash
curl https://us-central1-anrtestmap.cloudfunctions.net/getMarketAssessment?marketId=will-russia-use-nuclear-weapons \
  -H "Authorization: Bearer YOUR_API_KEY"