export type EspnTeam = {
  id: number;
  name: string;
  abbrev?: string;
  logo?: string;
  wins: number;
  losses: number;
  ties: number;
  pointsFor: number;
  pointsAgainst: number;
  playoffSeed?: number;
  finalRank?: number;
};

export type EspnMatchup = {
  id: number;
  week: number;
  homeTeamId: number;
  awayTeamId: number;
  homeScore: number;
  awayScore: number;
  winner: "HOME" | "AWAY" | "TIE" | "PENDING";
};

export type LeagueSeason = {
  leagueId: number;
  season: number;
  name: string;
  status: "ok" | "auth_required" | "not_found" | "upstream_error";
  endpoint: string;
  teams: EspnTeam[];
  matchups: EspnMatchup[];
  fetchedAt: string;
  warnings: string[];
};

const LEAGUE_ID = process.env.ESPN_LEAGUE_ID || "91558362";
const BASE = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl";

function cookieHeader() {
  const parts: string[] = [];
  if (process.env.ESPN_SWID) parts.push(`SWID=${process.env.ESPN_SWID}`);
  if (process.env.ESPN_S2) parts.push(`espn_s2=${process.env.ESPN_S2}`);
  return parts.join("; ");
}

async function requestSeason(season: number, endpoint: string) {
  const url = new URL(endpoint);
  url.searchParams.append("view", "mSettings");
  url.searchParams.append("view", "mTeam");
  url.searchParams.append("view", "mMatchupScore");
  url.searchParams.append("view", "mStandings");
  const headers: Record<string, string> = {
    "Accept": "application/json",
    "User-Agent": "KFC-North-League-Archive/0.1"
  };
  const cookie = cookieHeader();
  if (cookie) headers.Cookie = cookie;

  const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const contentType = response.headers.get("content-type") || "";
  if (response.status === 401 || response.status === 403) {
    return { kind: "auth" as const, response };
  }
  if (response.status === 404) return { kind: "missing" as const, response };
  if (!response.ok) return { kind: "error" as const, response };
  if (!contentType.includes("json")) return { kind: "auth" as const, response };
  const raw = await response.json();
  const data = Array.isArray(raw) ? raw[0] : raw;
  if (!data || typeof data !== "object" || (!Array.isArray(data.teams) && !data.settings)) {
    return { kind: "hollow" as const, response };
  }
  return { kind: "ok" as const, data, response };
}

export async function getLeagueSeason(season: number): Promise<LeagueSeason> {
  if (!Number.isInteger(season) || season < 2019 || season > 2035) {
    throw new Error("Season must be between 2019 and 2035.");
  }
  const primary = `${BASE}/seasons/${season}/segments/0/leagues/${LEAGUE_ID}`;
  const historical = `${BASE}/leagueHistory/${LEAGUE_ID}?seasonId=${season}`;
  const warnings: string[] = [];
  let result = await requestSeason(season, primary);
  let endpoint = primary;

  // Historical endpoint is a fallback for completed seasons when ESPN's season route misses.
  if (result.kind === "missing" && season < new Date().getFullYear()) {
    result = await requestSeason(season, historical);
    endpoint = historical;
  }

  const baseResult = {
    leagueId: Number(LEAGUE_ID), season, name: "KFC North",
    endpoint, fetchedAt: new Date().toISOString(), warnings
  };

  if (result.kind === "auth" || result.kind === "hollow") {
    return { ...baseResult, status: "auth_required", teams: [], matchups: [],
      warnings: ["ESPN requires authentication or returned an incomplete response. No private credentials are stored in the browser."] };
  }
  if (result.kind === "missing") {
    return { ...baseResult, status: "not_found", teams: [], matchups: [],
      warnings: ["ESPN did not return this season through either supported endpoint."] };
  }
  if (result.kind === "error") {
    return { ...baseResult, status: "upstream_error", teams: [], matchups: [],
      warnings: [`ESPN returned HTTP ${result.response.status}.`] };
  }

  const data = result.data as any;
  const teams: EspnTeam[] = (data.teams || []).map((t: any) => ({
    id: Number(t.id),
    name: t.name || (t.location && t.nickname ? `${t.location} ${t.nickname}` : `Team ${t.id}`),
    abbrev: t.abbrev,
    logo: t.logo,
    wins: Number(t.record?.overall?.wins ?? t.record?.overall?.gamesBack ?? 0),
    losses: Number(t.record?.overall?.losses ?? 0),
    ties: Number(t.record?.overall?.ties ?? 0),
    pointsFor: Number(t.record?.overall?.pointsFor ?? 0),
    pointsAgainst: Number(t.record?.overall?.pointsAgainst ?? 0),
    playoffSeed: t.playoffSeed,
    finalRank: t.finalRank
  }));

  const matchups: EspnMatchup[] = (data.schedule || []).map((m: any) => {
    const home = Number(m.home?.totalPoints ?? m.home?.totalPointsLive ?? 0);
    const away = Number(m.away?.totalPoints ?? m.away?.totalPointsLive ?? 0);
    const completed = m.winner !== undefined || m.playoffTierType === "WINNERS_BRACKET";
    return {
      id: Number(m.id ?? `${m.matchupPeriodId}-${m.home?.teamId}-${m.away?.teamId}`),
      week: Number(m.matchupPeriodId ?? m.scoringPeriodId ?? 0),
      homeTeamId: Number(m.home?.teamId ?? 0),
      awayTeamId: Number(m.away?.teamId ?? 0),
      homeScore: home,
      awayScore: away,
      winner: !completed ? "PENDING" : home === away ? "TIE" : home > away ? "HOME" : "AWAY"
    };
  });

  return { ...baseResult, status: "ok", teams, matchups };
}
