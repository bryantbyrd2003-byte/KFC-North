# KFC North redesign and manager accounts

## Approved product decisions

- Keep the seven-section league navigation: Home, Weekly Huddle, Power Rankings, Teams, Record Book, Draft & Playoffs, Awards.
- Visual direction: modern sports analytics, balanced redesign, retaining red, charcoal, white, and gold.
- Manager registration is open to the public.
- Sign-in uses email and password.
- Public manager profiles are readable without signing in; profile editing requires the owning account.
- Profile sections: identity (picture, username, display name, bio), career statistics, achievements, season/draft history, and head-to-head rivalries.
- New accounts are not automatically league managers. An authorized commissioner links an account to an existing canonical ESPN manager identity.

## Security and data ownership

Authentication and authorization are separate concerns. Supabase Auth identifies the account; `profiles` stores editable public profile fields; `manager_account_links` connects a user to an existing league manager identity. Official league statistics, trophies, awards, draft records, and matchup history remain derived from league data and are not editable by profile owners.

The initial SQL foundation is in `database/schema.sql`. It assumes Supabase PostgreSQL because it references `auth.users` and `auth.uid()`. The manager-link table deliberately does not allow self-claiming: commissioners create, update, or remove links. Before applying this schema to a live database, review the migration in a non-production Supabase project and verify the existing `league_members` commissioner records.

## Visual redesign sequence

1. Establish shared typography, spacing, surfaces, borders, gradients, responsive breakpoints, and accessible focus/hover states.
2. Prototype Home and Weekly Huddle as representative pages.
3. Add manager directory/profile routes and account entry points.
4. Refine the remaining five sections using the same visual system.
5. Complete desktop/mobile, keyboard, data-empty, loading, and error-state QA.

## Account implementation sequence

1. Configure Supabase project URL and publishable/anon key in server/client-safe environment variables; keep service-role keys server-only.
2. Add Supabase SSR/browser clients and email/password sign-up, sign-in, sign-out, and session refresh.
3. Add profile create/edit UI with validation and ownership enforcement.
4. Add commissioner-only manager linking and a review process for new account claims.
5. Build public manager profile pages using canonical manager IDs and existing career/award/history APIs.
6. Add tests for account ownership, unauthorized manager linking, public profile visibility, and statistics integrity.

## Current boundaries

- No production database migration has been applied.
- No Supabase project credentials are present in the repository's `.env.example`.
- No authentication UI or account routes have been connected yet.
- No main-branch merge or Netlify deployment is part of this work.
- Existing ESPN data and historical integrity limitations remain in the pre-release QA report; profile pages must display only verified/imported data and preserve source caveats.
