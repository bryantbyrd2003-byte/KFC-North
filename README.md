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


## Awards and Trophy Case milestone
- Awards API: `/api/leagues/{espnLeagueId}/awards`, which evaluates the 2019–2026 seasons independently and reports coverage.
- Annual awards: League MVP (45% winning percentage, 45% points scored, 10% point differential), Regular Season Champion (winning percentage, then wins, then points scored), Most Points Scored, Biggest Breakout Season (year-over-year winning-percentage improvement for returning managers), Best Regular-Season Record, and League Champion only when ESPN supplies `finalRank = 1`.
- Weekly awards: Team of the Week, Disaster of the Week, Beatdown of the Week, Heartbreaker, and Lucky Duck, calculated from completed ESPN matchup scores.
- Statistical fun awards: Unluckiest Manager (weekly score above the league median versus actual wins), Choke Artist (first-half versus second-half win-rate drop), Giant Killer (wins over the season's top quarter by winning percentage), and Basement Dweller only when ESPN provides final placement for every team.
- Trophy Case: manager profiles are linked by ESPN owner ID and include career awards, championships, aggregate record/scoring, team-name history by season, and season-by-season records.
- Commissioner-selected custom awards can currently be added and removed in the browser. They are stored in that browser's local storage, not shared across devices or league members yet. The SQL schema includes a `league_awards` table for the future authenticated/database-backed version.
- No award is generated for a season with no usable results. Unavailable seasons and unconfirmed champions are left blank rather than inferred.

The build workflow runs `npm install` and `npm run build` on pushes to `main` and `feature/**` branches.


## Hall of Fame constitution

The HOF candidacy score is a 100-point career résumé score, not a probability of election. Career winning percentage (30), championships (20), League MVP awards (15), longevity (10), other major annual awards (10), and verified playoff appearances (15) contribute. Weekly awards contribute zero. Playoff appearances are credited only when ESPN explicitly supplies a playoff seed.

Eligibility requires at least 8 completed seasons, a career win percentage of at least 52.5%, a score of at least 75, and at least one major accomplishment (a championship, League MVP, or three other major annual awards). Eligibility does not guarantee induction; a league vote is required. The first induction cannot occur until after season 10. The Hall remains empty until the league votes in its first class.
