# KFC North Expansion Milestone

Target: build the nine approved league features as one coordinated release on top of the Awards / Hall of Fame / Champions Corner work.

## Approved features and acceptance criteria

1. **Weekly Matchup Center**
   - Select a season and week; show every verified matchup, score, result, winning margin, and matchup leaders.
   - Distinguish completed, in-progress, and pending matchups. Do not label projections as actual scores.
   - Link each matchup to both manager/team profiles.

2. **Power Rankings History**
   - Recalculate the documented power index after each completed week using only scores available through that week.
   - Show rank movement, weeks at No. 1, average rank, and season-by-season history.
   - Keep the formula visible and versioned; do not imply historical official rankings existed if they are reconstructed.

3. **Championship Ring Collection**
   - Create one ring entry per verified League Champion award.
   - Show season, manager, team name, and championship source.
   - No ring for a season without explicit ESPN champion evidence.

5. **Draft History & Draft Grades**
   - Import draft picks from ESPN draft detail where the API returns them.
   - Show round, overall pick, manager/team, player, and pick context.
   - Draft grades must be labeled as retrospective analytics with a published formula; omit unavailable player/pick data rather than fabricate it.

6. **Rivalry Tracker**
   - Calculate manager head-to-head W-L-T, games played, points for/against, streaks, and season splits from completed matchups.
   - Link managers by ESPN owner/member identity, not changing team names.
   - Handle co-managed teams without double-counting or silently assigning results to the wrong manager.

7. **Weekly League Recap**
   - Produce a data-grounded recap for each completed week: top score, low score, closest game, largest margin, upset (only with a stated definition), and power-rank movement.
   - Use neutral factual copy; avoid invented narrative or claims unsupported by scores.

8. **Manager Profile Cards**
   - Build reusable manager profiles from stable ESPN owner identity.
   - Include verified career record, win rate, points, titles, awards, playoff appearances, team-name history, and selected season highlights.
   - Clearly show incomplete archive coverage.

9. **Playoff History**
   - Display season brackets and results only when ESPN supplies sufficient playoff matchup/seed data.
   - Show appearances, advancement, finals, and titles only when the source supports each claim.
   - Clearly distinguish regular-season standings from playoff results.

10. **KFC North Awards Ceremony**
    - Create an end-of-season presentation view using the existing annual, weekly, fun, and commissioner-selected award archive.
    - Group awards into a ceremony sequence with winners, team names, season, and supporting detail.
    - Preserve Hall of Fame rules and do not count weekly awards toward HOF eligibility.

## Shared implementation requirements

- Keep the existing League Home, Power Rankings, Teams, League History, Record Book, Champions Corner, Awards / Hall of Fame, and Statistics experiences working.
- Reuse shared manager identity and season/matchup import logic; avoid duplicate ESPN requests where practical.
- Add loading, empty, partial-coverage, and upstream-error states to every new archive view.
- Mobile-first layouts consistent with the current charcoal / red sports-broadcast theme and gold championship treatment.
- No hardcoded historical results, draft picks, playoff brackets, or manager aliases beyond user-confirmed mappings.
- Add tests for calculations and run the production build before asking for approval to merge.
- Batch commits and validate one preview for the complete milestone; do not merge or trigger a production release without user review.

## Data dependency notes

The current normalized season endpoint exposes teams and regular-season matchup scores. The current archive endpoint derives manager career and head-to-head totals. Draft picks and playoff brackets are not yet part of the normalized response; those require a separate verified ESPN import path before those views can be populated. A season's final team rank or playoff seed alone is not enough to reconstruct a complete bracket.
