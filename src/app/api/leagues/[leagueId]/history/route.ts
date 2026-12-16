import { NextResponse } from "next/server";
import { getLeagueSeason } from "@/lib/espn";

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
  const managers = new Map<string, any>();
  const teamOwners = new Map<string, string[]>();
  for (const season of seasons) {
    for (const team of season.teams) {
      const ids = team.ownerIds || [];
      for (const id of ids) {
        const usableOwnerName = team.ownerName && !/^espn\s*fan$/i.test(team.ownerName.trim()) ? team.ownerName.trim() : "";
        const row = managers.get(id) || { id, name: usableOwnerName, teamNames: new Set<string>(), wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, seasonsSet: new Set<string>() };
        if (usableOwnerName) row.name = usableOwnerName;
        if (team.name) row.teamNames.add(team.name);
        row.wins += team.wins; row.losses += team.losses; row.ties += team.ties;
        row.pointsFor += team.pointsFor; row.pointsAgainst += team.pointsAgainst;
        row.seasonsSet.add(String(season.season));
        managers.set(id, row);
      }
      teamOwners.set(season.season + ":" + team.id, ids);
    }
  }
  const rivalries = new Map<string, any>();
  for (const season of seasons) for (const game of season.matchups) {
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
  const sorted = [...managers.values()].map(m => ({ ...m, name: m.name || "Manager name unavailable", teamNames: [...m.teamNames].sort(), seasons: m.seasonsSet.size, winPct: (m.wins + m.ties * .5) / Math.max(1, m.wins + m.losses + m.ties) })).sort((a,b) => b.wins-a.wins || b.pointsFor-a.pointsFor);
  const nameById = new Map(sorted.map(m => [m.id,m.name]));
  const headToHead = [...rivalries.values()].filter(r => r.games >= 1).map(r => ({ ...r, managerA: nameById.get(r.idA) || r.idA, managerB: nameById.get(r.idB) || r.idB })).sort((a,b) => b.games-a.games);
  return NextResponse.json({
    leagueId, seasonsLoaded: seasons.length, coverage,
    managers: sorted,
    scoringLeaders: [...sorted].sort((a,b) => b.pointsFor-a.pointsFor).slice(0,10),
    headToHead
  });
}
