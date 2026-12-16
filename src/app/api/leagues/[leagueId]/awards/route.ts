import { NextResponse } from "next/server";
import { getLeagueSeason } from "@/lib/espn";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Award = {
  id: string; year: number; category: "annual" | "weekly";
  title: string; recipient: string; managerId: string;
  teamName: string; detail: string; source: string;
};
const pct = (t: any) => (t.wins + t.losses + t.ties)
  ? (t.wins + t.ties * 0.5) / (t.wins + t.losses + t.ties) : 0;
const normalize = (values: number[]) => {
  if (!values.length) return [];
  const min = Math.min(...values), max = Math.max(...values);
  return values.map(v => max === min ? 50 : ((v - min) / (max - min)) * 100);
};

export async function GET(_request: Request, context: { params: Promise<{ leagueId: string }> }) {
  const { leagueId: raw } = await context.params;
  const leagueId = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(leagueId) || leagueId <= 0)
    return NextResponse.json({ error: "A valid numeric ESPN league ID is required." }, { status: 400 });

  const loaded = await Promise.all(Array.from({ length: 8 }, async (_, i) => {
    const year = 2019 + i;
    try {
      const season = await getLeagueSeason(leagueId, year, leagueId === 91558362 ? "KFC North" : "Fantasy League");
      return { year, season, status: season.status, warning: season.warnings[0] || "" };
    } catch (error) {
      return { year, season: null, status: "upstream_error", warning: error instanceof Error ? error.message : "Request failed" };
    }
  }));

  const awards: Award[] = [];
  const managerMap = new Map<string, any>();
  const coverage = loaded.map(({ year, status, warning }) => ({ year, status, warning }));
  for (const entry of loaded) {
    const season = entry.season;
    if (!season || season.status !== "ok") continue;
    const year = season.season;
    const teams = season.teams || [];
    const managerIdFor = (team: any) => (team.ownerIds?.[0] ? String(team.ownerIds[0]) : `team-${year}-${team.id}`);
    const managerFor = (team: any) => team.ownerName?.trim() || "Manager name unavailable";
    const add = (id: string, title: string, team: any, detail: string, category: "annual" | "weekly" = "annual") => {
      awards.push({ id, year, category, title, recipient: managerFor(team), managerId: managerIdFor(team), teamName: team.name, detail, source: "ESPN season and matchup data" });
      const key = managerIdFor(team);
      const row = managerMap.get(key) || { id: key, name: managerFor(team), teamNames: new Set<string>(), awards: [], championships: 0, wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, seasons: new Set<number>() };
      if (managerFor(team) !== "Manager name unavailable") row.name = managerFor(team);
      row.teamNames.add(team.name);
      row.awards.push({ year, title, category, detail });
      if (title === "League Champion") row.championships++;
      managerMap.set(key, row);
    };
    for (const team of teams) {
      const key = managerIdFor(team);
      const row = managerMap.get(key) || { id: key, name: managerFor(team), teamNames: new Set<string>(), awards: [], championships: 0, wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, seasons: new Set<number>() };
      if (managerFor(team) !== "Manager name unavailable") row.name = managerFor(team);
      row.teamNames.add(team.name); row.wins += team.wins; row.losses += team.losses; row.ties += team.ties;
      row.pointsFor += team.pointsFor; row.pointsAgainst += team.pointsAgainst; row.seasons.add(year);
      managerMap.set(key, row);
    }

    if (teams.length) {
      const winScores = normalize(teams.map((t: any) => pct(t)));
      const pointScores = normalize(teams.map((t: any) => t.pointsFor));
      const diffScores = normalize(teams.map((t: any) => t.pointsFor - t.pointsAgainst));
      const mvpScores = teams.map((_: any, i: number) => winScores[i] * 0.45 + pointScores[i] * 0.45 + diffScores[i] * 0.10);
      const mvp = teams[mvpScores.indexOf(Math.max(...mvpScores))];
      add(`annual-${year}-mvp`, "League MVP", mvp, `Best all-around regular-season profile: 45% winning percentage, 45% points scored, 10% point differential. Composite score ${mvpScores[teams.indexOf(mvp)].toFixed(1)}.`);
      const regular = [...teams].sort((a: any, b: any) => pct(b) - pct(a) || b.wins - a.wins || b.pointsFor - a.pointsFor)[0];
      add(`annual-${year}-regular`, "Regular Season Champion", regular, `Best regular-season winning percentage; tiebreakers are wins, then points scored. Record ${regular.wins}-${regular.losses}-${regular.ties}.`);
      const scorer = [...teams].sort((a: any, b: any) => b.pointsFor - a.pointsFor)[0];
      add(`annual-${year}-points`, "Most Points Scored", scorer, `${scorer.pointsFor.toFixed(1)} regular-season points scored.`);
      const champion = teams.find((t: any) => Number(t.finalRank) === 1);
      if (champion) add(`annual-${year}-champion`, "League Champion", champion, "ESPN finalRank identifies this team as the season champion.");
      const bestRecord = [...teams].sort((a: any, b: any) => b.wins - a.wins || pct(b) - pct(a) || b.pointsFor - a.pointsFor)[0];
      add(`annual-${year}-best-record`, "Best Regular-Season Record", bestRecord, `Record ${bestRecord.wins}-${bestRecord.losses}-${bestRecord.ties}; tiebreakers are winning percentage, then points scored.`);
    }

    const teamById = new Map(teams.map((t: any) => [Number(t.id), t]));
    const weeks = new Map<number, any[]>();
    for (const game of season.matchups || []) {
      if (game.winner === "PENDING" || !game.homeTeamId || !game.awayTeamId) continue;
      const h = teamById.get(Number(game.homeTeamId)), a = teamById.get(Number(game.awayTeamId));
      if (!h || !a) continue;
      const rows = weeks.get(game.week) || [];
      rows.push({ game, h, a });
      weeks.set(game.week, rows);
    }
    for (const [week, games] of weeks) {
      const performances = games.flatMap(({ game, h, a }) => [
        { team: h, score: game.homeScore, opponent: a, against: game.awayScore, won: game.winner === "HOME", margin: game.homeScore - game.awayScore },
        { team: a, score: game.awayScore, opponent: h, against: game.homeScore, won: game.winner === "AWAY", margin: game.awayScore - game.homeScore }
      ]);
      const high = [...performances].sort((a, b) => b.score - a.score)[0];
      const low = [...performances].sort((a, b) => a.score - b.score)[0];
      const blowout = [...performances].sort((a, b) => b.margin - a.margin)[0];
      const heartbreak = performances.filter(p => !p.won && p.margin < 0).sort((a, b) => b.margin - a.margin)[0];
      const lucky = performances.filter(p => p.won).sort((a, b) => a.score - b.score)[0];
      if (high) add(`weekly-${year}-${week}-team`, `Team of the Week · Week ${week}`, high.team, `${high.score.toFixed(1)} points scored.`, "weekly");
      if (low) add(`weekly-${year}-${week}-disaster`, `Disaster of the Week · Week ${week}`, low.team, `${low.score.toFixed(1)} points scored, the lowest completed team score that week.`, "weekly");
      if (blowout && blowout.margin > 0) add(`weekly-${year}-${week}-beatdown`, `Beatdown of the Week · Week ${week}`, blowout.team, `Won by ${blowout.margin.toFixed(1)} points over ${blowout.opponent.name}.`, "weekly");
      if (heartbreak) add(`weekly-${year}-${week}-heartbreaker`, `Heartbreaker · Week ${week}`, heartbreak.team, `Lost by just ${Math.abs(heartbreak.margin).toFixed(1)} points to ${heartbreak.opponent.name}.`, "weekly");
      if (lucky) add(`weekly-${year}-${week}-lucky`, `Lucky Duck · Week ${week}`, lucky.team, `Won with ${lucky.score.toFixed(1)} points, the lowest winning score that week.`, "weekly");
    }
  }

  const trophyCase = [...managerMap.values()].map(m => ({
    id: m.id, name: m.name, teamNames: [...m.teamNames], awards: m.awards,
    championships: m.championships, wins: m.wins, losses: m.losses, ties: m.ties,
    pointsFor: Number(m.pointsFor.toFixed(1)), pointsAgainst: Number(m.pointsAgainst.toFixed(1)),
    seasons: [...m.seasons].sort((a: number, b: number) => a - b),
    winPct: (m.wins + m.ties * 0.5) / Math.max(1, m.wins + m.losses + m.ties)
  })).sort((a, b) => b.championships - a.championships || b.awards.length - a.awards.length || b.wins - a.wins);

  return NextResponse.json({ leagueId, coverage, seasonsLoaded: loaded.filter(x => x.status === "ok").length, awards, trophyCase });
}
