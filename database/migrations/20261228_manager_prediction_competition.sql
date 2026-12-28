-- Shared KFC North prediction competition.
-- Apply after database/schema.sql has created leagues, managers, teams,
-- matchups, and manager_account_links. Picks are private to their owner;
-- only aggregate results are exposed through the leaderboard RPC.

create table if not exists public.manager_prediction_picks (
  id bigint generated always as identity primary key,
  league_id bigint not null,
  season_year integer not null check (season_year between 2019 and 2035),
  manager_id text not null,
  matchup_id text not null,
  matchup_week integer not null check (matchup_week > 0),
  selected_team_id integer not null,
  submitted_at timestamptz not null default now(),
  unique (league_id, season_year, manager_id, matchup_id),
  foreign key (league_id, manager_id)
    references public.manager_account_links(league_id, manager_id)
    on delete cascade,
  foreign key (league_id, season_year, matchup_id)
    references public.matchups(league_id, season_year, espn_matchup_id)
    on delete cascade,
  foreign key (league_id, season_year, selected_team_id)
    references public.teams(league_id, season_year, espn_team_id)
    on delete cascade
);

create index if not exists manager_prediction_picks_week_idx
  on public.manager_prediction_picks(league_id, season_year, matchup_week);

create index if not exists manager_prediction_picks_manager_idx
  on public.manager_prediction_picks(league_id, manager_id, season_year);

alter table public.manager_prediction_picks enable row level security;

-- A manager can read only their own submitted picks.
drop policy if exists "Managers read their own prediction picks"
  on public.manager_prediction_picks;
create policy "Managers read their own prediction picks"
  on public.manager_prediction_picks
  for select to authenticated
  using (
    exists (
      select 1
      from public.manager_account_links link
      where link.league_id = manager_prediction_picks.league_id
        and link.manager_id = manager_prediction_picks.manager_id
        and link.user_id = auth.uid()
    )
  );

-- A signed-in account can submit picks only for the official manager identity
-- that a commissioner has linked to that account.
drop policy if exists "Managers submit their own prediction picks"
  on public.manager_prediction_picks;
create policy "Managers submit their own prediction picks"
  on public.manager_prediction_picks
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.manager_account_links link
      where link.league_id = manager_prediction_picks.league_id
        and link.manager_id = manager_prediction_picks.manager_id
        and link.user_id = auth.uid()
    )
    and exists (
      select 1
      from public.matchups game
      where game.league_id = manager_prediction_picks.league_id
        and game.season_year = manager_prediction_picks.season_year
        and game.espn_matchup_id = manager_prediction_picks.matchup_id
        and game.matchup_week = manager_prediction_picks.matchup_week
        and manager_prediction_picks.selected_team_id in
          (game.home_team_id, game.away_team_id)
    )
  );

-- No update or delete policy is intentionally provided. Submitted picks are
-- immutable in this first release so managers cannot change a pick after
-- seeing the result. A commissioner-controlled correction workflow can be
-- added separately with an audit trail.

-- Return aggregate results only; never expose another manager's individual
-- picks. A game is graded only when both stored scores are present and the
-- matchup is not tied. Ties are excluded from accuracy denominator.
create or replace function public.get_manager_prediction_leaderboard(
  target_league_id bigint,
  target_season_year integer,
  target_week integer default null
)
returns table (
  manager_id text,
  manager_name text,
  graded_picks bigint,
  correct_picks bigint,
  accuracy numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with graded as (
    select
      pick.manager_id,
      pick.selected_team_id,
      case
        when game.home_score > game.away_score then game.home_team_id
        when game.away_score > game.home_score then game.away_team_id
        else null
      end as winning_team_id
    from public.manager_prediction_picks pick
    join public.matchups game
      on game.league_id = pick.league_id
     and game.season_year = pick.season_year
     and game.espn_matchup_id = pick.matchup_id
    where pick.league_id = target_league_id
      and pick.season_year = target_season_year
      and (target_week is null or pick.matchup_week = target_week)
      and game.home_score is not null
      and game.away_score is not null
      and game.home_score <> game.away_score
  ),
  totals as (
    select
      g.manager_id,
      count(*) as graded_picks,
      count(*) filter (where g.selected_team_id = g.winning_team_id) as correct_picks
    from graded g
    group by g.manager_id
  )
  select
    totals.manager_id,
    managers.display_name as manager_name,
    totals.graded_picks,
    totals.correct_picks,
    round((totals.correct_picks::numeric / nullif(totals.graded_picks, 0)) * 100, 1) as accuracy
  from totals
  join public.managers
    on managers.league_id = target_league_id
   and managers.id = totals.manager_id
  order by accuracy desc, correct_picks desc, graded_picks desc, manager_name asc;
$$;

revoke all on function public.get_manager_prediction_leaderboard(bigint, integer, integer) from public;
grant execute on function public.get_manager_prediction_leaderboard(bigint, integer, integer)
  to anon, authenticated;

grant select, insert on public.manager_prediction_picks to authenticated;
