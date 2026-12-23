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
