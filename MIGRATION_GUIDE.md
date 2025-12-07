# TypeScript Migration Guide

## Overview

This guide walks you through migrating from JavaScript to TypeScript for Firebase Functions.

## Directory Structure

```
anrtestproject/
├── firebase.json
├── functions/
│   ├── package.json          # Updated with TS deps
│   ├── tsconfig.json         # TypeScript config
│   ├── src/                   # TypeScript source
│   │   ├── index.ts          # Main entry point
│   │   ├── types/            # Type definitions
│   │   │   └── index.ts      # All interfaces
│   │   ├── utils/            # Shared utilities
│   │   │   └── index.ts      # Utils module
│   │   ├── validation/       # Zod schemas
│   │   │   └── schemas.ts    # Runtime validation
│   │   └── modules/          # Function modules
│   │       ├── health.ts
│   │       ├── ensemble.ts
│   │       ├── assessments.ts
│   │       ├── polymarket.ts
│   │       ├── calibration.ts
│   │       ├── velocity.ts
│   │       ├── alerts.ts
│   │       ├── intel.ts
│   │       ├── telegram.ts
│   │       ├── scrapers.ts
│   │       ├── auth.ts
│   │       └── stripe.ts
│   └── lib/                   # Compiled JS (generated)
└── public/
    └── js/
        ├── api/
        │   └── client.js      # API client
        ├── utils/
        │   └── helpers.js     # Utility functions
        └── components/
            ├── map.js         # Map component
            ├── markets.js     # Markets list
            └── alerts.js      # Alerts panel
```

## Step-by-Step Migration

### Step 1: Backup Everything

```cmd
cd C:\Users\Mezooz\anrtestproject
mkdir backup-before-ts
xcopy functions backup-before-ts\functions\ /E /I
copy firebase.json backup-before-ts\
```

### Step 2: Install TypeScript Dependencies

```cmd
cd functions
npm install --save-dev typescript @types/node @types/express @typescript-eslint/eslint-plugin @typescript-eslint/parser eslint
npm install zod
```

### Step 3: Create Directory Structure

```cmd
mkdir src
mkdir src\types
mkdir src\utils
mkdir src\validation
mkdir src\modules
```

### Step 4: Copy New Files

Copy these files from the migration package:
- `tsconfig.json` → `functions/tsconfig.json`
- `package.json` → `functions/package.json`
- `src/types/index.ts` → `functions/src/types/index.ts`
- `src/utils/index.ts` → `functions/src/utils/index.ts`
- `src/validation/schemas.ts` → `functions/src/validation/schemas.ts`
- `src/modules/health.ts` → `functions/src/modules/health.ts`
- `src/modules/ensemble.ts` → `functions/src/modules/ensemble.ts`
- `src/index.ts` → `functions/src/index.ts`

### Step 5: Install Dependencies

```cmd
cd functions
npm install
```

### Step 6: Build TypeScript

```cmd
npm run build
```

This compiles `src/*.ts` to `lib/*.js`.

### Step 7: Update firebase.json

Add this to your functions config:

```json
{
  "functions": {
    "source": "functions",
    "runtime": "nodejs22",
    "predeploy": ["npm --prefix \"$RESOURCE_DIR\" run build"]
  }
}
```

### Step 8: Deploy

```cmd
firebase deploy --only functions
```

## Migrating Existing JS Modules

### Pattern: Converting a JS Module to TS

**Before (JavaScript):**
```javascript
const { onRequest } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");

exports.myFunction = onRequest(async (req, res) => {
  const data = req.body;
  // No type safety
  await admin.database().ref('test').set(data);
  res.json({ success: true });
});
```

**After (TypeScript):**
```typescript
import { onRequest } from 'firebase-functions/v2/https';
import { getDb, handleCors } from '../utils';

interface MyInput {
  name: string;
  value: number;
}

export const myFunction = onRequest(
  { cors: true },
  async (req, res) => {
    if (handleCors(res, req.method)) return;

    const data = req.body as MyInput;
    
    // Type-safe access
    if (!data.name || typeof data.value !== 'number') {
      res.status(400).json({ error: 'Invalid input' });
      return;
    }

    await getDb().ref('test').set(data);
    res.json({ success: true });
  }
);
```

### Pattern: Using Zod for Runtime Validation

```typescript
import { z } from 'zod';
import { validateInput } from '../validation/schemas';

const MyInputSchema = z.object({
  name: z.string().min(1),
  value: z.number().positive()
});

export const myFunction = onRequest(async (req, res) => {
  const validation = validateInput(MyInputSchema, req.body);
  
  if (!validation.success) {
    res.status(400).json({ errors: validation.errors });
    return;
  }

  const data = validation.data; // Fully typed!
  // ...
});
```

## Benefits After Migration

1. **Compile-time errors** - Catch bugs before deployment
2. **IntelliSense** - Full autocomplete in VS Code
3. **Refactoring safety** - Rename symbols project-wide
4. **Self-documenting** - Types serve as documentation
5. **Consistent data shapes** - No more "undefined" errors
6. **Runtime validation** - Zod catches malformed API inputs

## Incremental Migration Strategy

You don't have to migrate everything at once:

1. **Phase 1** (Do Now):
   - Set up TypeScript tooling
   - Migrate `ensemble.ts` and `health.ts`
   - Deploy and verify

2. **Phase 2** (Next Week):
   - Migrate `assessments.ts`, `polymarket.ts`
   - Add Zod validation to all API endpoints

3. **Phase 3** (Following Week):
   - Migrate remaining modules
   - Remove old JS files

4. **Phase 4** (Ongoing):
   - Add unit tests
   - Improve type coverage

## Common Issues

### "Cannot find module './types'"
Make sure you ran `npm run build` and `lib/` directory exists.

### "Property 'xyz' does not exist"
Add the property to the interface in `src/types/index.ts`.

### "Type 'unknown' is not assignable"
Use type guards or explicit casts:
```typescript
const data = req.body as MyType;
// or
if (isMyType(data)) { ... }
```

### Secrets not working
Make sure to define secrets:
```typescript
import { defineSecret } from 'firebase-functions/params';
const MY_SECRET = defineSecret('MY_SECRET');

export const myFn = onRequest(
  { secrets: [MY_SECRET] },
  async (req, res) => {
    const value = MY_SECRET.value();
  }
);
```

## VS Code Setup

Add to `.vscode/settings.json`:

```json
{
  "typescript.tsdk": "node_modules/typescript/lib",
  "editor.formatOnSave": true,
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": true
  }
}
```

## Testing Locally

```cmd
cd functions
npm run build
firebase emulators:start --only functions
```

## Questions?

The key files to understand:
- `src/types/index.ts` - All your data structures
- `src/utils/index.ts` - Shared helper functions
- `src/validation/schemas.ts` - Zod runtime validation
- `src/modules/*.ts` - Individual function modules
