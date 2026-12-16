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
