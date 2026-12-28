# Shared prediction competition

This schema is the persistence foundation for the KFC North manager prediction leaderboard.

## Apply the database change

For an existing Supabase project, run
`database/migrations/20261228_manager_prediction_competition.sql` in the Supabase SQL Editor **after** the base schema and manager-account-link tables have been created.

For a fresh database, run `database/schema.sql`, which includes the same table, policies, and leaderboard function.

The migration does not modify existing picks or historical ESPN data. It creates:
- `public.manager_prediction_picks`: one pick per manager, season, and ESPN matchup.
- Row-level security that lets an authenticated manager read and submit only picks attached to their commissioner-verified manager identity.
- `public.get_manager_prediction_leaderboard(league_id, season_year, week)`: aggregate results only; individual picks remain private.

## Scoring rules

- A pick is graded only after both matchup scores are available.
- Tied games are excluded from the accuracy denominator.
- Accuracy is correct picks divided by graded picks.
- The RPC supports a specific week or the full season when `week` is null.
- A unique constraint prevents duplicate picks for the same manager and matchup.
- Picks are immutable in this first database release. This prevents result-aware edits; a future deadline-aware edit flow should be added only after ESPN kickoff timestamps are persisted and validated.

## Important activation note

This commit only adds the database layer. It does **not** apply SQL to your Supabase project, and the current browser-local prediction desk remains local until the app's submit/load UI is connected to this table. The next implementation step is to connect signed-in, commissioner-linked managers to this persistence layer and display the aggregate weekly and season leaderboard.
