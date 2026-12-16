# KFC North platform

A Next.js starter for the KFC North fantasy football league (ESPN league ID `91558362`).

## What is implemented
- Dark red/black responsive KFC North interface.
- Server-side ESPN request route: `/api/league/2026`.
- Season selector for 2019–2026.
- ESPN response validation and explicit auth/error states (does not fabricate records).
- First-pass explainable power-ranking calculation.
- PostgreSQL/Supabase schema for seasons, managers, teams and matchups.
- Health endpoint: `/api/health`.

## Run locally
Requires Node.js 20.9+.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## ESPN access and security
The app first tries the public ESPN read endpoint. If ESPN requires authentication, set `ESPN_SWID` and `ESPN_S2` in the server-only `.env.local` file. Do not commit credentials, expose them to browser code, or send them in chat. Use a deployment secret manager for production.

The API is undocumented and can change. The app reports `auth_required`, `not_found`, or `upstream_error` rather than inventing league results. Historical access may be restricted even when the live league page is public. Validate each season independently.

## Current limitation
The app currently fetches and displays the ESPN team and matchup payload but does not persist imports to the database yet. Player-level box scores, draft picks, weekly recaps, head-to-head career aggregates, and automated scheduled refresh are subsequent milestones. The initial power-ranking formula is provisional and must be calibrated against actual KFC North history.

## Deploy
Deploy as a Node.js Next.js app (for example, Vercel). Add server-side environment variables only if ESPN authentication is required. Apply `database/schema.sql` to a PostgreSQL/Supabase project before enabling persistence.
