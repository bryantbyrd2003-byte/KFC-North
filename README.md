# Fantasy League Platform — KFC North pilot

A multi-league-ready Next.js starter. KFC North (ESPN league ID `91558362`) is the initial pilot tenant.

## Current foundation
- Responsive dark sports-broadcast interface.
- League ID is now a request parameter rather than a constant in the ESPN client.
- API route: `/api/leagues/{espnLeagueId}/{season}`.
- Season selector and editable ESPN league ID in the pilot interface.
- Server-side ESPN requests and explicit authentication/error states.
- Explainable first-pass power rankings.
- Multi-tenant PostgreSQL schema: leagues, league memberships, seasons, managers, teams, matchups.
- Health endpoint: `/api/health`.

## Run locally
Requires Node.js 20.9+.
```bash
npm install
cp .env.example .env.local
npm run dev
```
Open http://localhost:3000.

## ESPN credentials
Public endpoints are attempted first. If ESPN requires authentication, set `ESPN_SWID` and `ESPN_S2` in the server-only `.env.local`. Never commit real credentials or expose them to browser code. Historical access can differ by league and season.

## Multi-tenant security still to implement
The schema establishes league-scoped primary and foreign keys. Before public multi-user launch, add authentication, authorization checks for every league route, database row-level security policies, a verified league-claim/commissioner flow, rate limits, and a secure connection flow for ESPN credentials. The current public API accepts a numeric league ID and is a development/pilot endpoint, not a production authorization boundary.

## Remaining engineering milestones
1. Validate live ESPN access for KFC North and correct any API-shape differences.
2. Persist imported season snapshots and build idempotent historical imports.
3. Add full records, head-to-head, weekly results, drafts and player-level stats where ESPN provides them.
4. Add scheduled sync and audit logs.
5. Add accounts, league claiming, memberships and public/private visibility.
6. Deploy and test end-to-end.

The power-ranking formula is provisional and needs calibration against actual league history.
