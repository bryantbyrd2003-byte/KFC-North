import { NextResponse } from "next/server";
import { canonicalManagerIds, getLeagueSeason } from "@/lib/espn";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ leagueId: string }> }) {
  const { leagueId: raw } = await context.params;
  const leagueId = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(leagueId) || leagueId <= 0)
    return NextResponse.json({ error: "A valid numeric ESPN league ID is required." }, { status: 400 });
  const results = await Promise.all(Array.from({ length: 8 }, async (_, index) => {
    const year = 2019 + index;
    try {
      const season = await getLeagueSeason(leagueId, year, leagueId === 91558362 ? "KFC North" : "Fantasy League");
      return { year, season, coverage: { year, status: season.status, warning: season.warnings[0] || "" } };
    } catch (error) {
      return { year, season: null, coverage: { year, status: "upstream_error", warning: error instanceof Error ? error.message : "Request failed" } };
    }
  }));
  const coverage = results.map(result => result.coverage);
  const seasons = results.flatMap(result => result.season?.status === "ok" ? [result.season] : []);
  // 2024 league-owned records were not preserved; exclude that season from all official career totals.
  const officialSeasons = seasons.filter(season => season.season !== 2024);
  const canonicalIds = canonicalManagerIds(officialSeasons);
  const managers = new Map<string, any>();
  const teamOwners = new Map<string, string[]>();
  // Confirmed commissioner-provided aliases for ESPN account display names.
  const managerNameAliases: Record<string, string> = {
    "espn04016235": "Hunter",
    "espn61175746": "Bryant",
    "team goal line": "Trevor Duvall",
    "espnfan5377878197": "Braden",
    "espn94965735": "Trevor Milligan",
  };
  for (const season of officialSeasons) {
    for (const team of season.teams) {
      const ids = team.ownerIds || [];
      // ESPN ownerIds is normalized with primaryOwner first. KFC North treats that
      // primary owner as the canonical manager so career totals and rivalries are
      // not duplicated when ESPN lists co-managers on one franchise.
      const primaryManagerId = ids[0];
      if (primaryManagerId) {
        const id = canonicalIds.get(primaryManagerId) || primaryManagerId;
        const rawOwnerName = team.ownerName?.trim() || "";
        const normalizedOwnerName = rawOwnerName.toLowerCase();
        const aliasedOwnerName = managerNameAliases[normalizedOwnerName];
        const isEspnHandle = /^espn\s*(?:fan)?\s*\d+$/i.test(rawOwnerName) || /^espnfan/i.test(rawOwnerName);
        const usableOwnerName = aliasedOwnerName || (rawOwnerName && !isEspnHandle ? rawOwnerName : "");
        const row = managers.get(id) || { id, name: usableOwnerName, teamNameHistory: new Map<string, number[]>(), wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, seasonsSet: new Set<string>() };
        if (usableOwnerName) row.name = usableOwnerName;
        if (team.name) {
          const usedIn = row.teamNameHistory.get(team.name) || [];
          if (!usedIn.includes(season.season)) usedIn.push(season.season);
          row.teamNameHistory.set(team.name, usedIn);
        }
        row.wins += team.wins; row.losses += team.losses; row.ties += team.ties;
        row.pointsFor += team.pointsFor; row.pointsAgainst += team.pointsAgainst;
        row.seasonsSet.add(String(season.season));
        managers.set(id, row);
      }
      teamOwners.set(season.season + ":" + team.id, ids.length ? [canonicalIds.get(ids[0]) || ids[0]] : []);
    }
  }
  const rivalries = new Map<string, any>();
  for (const season of officialSeasons) {
    for (const game of season.matchups) {
    if (game.winner === "PENDING" || !game.homeTeamId || !game.awayTeamId) continue;
    const homeIds = teamOwners.get(season.season + ":" + game.homeTeamId) || [];
    const awayIds = teamOwners.get(season.season + ":" + game.awayTeamId) || [];
    if (!homeIds.length || !awayIds.length) continue;
    for (const a of homeIds) for (const b of awayIds) {
      if (a === b) continue;
      const [idA, idB] = [a,b].sort();
      const key = idA + "|" + idB;
      const row = rivalries.get(key) || { key, idA, idB, winsA: 0, winsB: 0, ties: 0, games: 0 };
      row.games++;
      if (game.winner === "TIE") row.ties++;
      else if ((game.winner === "HOME" && a === idA) || (game.winner === "AWAY" && b === idA)) row.winsA++;
      else row.winsB++;
      rivalries.set(key, row);
    }
  }
  }
  const sorted = [...managers.values()].map(m => ({ ...m, name: m.name || "Manager name unavailable", teamNameHistory: [...m.teamNameHistory.entries()].map(([teamName, usedIn]) => ({ teamName, seasons: usedIn.sort((a:number,b:number)=>a-b) })).sort((a,b)=>a.seasons[0]-b.seasons[0]), teamNames: [...m.teamNameHistory.keys()], seasons: m.seasonsSet.size, winPct: (m.wins + m.ties * .5) / Math.max(1, m.wins + m.losses + m.ties) })).sort((a,b) => b.wins-a.wins || b.pointsFor-a.pointsFor);
  const nameById = new Map(sorted.map(m => [m.id,m.name]));
  const headToHead = [...rivalries.values()].filter(r => r.games >= 1).map(r => ({ ...r, managerA: nameById.get(r.idA) || r.idA, managerB: nameById.get(r.idB) || r.idB })).sort((a,b) => b.games-a.games);
  const seasonTeamRows = officialSeasons.flatMap(season =>
    season.teams.map(team => ({
      year: season.season, teamName: team.name, manager: team.ownerName || "Manager unavailable",
      managerId: team.ownerIds?.[0] ? (canonicalIds.get(team.ownerIds[0]) || team.ownerIds[0]) : null, wins: team.wins, losses: team.losses, ties: team.ties,
      pointsFor: team.pointsFor, pointsAgainst: team.pointsAgainst,
      winPct: (team.wins + team.ties * .5) / Math.max(1, team.wins + team.losses + team.ties)
    }))
  );
  const weeklyRows = officialSeasons.flatMap(season =>
    season.matchups.filter(game => game.winner !== "PENDING" && game.homeTeamId && game.awayTeamId).flatMap(game => {
      const home = season.teams.find(team => team.id === game.homeTeamId);
      const away = season.teams.find(team => team.id === game.awayTeamId);
      if (!home || !away || !Number.isFinite(game.homeScore) || !Number.isFinite(game.awayScore)) return [];
      return [
        { year: season.season, week: game.week, teamName: home.name, manager: home.ownerName || "Manager unavailable", score: game.homeScore, opponent: away.name, opponentScore: game.awayScore, winner: game.winner === "HOME" ? "WIN" : game.winner === "TIE" ? "TIE" : "LOSS" },
        { year: season.season, week: game.week, teamName: away.name, manager: away.ownerName || "Manager unavailable", score: game.awayScore, opponent: home.name, opponentScore: game.homeScore, winner: game.winner === "AWAY" ? "WIN" : game.winner === "TIE" ? "TIE" : "LOSS" }
      ];
    })
  );
  const by = <T,>(rows: T[], score: (row: T) => number) => [...rows].sort((a,b) => score(b)-score(a));
  const records = {
    highestWeeklyScore: by(weeklyRows, row => row.score)[0] || null,
    lowestWeeklyScore: [...weeklyRows].sort((a,b) => a.score-b.score)[0] || null,
    biggestWeeklyWin: by(weeklyRows.filter(row => row.winner === "WIN"), row => row.score-row.opponentScore)[0] || null,
    closestMatchup: [...weeklyRows.filter(row => row.winner !== "TIE")].sort((a,b) => Math.abs(a.score-a.opponentScore)-Math.abs(b.score-b.opponentScore))[0] || null,
    mostSeasonPoints: by(seasonTeamRows, row => row.pointsFor)[0] || null,
    fewestSeasonPointsAgainst: [...seasonTeamRows].sort((a,b) => a.pointsAgainst-b.pointsAgainst)[0] || null,
    mostSeasonWins: by(seasonTeamRows, row => row.wins)[0] || null,
    bestSeasonWinPct: [...seasonTeamRows].filter(row => row.wins+row.losses+row.ties >= 10).sort((a,b) => b.winPct-a.winPct)[0] || null
  };
  return NextResponse.json({
    leagueId, seasonsLoaded: officialSeasons.length, coverage,
    managers: sorted,
    scoringLeaders: [...sorted].sort((a,b) => b.pointsFor-a.pointsFor).slice(0,10),
    headToHead,
    records
  });
}
