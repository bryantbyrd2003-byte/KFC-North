# KFC North pre-release QA report

QA date: 2026-12-16

## Scope and environment

- Reviewed the current Awards / Hall of Fame / Trophy Case / Champions Corner implementation and the shared ESPN season importer.
- Reviewed the career-history endpoint and current navigation/page implementation.
- The expansion branch is a planning branch at this point; the nine newly approved feature pages are not implemented yet.
- Repository clone/build could not be run in this environment because outbound access to github.com is unavailable.
- GitHub Actions build workflow run 21 completed successfully on the expansion branch's milestone-spec commit (Node 22, npm install, next build).
- Netlify reported a successful deploy-preview status for PR #1 at commit 7515ea31a880d4e820a478b085357de902577815. This is a preview status, not a production deployment. Browser-based visual and click-through testing could not be completed from this environment.
- Subsequent code-fix commits in this branch did not produce a GitHub Actions run in the available workflow results, so those exact changes remain build-unverified.

## Fixes made during QA

1. **Hall of Fame title double-counting:** the League Champion award was included in both the championship points and the other major annual awards count. It is now excluded from the latter, preventing a title from being scored twice.
2. **ESPN error classification:** non-JSON and structurally unexpected ESPN responses were previously reported as auth_required. They now return invalid_response; actual 401/403 responses remain auth_required.

## Findings still requiring attention before release

1. **Co-manager identity consistency:** the awards/Trophy Case code identifies a team by its first ESPN owner ID, while the career-history endpoint iterates all owner IDs and creates manager records for each. This can produce inconsistent attribution and duplicated manager-vs-manager rivalry results if any team has multiple owners. Define and test a single co-manager policy across both endpoints.
2. **Historical completeness / current-season awards:** the archive currently computes annual awards from any season response with standings data. If the current season is still in progress, MVP, regular-season champion, points leader, and related annual awards may be presented as final too early. Add explicit season-completion/provisional status.
3. **Playoff appearance semantics:** HOF points currently count a non-null playoffSeed as a playoff appearance. Confirm ESPN's field semantics for KFC North before treating every non-null seed as proof of actual playoff qualification.
4. **Weekly expected-wins label:** Unluckiest Manager currently counts a team as an expected win when its score is above the weekly league median. That is a median benchmark, not a probabilistic expected-wins calculation. Rename the metric or implement a genuine expected-wins model and publish its method.
5. **Custom award persistence:** commissioner awards are stored in browser localStorage. They are not shared across devices or league members and are not protected by commissioner authorization. Keep clearly labeled as local-only until authenticated database persistence exists.
6. **Draft and playoff data:** the normalized ESPN importer currently returns teams and matchup scores only. It does not import draft picks or a playoff bracket. The approved Draft History and Playoff History features need separate data ingestion and verification.
7. **Test coverage:** the repository's CI currently runs a production build but has no automated unit/integration tests for award formulas, HOF scoring, owner identity, matchup classification, or archive coverage.

## Release gate

Do not merge or publish the expansion until the unresolved data semantics are settled, automated tests are added for calculations and identity, the exact final commit passes the production build, and the latest Netlify preview is manually checked on desktop and mobile. Keep the existing production branch unchanged until the preview is approved.
