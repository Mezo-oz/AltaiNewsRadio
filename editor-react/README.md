# Altai Map Editor (React)

Local-only React modularization of the map editor.

## Quick Start

```bash
cd editor
npm install
npm run dev
```

Open http://localhost:8080

## Structure

```
editor/
├── index.html              # Shell with mount point
├── vite.config.ts          # Dev server config (local only)
├── package.json
├── tsconfig.json
└── src/
    ├── main.tsx            # Entry point with local guard
    ├── EditorApp.tsx       # Root component
    ├── lib/
    │   ├── firebase.ts     # Firebase initialization
    │   ├── config.ts       # Constants (categories, icons)
    │   └── utils.ts        # Helper functions
    ├── hooks/
    │   ├── useAuth.ts      # Auth state management
    │   └── useMarkers.ts   # Marker CRUD & filtering
    ├── components/
    │   ├── AuthGate.tsx    # Auth wrapper (fail closed)
    │   ├── LoginForm.tsx   # Login UI
    │   ├── MapView.tsx     # MapLibre + clustering
    │   ├── MarkerEditor.tsx # Create/edit panel
    │   ├── FilterPanel.tsx  # Filter controls
    │   └── Toast.tsx        # Notifications
    └── styles/
        └── editor.css      # All styles
```

## Security

### Local-Only Guard
```typescript
// src/main.tsx
if (location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
  throw new Error('Editor is local-only');
}
```

### Auth (Fail Closed)
- UID allowlist check
- Admin claim verification
- No redirects - throws on unauthorized

## Component Breakdown

| Component | Responsibility |
|-----------|---------------|
| `EditorApp` | Root, composes all components |
| `AuthGate` | Auth state, shows login or children |
| `LoginForm` | Email/password form |
| `MapView` | MapLibre map, marker rendering, clustering |
| `MarkerEditor` | Side panel for create/edit |
| `FilterPanel` | Time, category, severity filters |
| `Toast` | Notification system |

## Hooks

| Hook | Purpose |
|------|---------|
| `useAuth` | Firebase auth state, sign in/out |
| `useMarkers` | Real-time markers, filtering, CRUD |
| `useToast` | Show/hide notifications |

## Data Flow

```
Firebase RTDB
     │
     ▼
useMarkers() ──► features[] ──► MapView
     │                              │
     ▼                              ▼
setFilters() ◄── FilterPanel    MarkerEditor
     │                              │
     ▼                              ▼
filteredFeatures[] ◄────────── saveMarker()
```

## No Routing

This is intentionally **not** an SPA:
- No React Router
- No multiple pages
- No navigation state
- Single component tree

## No Build Output

- Vite dev server only
- No `dist/` folder committed
- No hosting config
- Run locally, always

## Fallback

If React doesn't work out, you can always fall back to the original static `index.html`. This is a refactor for maintainability, not a rewrite.

## Commands

```bash
npm run dev        # Start dev server on :8080
npm run typecheck  # Type check without emit
```

## Map Editor — Docker Usage

### Development (hot reload)
```bash
docker compose up --build
```

Visit: http://localhost:8080

**Restart container to test TTL behavior:**
```bash
docker restart altai-map-editor
```

**Full clean restart (clears all state):**
```bash
docker compose down && docker compose up --build
```

### Production verification
```bash
docker build -f Dockerfile.prod -t altai-editor-prod .
docker run -p 8080:80 altai-editor-prod
```

Visit: http://localhost:8080

### TTL Debug Notes

- Container restarts do NOT preserve memory state
- Each restart re-evaluates all TTL logic from scratch
- No local caching hides marker expiration
- Use `docker restart altai-map-editor` to simulate fresh load
