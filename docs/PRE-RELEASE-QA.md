# KFC North pre-release QA report

QA date: 2026-12-16

## Scope and environment

- Reviewed the current Awards / Hall of Fame / Trophy Case / Champions Corner implementation and the shared ESPN season importer.
- Reviewed the career-history endpoint and current navigation/page implementation.
- The expansion branch now includes first-pass Draft History and Playoff History screens plus an ESPN draft/playoff importer. This is not a completed or release-verified archive.
- Repository clone/build could not be run in this environment because outbound access to github.com is unavailable.
- GitHub Actions build workflow run 21 completed successfully on the expansion branch's milestone-spec commit (Node 22, npm install, next build).
- Netlify reported a successful deploy-preview status for PR #1 at commit 7515ea31a880d4e820a478b085357de902577815. This is a preview status, not a production deployment. Browser-based visual and click-through testing could not be completed from this environment.
- Subsequent code-fix commits in this branch did not produce a GitHub Actions run in the available workflow results, so those exact changes remain build-unverified.

## Fixes made during QA

1. **Hall of Fame title double-counting:** League Champion is excluded from the other major annual awards count, preventing a title from scoring twice.
2. **ESPN error classification:** non-JSON and structurally unexpected responses return invalid_response; actual 401/403 responses remain auth_required.
3. **Canonical manager identity:** the importer now orders ESPN primaryOwner first. Career history and rivalry calculations use that primary owner only, matching Awards/Trophy Case identity and preventing co-manager duplication. Secondary co-managers are not separately credited.
4. **Provisional annual awards:** annual awards are withheld until a season is final. A season is final when historical, or when every team has a finalRank and no imported matchup is pending. Coverage reports annualAwardsStatus as final, provisional, or unavailable. Weekly awards remain available during an active season.
5. **Hall of Fame longevity:** only completed seasons count toward the eight-season eligibility threshold and longevity points.
6. **Unverified playoff appearances:** a non-null playoffSeed no longer grants Hall of Fame points. A first-pass importer now reads ESPN postseason matchup tiers; playoff participation and advancement still require season-by-season verification before HOF credit is enabled.

## Findings still requiring attention before release

1. **Playoff data verification remains incomplete:** the importer does not yet identify postseason bracket participation. HOF playoff credit is withheld until a verified bracket/playoff data source is implemented.
2. **Unluckiest Manager calculation:** the current expectedWins metric counts scores above the weekly league median. That is a median benchmark, not probabilistic expected wins. Rename the metric or implement and document a genuine expected-wins model.
3. **Custom award persistence:** commissioner awards are stored in browser localStorage. They are not shared across devices or league members and are not protected by commissioner authorization.
4. **Draft and playoff data:** first-pass ESPN draft-pick and postseason-matchup ingestion is implemented on the expansion branch. Each season still needs pick-count, round-order, player-name, team-to-manager, playoff-tier, bye, and result verification. Draft player names can fall back to ESPN player IDs. Full bracket advancement is not reconstructed. The league confirmed its own 2024 records were not saved; any ESPN data for that season must be labeled as an uncorroborated ESPN-only reconstruction. The 2026 in-person draft awaits an original photo or board record.
5. **Test coverage:** CI currently runs a production build but has no automated unit/integration tests for award formulas, HOF scoring, manager identity, matchup classification, draft-pick integrity, or archive coverage. Confirmed KFC North manager aliases have been added to the draft importer, but each season's team ownership still needs comparison against the league's historical records.

## Draft player-name resolution follow-up (2026-12-16)

- Draft order and pick sequence are preserved from ESPN `mDraftDetail`; no pick order or manager assignment was rewritten.
- Player lookup now queries the ESPN season player-list endpoint by the exact set of drafted ESPN player IDs in batches of 100. This avoids relying on the endpoint's default 50-player response and handles players who are no longer active.
- Each pick now carries a `playerResolved` flag. The API reports resolved and unresolved player-name counts; the Draft History table keeps unresolved ESPN IDs visible for manual follow-up.
- External ESPN API documentation confirms that `players_wl` defaults to a limited player list and supports ID filtering through `X-Fantasy-Filter`. The player-list endpoint uses a root-level `filterIds` object (not the league-view `players.filterIds` nesting).
- **Not yet verified against live KFC North responses:** this environment cannot call the ESPN API directly or run the site's server with its ESPN credentials. The code changes are committed to the feature branch, but the actual 2019–2025 resolved-name totals and any remaining unresolved IDs still need to be checked in the branch preview/runtime.
- Latest change is on `feature/kfc-north-expansion`; no production deploy or merge was made. The latest commit has no associated GitHub Actions push run, so build status remains unverified.

## 2026 in-person draft board received (2026-12-16)

- League supplied three photographs of the in-person draft board dated 2026-08-29.
- Transcribed all 10 manager columns and 15 rounds (150 selections) into `src/lib/manualDraft2026.ts`.
- For the 2026 KFC North archive, the API overlays the photographed player selections by manager/round while retaining ESPN's existing pick sequence and team IDs. The round-one ESPN pick order anchors the board's manager columns to ESPN team IDs.
- The API identifies the 2026 player source as `in_person_draft_board_photo`; 2026 is no longer dependent on ESPN player-name lookup.
- Visual transcription still deserves a final league review, especially spellings and any glare-obscured tiles. The source board is the authority; ambiguous names must be corrected against the original photo/league confirmation rather than inferred.
- 2019–2025 ESPN player-name resolution remains a separate verification task. 2024 remains an ESPN-only reconstruction because league-owned records were not retained.

## Draft completeness audit added (2026-12-16)

- The Draft History API now calculates expected picks from team count × highest observed round and checks every round from round 1 through that highest round, including entirely missing rounds.
- It reports missing and duplicate overall pick numbers, incomplete rounds, unresolved manager assignments, unresolved player names, and (for 2026) how many of the 150 photographed selections were mapped to ESPN pick slots.
- The Draft History screen displays these audit results and per-round pick counts for the selected season.
- These are structural checks against the imported data, not proof that every historical player name or manager assignment matches an original league record. The ESPN endpoint must still run successfully for each season before season-specific counts can be reported.
- The 2026 board transcription contains 10 manager columns × 15 rounds = 150 selections. Its overlay still relies on ESPN's round-one team sequence to map the board columns to team IDs; the integrity panel will expose if fewer than 150 slots were mapped.
- Latest code changes are committed to the feature branch. Build status for the latest commit must be checked independently; earlier successful builds do not certify later commits.

## Weekly Huddle / matchup projections (2026-12-16)

- Added a Weekly Huddle navigation section with week selection, matchup cards, live/final scores, ESPN team projected totals when returned, highest projected player per side when player-level weekly projection data is available, weekly top scorer, closest completed matchup, and a short recap summary.
- Added ESPN `mScoreboard` and `mLiveScoring` views to the league request and passes the selected week as `scoringPeriodId`.
- Prediction model v1 is a transparent heuristic: 60% ESPN projected-score differential, 20% last-three-week scoring form, 15% season points-per-game, 5% head-to-head record. The model withholds a pick if either side lacks a usable ESPN projection. Win probability is explicitly labeled a heuristic, not a calibrated probability.
- ESPN projections may be unavailable for future weeks or outside active scoring windows. The UI must show “Projection unavailable” and withhold predictions rather than substitute invented numbers.
- **Verification outstanding:** live ESPN payload shape, projection availability, and top-player resolution must be confirmed in Netlify runtime; run a build on the latest commit. Historical scoring periods may not expose roster projections.
- This is a first implementation. It does not yet include editorially rich upset narratives, weekly player performance breakdowns, or historical prediction accuracy tracking.

## Release gate

Do not merge or publish the expansion until automated tests are added for calculations and identity, the exact final commit passes the production build, playoff data semantics are verified, and the latest Netlify preview is manually checked on desktop and mobile. The latest code-fix commits have not yet produced a CI status run; the prior successful build was on an earlier commit and does not verify these changes. Keep the existing production branch unchanged until the preview is approved.
