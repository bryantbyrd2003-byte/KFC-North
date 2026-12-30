-- Multi-league PostgreSQL schema. Every league-owned record is scoped by league_id.
create table if not exists leagues (
  id bigint generated always as identity primary key,
  espn_league_id bigint not null unique check (espn_league_id > 0),
  name text not null,
  slug text not null unique,
  platform text not null default 'espn',
  created_at timestamptz not null default now(),
  created_by uuid
);
create table if not exists league_members (
  league_id bigint not null references leagues(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'manager' check (role in ('owner','commissioner','manager','viewer')),
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create table if not exists seasons (
  league_id bigint not null references leagues(id) on delete cascade,
  year integer not null check (year between 2019 and 2035),
  league_name text not null,
  import_status text not null default 'pending',
  imported_at timestamptz,
  raw_payload jsonb,
  primary key (league_id, year)
);
create table if not exists managers (
  league_id bigint not null references leagues(id) on delete cascade,
  id text not null,
  display_name text not null,
  primary key (league_id, id)
);
create table if not exists teams (
  league_id bigint not null,
  season_year integer not null,
  espn_team_id integer not null,
  manager_id text,
  team_name text not null,
  wins integer not null default 0,
  losses integer not null default 0,
  ties integer not null default 0,
  points_for numeric(10,2) not null default 0,
  points_against numeric(10,2) not null default 0,
  playoff_seed integer,
  final_rank integer,
  primary key (league_id, season_year, espn_team_id),
  foreign key (league_id, season_year) references seasons(league_id, year) on delete cascade,
  foreign key (league_id, manager_id) references managers(league_id, id)
);
create table if not exists matchups (
  league_id bigint not null,
  season_year integer not null,
  espn_matchup_id text not null,
  matchup_week integer not null,
  home_team_id integer not null,
  away_team_id integer not null,
  home_score numeric(10,2),
  away_score numeric(10,2),
  playoff_tier text,
  primary key (league_id, season_year, espn_matchup_id),
  foreign key (league_id, season_year) references seasons(league_id, year) on delete cascade
);
create index if not exists teams_league_manager_idx on teams(league_id, manager_id);
create index if not exists matchups_league_week_idx on matchups(league_id, season_year, matchup_week);
create index if not exists league_members_user_idx on league_members(user_id);


-- Awards archive. Automated and commissioner-selected awards share one auditable record.
create table if not exists league_awards (
  id bigint generated always as identity primary key,
  league_id bigint not null references leagues(id) on delete cascade,
  season_year integer not null,
  award_key text not null,
  award_title text not null,
  category text not null check (category in ('annual','weekly','fun','custom')),
  recipient_manager_id text,
  recipient_label text not null,
  team_name text,
  description text,
  source_type text not null default 'espn' check (source_type in ('espn','commissioner')),
  source_reference text,
  created_at timestamptz not null default now(),
  created_by uuid,
  foreign key (league_id, recipient_manager_id) references managers(league_id, id),
  unique (league_id, season_year, award_key)
);
create index if not exists league_awards_season_idx on league_awards(league_id, season_year);
create index if not exists league_awards_manager_idx on league_awards(league_id, recipient_manager_id);

-- Public manager profiles and authenticated account-to-manager links.
-- This schema targets Supabase PostgreSQL (auth.users / auth.uid()).
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text not null check (char_length(trim(display_name)) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 500),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.manager_account_links (
  league_id bigint not null references public.leagues(id) on delete cascade,
  manager_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  linked_at timestamptz not null default now(),
  linked_by uuid references auth.users(id),
  primary key (league_id, manager_id),
  unique (league_id, user_id),
  foreign key (league_id, manager_id) references public.managers(league_id, id) on delete cascade
);

create index if not exists manager_account_links_user_idx
  on public.manager_account_links(user_id);

-- Profiles are public; account ownership is required for profile writes.
alter table public.profiles enable row level security;
create policy "Profiles are publicly readable"
  on public.profiles for select using (true);
create policy "Users create their own profile"
  on public.profiles for insert to authenticated
  with check (auth.uid() = user_id);
create policy "Users update their own profile"
  on public.profiles for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- A manager identity is linked by the commissioner, never self-asserted by a
-- newly registered account. This prevents users claiming another manager's
-- historical statistics, trophies, or rivalry record.
create or replace function public.is_league_commissioner(target_league_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.league_members lm
    where lm.league_id = target_league_id
      and lm.user_id = auth.uid()
      and lm.role in ('owner', 'commissioner')
  );
$$;

alter table public.manager_account_links enable row level security;
create policy "Users and commissioners can view manager links"
  on public.manager_account_links for select to authenticated
  using (user_id = auth.uid() or public.is_league_commissioner(league_id));
create policy "Commissioners create manager links"
  on public.manager_account_links for insert to authenticated
  with check (public.is_league_commissioner(league_id));
create policy "Commissioners update manager links"
  on public.manager_account_links for update to authenticated
  using (public.is_league_commissioner(league_id))
  with check (public.is_league_commissioner(league_id));
create policy "Commissioners remove manager links"
  on public.manager_account_links for delete to authenticated
  using (public.is_league_commissioner(league_id));


-- Shared manager prediction competition (kept in sync with the standalone migration).
-- For an existing database, apply database/migrations/20261228_manager_prediction_competition.sql.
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
    references public.manager_account_links(league_id, manager_id) on delete cascade,
  foreign key (league_id, season_year, matchup_id)
    references public.matchups(league_id, season_year, espn_matchup_id) on delete cascade,
  foreign key (league_id, season_year, selected_team_id)
    references public.teams(league_id, season_year, espn_team_id) on delete cascade
);
create index if not exists manager_prediction_picks_week_idx
  on public.manager_prediction_picks(league_id, season_year, matchup_week);
create index if not exists manager_prediction_picks_manager_idx
  on public.manager_prediction_picks(league_id, manager_id, season_year);
alter table public.manager_prediction_picks enable row level security;
drop policy if exists "Managers read their own prediction picks" on public.manager_prediction_picks;
create policy "Managers read their own prediction picks"
  on public.manager_prediction_picks for select to authenticated
  using (exists (
    select 1 from public.manager_account_links link
    where link.league_id = manager_prediction_picks.league_id
      and link.manager_id = manager_prediction_picks.manager_id
      and link.user_id = auth.uid()
  ));
drop policy if exists "Managers submit their own prediction picks" on public.manager_prediction_picks;
create policy "Managers submit their own prediction picks"
  on public.manager_prediction_picks for insert to authenticated
  with check (
    exists (
      select 1 from public.manager_account_links link
      where link.league_id = manager_prediction_picks.league_id
        and link.manager_id = manager_prediction_picks.manager_id
        and link.user_id = auth.uid()
    )
    and exists (
      select 1 from public.matchups game
      where game.league_id = manager_prediction_picks.league_id
        and game.season_year = manager_prediction_picks.season_year
        and game.espn_matchup_id = manager_prediction_picks.matchup_id
        and game.matchup_week = manager_prediction_picks.matchup_week
        and manager_prediction_picks.selected_team_id in (game.home_team_id, game.away_team_id)
    )
  );
create or replace function public.get_manager_prediction_leaderboard(
  target_league_id bigint, target_season_year integer, target_week integer default null
)
returns table (
  manager_id text, manager_name text, graded_picks bigint, correct_picks bigint, accuracy numeric
)
language sql stable security definer set search_path = public
as $$
  with graded as (
    select pick.manager_id, pick.selected_team_id,
      case when game.home_score > game.away_score then game.home_team_id
           when game.away_score > game.home_score then game.away_team_id
           else null end as winning_team_id
    from public.manager_prediction_picks pick
    join public.matchups game
      on game.league_id = pick.league_id
     and game.season_year = pick.season_year
     and game.espn_matchup_id = pick.matchup_id
    where pick.league_id = target_league_id
      and pick.season_year = target_season_year
      and (target_week is null or pick.matchup_week = target_week)
      and game.home_score is not null and game.away_score is not null
      and game.home_score <> game.away_score
  ), totals as (
    select g.manager_id, count(*) as graded_picks,
      count(*) filter (where g.selected_team_id = g.winning_team_id) as correct_picks
    from graded g group by g.manager_id
  )
  select totals.manager_id, managers.display_name, totals.graded_picks, totals.correct_picks,
    round((totals.correct_picks::numeric / nullif(totals.graded_picks, 0)) * 100, 1)
  from totals join public.managers
    on managers.league_id = target_league_id and managers.id = totals.manager_id
  order by 5 desc, totals.correct_picks desc, totals.graded_picks desc, managers.display_name asc;
$$;
revoke all on function public.get_manager_prediction_leaderboard(bigint, integer, integer) from public;
grant execute on function public.get_manager_prediction_leaderboard(bigint, integer, integer) to anon, authenticated;
grant select, insert on public.manager_prediction_picks to authenticated;
