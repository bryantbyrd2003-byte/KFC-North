-- KFC North archive schema (PostgreSQL / Supabase)
create table if not exists seasons (
  year integer primary key check (year between 2019 and 2035),
  league_id bigint not null,
  league_name text not null default 'KFC North',
  import_status text not null default 'pending',
  imported_at timestamptz,
  raw_payload jsonb
);
create table if not exists managers (
  id text primary key,
  display_name text not null
);
create table if not exists teams (
  season_year integer not null references seasons(year) on delete cascade,
  espn_team_id integer not null,
  manager_id text references managers(id),
  team_name text not null,
  wins integer not null default 0,
  losses integer not null default 0,
  ties integer not null default 0,
  points_for numeric(10,2) not null default 0,
  points_against numeric(10,2) not null default 0,
  playoff_seed integer,
  final_rank integer,
  primary key (season_year, espn_team_id)
);
create table if not exists matchups (
  season_year integer not null references seasons(year) on delete cascade,
  espn_matchup_id text not null,
  matchup_week integer not null,
  home_team_id integer not null,
  away_team_id integer not null,
  home_score numeric(10,2),
  away_score numeric(10,2),
  playoff_tier text,
  primary key (season_year, espn_matchup_id)
);
create index if not exists matchups_week_idx on matchups(season_year, matchup_week);
create index if not exists teams_manager_idx on teams(manager_id);
