export type EspnTeam = {
  id: number; name: string; abbrev?: string; logo?: string; ownerName?: string; ownerIds: string[];
  wins: number; losses: number; ties: number; pointsFor: number; pointsAgainst: number;
  playoffSeed?: number; finalRank?: number;
};
export type EspnBoxScorePlayer = { id: number; name: string; position: string; proTeam: string; lineup: string; points: number | null; projectedPoints: number | null };
export type EspnMatchup = {
  id: number; week: number; homeTeamId: number; awayTeamId: number;
  homeScore: number; awayScore: number; winner: "HOME" | "AWAY" | "TIE" | "PENDING";
  playoffTierType?: string;
  homeProjectedPoints?: number; awayProjectedPoints?: number;
  homeTopProjectedPlayer?: { name: string; points: number } | null;
  awayTopProjectedPlayer?: { name: string; points: number } | null;
  homePlayers: EspnBoxScorePlayer[]; awayPlayers: EspnBoxScorePlayer[];
};
export type EspnDraftPick = {
  id: number; overallPickNumber: number; round: number; roundPickNumber: number;
  teamId: number; playerId: number; playerName: string; bidAmount: number;
  keeper: boolean; autoDraft: boolean; playerResolved?: boolean; playerSource?: "in_person_draft_board_photo" | "espn_player_id_lookup";
};
export type LeagueSeason = {
  leagueId: number; season: number; name: string;
  status: "ok" | "auth_required" | "invalid_response" | "not_found" | "upstream_error";
  endpoint: string; teams: EspnTeam[]; matchups: EspnMatchup[];
  draft: { drafted: boolean; inProgress: boolean; completeDate?: string; picks: EspnDraftPick[] };
  fetchedAt: string; warnings: string[];
};

const BASE = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl";

// League-confirmed identity aliases. ESPN member IDs are the stable key;
// team names and ESPN display handles can change between seasons.
const MANAGER_ALIASES: Record<string, string> = {
  "espn04016235": "Hunter",
  "espn61175746": "Bryant",
  "Team Goal Line": "Trevor Duvall",
  "ESPNFAN5377878197": "Braden",
  "espn94965735": "Trevor Milligan"
};

function managerName(member: any): string {
  const id = String(member.id ?? "");
  const handle = String(member.displayName ?? "");
  const legalName = [member.firstName, member.lastName]
    .filter((part: any) => typeof part === "string" && part.trim())
    .join(" ").trim();
  return MANAGER_ALIASES[id] || MANAGER_ALIASES[handle] || legalName || handle;
}

function cookieHeader() {
  const parts: string[] = [];
  if (process.env.ESPN_SWID) parts.push(`SWID=${process.env.ESPN_SWID}`);
  if (process.env.ESPN_S2) parts.push(`espn_s2=${process.env.ESPN_S2}`);
  return parts.join("; ");
}

async function requestSeason(endpoint: string, scoringPeriodId?: number) {
  const url = new URL(endpoint);
  for (const view of ["mSettings", "mTeam", "mMatchupScore", "mStandings", "mDraftDetail", "mScoreboard", "mLiveScoring"]) url.searchParams.append("view", view);
  if (scoringPeriodId && scoringPeriodId > 0) url.searchParams.set("scoringPeriodId", String(scoringPeriodId));
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "Mozilla/5.0 (compatible; KFCNorthLeagueSite/1.0)"
  };
  const cookie = cookieHeader();
  if (cookie) headers.Cookie = cookie;

  const response = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(15000) });
  const contentType = response.headers.get("content-type") || "unknown";
  const diagnostic = {
    httpStatus: response.status,
    contentType,
    finalHost: new URL(response.url).host
  };

  if (response.status === 401 || response.status === 403)
    return { kind: "auth" as const, diagnostic };
  if (response.status === 404)
    return { kind: "missing" as const, diagnostic };
  if (!response.ok)
    return { kind: "error" as const, diagnostic };

  const body = await response.text();
  let raw: any;
  try {
    raw = JSON.parse(body);
  } catch {
    return { kind: "non_json" as const, diagnostic: { ...diagnostic, bodyType: "non-JSON response", bodyLength: body.length } };
  }

  const data = Array.isArray(raw) ? raw[0] : raw;
  if (!data || typeof data !== "object" || (!Array.isArray(data.teams) && !data.settings)) {
    const keys = raw && typeof raw === "object" ? Object.keys(data || raw).slice(0, 12) : [];
    return {
      kind: "hollow" as const,
      diagnostic: { ...diagnostic, bodyType: Array.isArray(raw) ? "array" : typeof raw, topLevelKeys: keys, bodyLength: body.length }
    };
  }
  return { kind: "ok" as const, data, diagnostic };
}


/**
 * Consolidate duplicate Braden ESPN accounts under the account with the
 * greatest number of distinct seasons in the supplied archive. ESPN IDs
 * remain the identity key for everyone else; team names are never used.
 */
export function canonicalManagerIds(seasons: Pick<LeagueSeason, "season" | "teams">[]): Map<string, string> {
  const seasonsById = new Map<string, Set<number>>();
  for (const season of seasons) {
    for (const team of season.teams) {
      const id = team.ownerIds?.[0];
      if (!id || (team.ownerName || "").trim().toLowerCase() !== "braden") continue;
      const years = seasonsById.get(id) || new Set<number>();
      years.add(season.season);
      seasonsById.set(id, years);
    }
  }
  const ranked = [...seasonsById.entries()].sort((a, b) =>
    b[1].size - a[1].size || a[0].localeCompare(b[0])
  );
  if (ranked.length < 2) return new Map();
  const canonicalId = ranked[0][0];
  return new Map(ranked.slice(1).map(([id]) => [id, canonicalId]));
}

export async function getLeagueSeason(leagueId: number, season: number, leagueName = "Fantasy League", scoringPeriodId?: number): Promise<LeagueSeason> {
  if (!Number.isSafeInteger(leagueId) || leagueId <= 0) throw new Error("A valid numeric ESPN league ID is required.");
  if (!Number.isInteger(season) || season < 2019 || season > 2035) throw new Error("Season must be between 2019 and 2035.");
  const primary = `${BASE}/seasons/${season}/segments/0/leagues/${leagueId}`;
  const historical = `${BASE}/leagueHistory/${leagueId}?seasonId=${season}`;
  let result = await requestSeason(primary, scoringPeriodId);
  let endpoint = primary;
  if (season < new Date().getFullYear()) {
    const shouldTryArchive = result.kind === "missing" ||
      (result.kind === "ok" &&
        Array.isArray(result.data.teams) &&
        result.data.teams.length > 0 &&
        result.data.teams.every((team: any) => {
          const record = team.record?.overall;
          return !record ||
            (Number(record.wins ?? 0) === 0 &&
             Number(record.losses ?? 0) === 0 &&
             Number(record.ties ?? 0) === 0 &&
             Number(record.pointsFor ?? 0) === 0 &&
             Number(record.pointsAgainst ?? 0) === 0);
        }));
    if (shouldTryArchive) {
      const archived = await requestSeason(historical, scoringPeriodId);
      if (archived.kind === "ok") {
        const archivedHasRecords = (archived.data.teams || []).some((team: any) => {
          const record = team.record?.overall;
          return record && (
            Number(record.wins ?? 0) > 0 ||
            Number(record.losses ?? 0) > 0 ||
            Number(record.ties ?? 0) > 0 ||
            Number(record.pointsFor ?? 0) > 0 ||
            Number(record.pointsAgainst ?? 0) > 0
          );
        });
        if (archivedHasRecords || result.kind === "missing") {
          result = archived;
          endpoint = historical;
        }
      }
    }
  }
  const base = { leagueId, season, name: leagueName, endpoint, fetchedAt: new Date().toISOString() };

  if (result.kind === "auth") {
    const detail = JSON.stringify(result.diagnostic);
    return { ...base, status: "auth_required", teams: [], matchups: [], draft: { drafted: false, inProgress: false, picks: [] }, warnings: ["ESPN denied the request. " + detail] };
  }
  if (result.kind === "non_json" || result.kind === "hollow") {
    const detail = JSON.stringify(result.diagnostic);
    const message = result.kind === "non_json"
      ? "ESPN returned a non-JSON page instead of league data. "
      : "ESPN returned JSON, but its structure did not match the expected league response. ";
    return { ...base, status: "invalid_response", teams: [], matchups: [], draft: { drafted: false, inProgress: false, picks: [] }, warnings: [message + detail] };
  }
  if (result.kind === "missing")
    return { ...base, status: "not_found", teams: [], matchups: [], draft: { drafted: false, inProgress: false, picks: [] }, warnings: ["ESPN returned HTTP 404 for this season."] };
  if (result.kind === "error")
    return { ...base, status: "upstream_error", teams: [], matchups: [], draft: { drafted: false, inProgress: false, picks: [] }, warnings: [`ESPN returned HTTP ${result.diagnostic.httpStatus}. ${JSON.stringify(result.diagnostic)}`] };

  const data = result.data as any;
  const memberNames = new Map<string, string>((data.members || []).map((member: any) => {
    // Prefer league-confirmed aliases, then ESPN's legal name, then its handle.
    return [String(member.id), managerName(member)];
  }));
  const teams: EspnTeam[] = (data.teams || []).map((t: any) => ({
    id: Number(t.id),
    ownerIds: (t.primaryOwner ? [t.primaryOwner, ...(t.owners || []).filter((owner: any) => String(owner) !== String(t.primaryOwner))] : (t.owners || [])).map((owner: any) => String(owner)),
    ownerName: (t.primaryOwner ? memberNames.get(String(t.primaryOwner)) : undefined) || (t.owners || []).map((owner: any) => memberNames.get(String(owner))).filter(Boolean).join(", ") || undefined,
    name: t.name || (t.location && t.nickname ? `${t.location} ${t.nickname}` : `Team ${t.id}`),
    abbrev: t.abbrev, logo: t.logo,
    wins: Number(t.record?.overall?.wins ?? 0),
    losses: Number(t.record?.overall?.losses ?? 0),
    ties: Number(t.record?.overall?.ties ?? 0),
    pointsFor: Number(t.record?.overall?.pointsFor ?? 0),
    pointsAgainst: Number(t.record?.overall?.pointsAgainst ?? 0),
    playoffSeed: t.playoffSeed, finalRank: t.finalRank ?? t.rankCalculatedFinal ?? t.rankFinal
  }));
  const matchups: EspnMatchup[] = (data.schedule || []).map((m: any, index: number) => {
    const home = Number(m.home?.totalPoints ?? m.home?.totalPointsLive ?? 0);
    const away = Number(m.away?.totalPoints ?? m.away?.totalPointsLive ?? 0);
    const espnWinner = String(m.winner || "").toUpperCase();
    const winner = espnWinner === "HOME" || espnWinner === "AWAY" || espnWinner === "TIE" ? espnWinner : "PENDING";
    const boxScorePlayers = (side: any) => {
      const entries = side?.rosterForCurrentScoringPeriod?.entries || [];
      return entries.map((entry: any) => {
        const player = entry.playerPoolEntry?.player || entry.player || {};
        const stats = Array.isArray(player.stats) ? player.stats : [];
        const actual = stats.filter((stat: any) =>
          Number(stat.statSourceId) === 0 &&
          Number(stat.statSplitTypeId) === 1 &&
          Number(stat.scoringPeriodId) === Number(m.scoringPeriodId ?? scoringPeriodId)
        ).map((stat: any) => Number(stat.appliedTotal ?? stat.appliedStats?.total)).filter(Number.isFinite);
        const projected = stats.filter((stat: any) =>
          Number(stat.statSourceId) === 1 &&
          Number(stat.statSplitTypeId) === 1 &&
          Number(stat.scoringPeriodId) === Number(m.scoringPeriodId ?? scoringPeriodId)
        ).map((stat: any) => Number(stat.appliedTotal ?? stat.appliedStats?.total)).filter(Number.isFinite);
        const position = player.defaultPosition?.abbreviation || player.position?.abbreviation || player.position || "—";
        const proTeam = player.proTeamAbbreviation || player.proTeam?.abbreviation || "—";
        const lineup = entry.lineupSlotId === 20 ? "BENCH" : (entry.lineupSlotId === 21 ? "IR" : "STARTER");
        const points = actual.length ? actual[0] : (Number.isFinite(Number(entry.playerPoolEntry?.appliedStatTotal)) ? Number(entry.playerPoolEntry.appliedStatTotal) : null);
        return { id: Number(player.id ?? entry.playerId ?? 0), name: String(player.fullName || [player.firstName, player.lastName].filter(Boolean).join(" ") || "Unknown player"), position: String(position), proTeam: String(proTeam), lineup, points, projectedPoints: projected.length ? projected[0] : null };
      }).filter((player: any) => player.id > 0 && player.name !== "Unknown player")
        .sort((a: any, b: any) => (b.points ?? -1) - (a.points ?? -1));
    };
    const topProjected = (side: any) => {
      const entries = side?.rosterForCurrentScoringPeriod?.entries || [];
      const candidates = entries.map((entry: any) => {
        const player = entry.playerPoolEntry?.player || entry.player || {};
        const stats = Array.isArray(player.stats) ? player.stats : [];
        const projected = stats.filter((stat: any) =>
          Number(stat.statSourceId) === 1 &&
          Number(stat.statSplitTypeId) === 1 &&
          Number(stat.scoringPeriodId) === Number(m.scoringPeriodId ?? scoringPeriodId)
        ).map((stat: any) => Number(stat.appliedTotal ?? stat.appliedStats?.total ?? 0));
        const points = projected.length ? Math.max(...projected) : Number(entry.playerPoolEntry?.appliedStatTotal ?? 0);
        return { name: String(player.fullName || player.firstName && player.lastName && player.firstName + " " + player.lastName || "Unknown player"), points };
      }).filter((player: any) => player.name !== "Unknown player" && Number.isFinite(player.points) && player.points > 0);
      return candidates.sort((a: any,b: any) => b.points-a.points)[0] || null;
    };
    const homeTop = topProjected(m.home);
    const awayTop = topProjected(m.away);
    return {
      id: Number(m.id ?? index + 1), week: Number(m.matchupPeriodId ?? m.scoringPeriodId ?? 0),
      homeTeamId: Number(m.home?.teamId ?? 0), awayTeamId: Number(m.away?.teamId ?? 0),
      homeScore: home, awayScore: away,
      winner,
      playoffTierType: typeof m.playoffTierType === "string" ? m.playoffTierType : undefined,
      homeProjectedPoints: Number.isFinite(Number(m.home?.totalProjectedPointsLive)) && Number(m.home?.totalProjectedPointsLive) > 0 ? Number(m.home.totalProjectedPointsLive) : undefined,
      awayProjectedPoints: Number.isFinite(Number(m.away?.totalProjectedPointsLive)) && Number(m.away?.totalProjectedPointsLive) > 0 ? Number(m.away.totalProjectedPointsLive) : undefined,
      homeTopProjectedPlayer: homeTop,
      awayTopProjectedPlayer: awayTop,
      homePlayers: boxScorePlayers(m.home),
      awayPlayers: boxScorePlayers(m.away)
    };
  });
  // Resolve only the players actually present in this draft. The unfiltered
  // ESPN player-pool endpoint can return a limited/default page, which leaves
  // many historical picks as "Player #<id>". Request the exact draft player IDs
  // in bounded batches so old seasons do not depend on the current top-player list.
  const rawPicks = Array.isArray(data.draftDetail?.picks) ? data.draftDetail.picks : [];
  const playerNames = new Map<number, string>();
  const draftedPlayerIds = [...new Set(rawPicks.map((p: any) => Number(p.playerId)).filter((id: number) => Number.isSafeInteger(id) && id > 0))];
  for (let offset = 0; offset < draftedPlayerIds.length; offset += 100) {
    const batch = draftedPlayerIds.slice(offset, offset + 100);
    try {
      const playerUrl = new URL(`${BASE}/seasons/${season}/players`);
      playerUrl.searchParams.set("scoringPeriodId", "0");
      playerUrl.searchParams.set("view", "players_wl");
      const playerResponse = await fetch(playerUrl, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; KFCNorthLeagueSite/1.0)",
          "x-fantasy-filter": JSON.stringify({ filterIds: { value: batch } }),
          ...(cookieHeader() ? { Cookie: cookieHeader() } : {})
        },
        cache: "no-store",
        signal: AbortSignal.timeout(12000)
      });
      if (!playerResponse.ok) continue;
      const playerRows = await playerResponse.json();
      if (!Array.isArray(playerRows)) continue;
      for (const row of playerRows) {
        const id = Number(row.id ?? row.player?.id);
        const name = String(row.fullName ?? row.player?.fullName ?? row.player?.name ?? "").trim();
        if (Number.isSafeInteger(id) && id > 0 && name) playerNames.set(id, name);
      }
    } catch {
      // Keep the pick and ID visible if ESPN cannot resolve this batch.
    }
  }
  const draft = {
    drafted: Boolean(data.draftDetail?.drafted),
    inProgress: Boolean(data.draftDetail?.inProgress),
    completeDate: Number.isFinite(Number(data.draftDetail?.completeDate)) && Number(data.draftDetail.completeDate) > 0 ? new Date(Number(data.draftDetail.completeDate)).toISOString() : undefined,
    picks: rawPicks.map((p: any, index: number) => ({
      id: Number(p.id ?? index + 1), overallPickNumber: Number(p.overallPickNumber ?? index + 1),
      round: Number(p.roundId ?? 0), roundPickNumber: Number(p.roundPickNumber ?? 0),
      teamId: Number(p.teamId ?? 0), playerId: Number(p.playerId ?? 0),
      playerName: playerNames.get(Number(p.playerId)) || `Player #${Number(p.playerId ?? 0)}`,
      playerResolved: playerNames.has(Number(p.playerId)),
      bidAmount: Number(p.bidAmount ?? 0), keeper: Boolean(p.keeper),
      autoDraft: Number(p.autoDraftTypeId ?? 0) === 1
    })).filter((p: any) => p.playerId > 0 && p.teamId > 0).sort((a: any,b: any) => a.overallPickNumber-b.overallPickNumber)
  };
  const resolvedName = String(data.settings?.name || leagueName);
  return { ...base, name: resolvedName, status: "ok", teams, matchups, draft, warnings: [] };
}
