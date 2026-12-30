import { NextResponse } from "next/server";
import { canonicalManagerIds, getLeagueSeason } from "@/lib/espn";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Award = {
  id: string; year: number; category: "annual" | "weekly" | "fun";
  title: string; recipient: string; managerId: string; week?: number;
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

  const canonicalIds = canonicalManagerIds(loaded.flatMap(entry =>
    entry.year !== 2024 && entry.season?.status === "ok" ? [entry.season] : []
  ));
  const awards: Award[] = [];
  const managerMap = new Map<string, any>();
  const currentYear = new Date().getFullYear();
  const coverage = loaded.map(({ year, status, warning, season }) => ({
    year, status: year === 2024 ? "league_records_missing" : status,
    warning: year === 2024 ? "League-owned 2024 records were not preserved; this season is excluded from official awards and Hall of Fame totals." : warning,
    annualAwardsStatus: year === 2024 || !season || status !== "ok" ? "unavailable" : year < currentYear || (season.teams.length > 0 && season.teams.every((t: any) => Number.isFinite(Number(t.finalRank)) && t.finalRank !== null) && season.matchups.every((g: any) => g.winner !== "PENDING")) ? "final" : "provisional"
  }));
  for (const entry of loaded) {
    if (entry.year === 2024) continue;
    const season = entry.season;
    if (!season || season.status !== "ok") continue;
    const year = season.season;
    const teams = season.teams || [];
    const managerIdFor = (team: any) => (team.ownerIds?.[0] ? (canonicalIds.get(String(team.ownerIds[0])) || String(team.ownerIds[0])) : `team-${year}-${team.id}`);
    const managerNameAliases: Record<string, string> = {
      "espn04016235": "Hunter",
      "espn61175746": "Bryant",
      "team goal line": "Trevor Duvall",
      "espnfan5377878197": "Braden",
      "espn94965735": "Trevor Milligan"
    };
    const managerFor = (team: any) => {
      const raw = team.ownerName?.trim() || "";
      return managerNameAliases[raw.toLowerCase()] || raw || "Manager name unavailable";
    };
    const add = (id: string, title: string, team: any, detail: string, category: "annual" | "weekly" | "fun" = "annual", week?: number) => {
      awards.push({ id, year, category, title, recipient: managerFor(team), managerId: managerIdFor(team), week, teamName: team.name, detail, source: "ESPN season and matchup data" });
      const key = managerIdFor(team);
      const row = managerMap.get(key) || { id: key, name: managerFor(team), teamNames: new Set<string>(), teamNameSeasons: new Map<string, Set<number>>(), seasonRecords: [], awards: [], championships: 0, wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, seasons: new Set<number>() };
      if (managerFor(team) !== "Manager name unavailable") row.name = managerFor(team);
      row.teamNames.add(team.name);
      const awardNameSeasons = row.teamNameSeasons.get(team.name) || new Set<number>(); awardNameSeasons.add(year); row.teamNameSeasons.set(team.name, awardNameSeasons);
      row.awards.push({ year, title, category, week, detail });
      if (title === "League Champion") row.championships++;
      managerMap.set(key, row);
    };
    for (const team of teams) {
      const key = managerIdFor(team);
      const row = managerMap.get(key) || { id: key, name: managerFor(team), teamNames: new Set<string>(), teamNameSeasons: new Map<string, Set<number>>(), seasonRecords: [], awards: [], championships: 0, wins: 0, losses: 0, ties: 0, pointsFor: 0, pointsAgainst: 0, seasons: new Set<number>() };
      if (managerFor(team) !== "Manager name unavailable") row.name = managerFor(team);
      row.teamNames.add(team.name);
      const nameSeasons = row.teamNameSeasons.get(team.name) || new Set<number>(); nameSeasons.add(year); row.teamNameSeasons.set(team.name, nameSeasons);
      row.seasonRecords.push({ year, completed: year < currentYear || (teams.length > 0 && teams.every((t: any) => t.finalRank !== undefined && t.finalRank !== null && Number.isFinite(Number(t.finalRank))) && (season.matchups || []).every((g: any) => g.winner !== "PENDING")), teamName: team.name, wins: team.wins, losses: team.losses, ties: team.ties, pointsFor: team.pointsFor, pointsAgainst: team.pointsAgainst, finalRank: team.finalRank ?? null, playoffSeed: team.playoffSeed ?? null });
      row.wins += team.wins; row.losses += team.losses; row.ties += team.ties;
      row.pointsFor += team.pointsFor; row.pointsAgainst += team.pointsAgainst; row.seasons.add(year);
      managerMap.set(key, row);
    }

    const seasonFinalized = year < currentYear || (teams.length > 0 && teams.every((t: any) => t.finalRank !== undefined && t.finalRank !== null && Number.isFinite(Number(t.finalRank))) && (season.matchups || []).every((g: any) => g.winner !== "PENDING"));
    if (seasonFinalized && teams.length && teams.some((t: any) => t.wins + t.losses + t.ties > 0 || t.pointsFor > 0)) {
      const winScores = normalize(teams.map((t: any) => pct(t)));
      const pointScores = normalize(teams.map((t: any) => t.pointsFor));
      const diffScores = normalize(teams.map((t: any) => t.pointsFor - t.pointsAgainst));
      const mvpScores = teams.map((_: any, i: number) => winScores[i] * 0.45 + pointScores[i] * 0.45 + diffScores[i] * 0.10);
      const mvp = teams[mvpScores.indexOf(Math.max(...mvpScores))];
      add(`annual-${year}-mvp`, "League MVP", mvp, `Best all-around regular-season profile: 45% winning percentage, 45% points scored, 10% point differential. Composite score ${mvpScores[teams.indexOf(mvp)].toFixed(1)}.`);
      const regular = [...teams].sort((a: any, b: any) => pct(b) - pct(a) || b.wins - a.wins || b.pointsFor - a.pointsFor)[0];
      add(`annual-${year}-regular`, "Regular Season Champion", regular, `Best regular-season winning percentage; tiebreakers are wins, then points scored. Record ${regular.wins}-${regular.losses}-${regular.ties}.`);
      const breakoutCandidates = teams.map((team: any) => {
        const history = managerMap.get(managerIdFor(team));
        const prior = history?.seasonRecords?.find((record: any) => record.year === year - 1);
        if (!prior) return null;
        const oldPct = (prior.wins + prior.ties * 0.5) / Math.max(1, prior.wins + prior.losses + prior.ties);
        return { team, improvement: pct(team) - oldPct, oldPct, newPct: pct(team) };
      }).filter(Boolean).sort((a: any, b: any) => b.improvement - a.improvement)[0] as any;
      if (breakoutCandidates && breakoutCandidates.improvement > 0)
        add(`annual-${year}-breakout`, "Biggest Breakout Season", breakoutCandidates.team,
          `Winning percentage improved from ${(breakoutCandidates.oldPct * 100).toFixed(1)}% in ${year - 1} to ${(breakoutCandidates.newPct * 100).toFixed(1)}% in ${year}.`);

      const scorer = [...teams].sort((a: any, b: any) => b.pointsFor - a.pointsFor)[0];
      add(`annual-${year}-points`, "Most Points Scored", scorer, `${scorer.pointsFor.toFixed(1)} regular-season points scored.`);
      const champion = teams.find((t: any) => Number(t.finalRank) === 1);
      if (champion) add(`annual-${year}-champion`, "League Champion", champion, "ESPN finalRank identifies this team as the season champion.");
      const bestRecord = [...teams].sort((a: any, b: any) => b.wins - a.wins || pct(b) - pct(a) || b.pointsFor - a.pointsFor)[0];
      add(`annual-${year}-best-record`, "Best Regular-Season Record", bestRecord, `Record ${bestRecord.wins}-${bestRecord.losses}-${bestRecord.ties}; tiebreakers are winning percentage, then points scored.`);
    }

    const teamById = new Map(teams.map((t: any) => [Number(t.id), t]));
    const weeks = new Map<number, any[]>();
    const weeklyStats = new Map<number, { scores: number[]; wins: number; losses: number; expectedWins: number }>();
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
      const orderedScores = performances.map(p => p.score).sort((a, b) => a - b);
      const median = orderedScores.length % 2
        ? orderedScores[Math.floor(orderedScores.length / 2)]
        : (orderedScores[orderedScores.length / 2 - 1] + orderedScores[orderedScores.length / 2]) / 2;
      for (const p of performances) {
        const id = Number(p.team.id);
        const row = weeklyStats.get(id) || { scores: [], wins: 0, losses: 0, expectedWins: 0 };
        row.scores.push(p.score);
        if (p.won) row.wins++; else row.losses++;
        if (p.score > median) row.expectedWins++;
        weeklyStats.set(id, row);
      }
      const high = [...performances].sort((a, b) => b.score - a.score)[0];
      const low = [...performances].sort((a, b) => a.score - b.score)[0];
      const blowout = [...performances].sort((a, b) => b.margin - a.margin)[0];
      const heartbreak = performances.filter(p => !p.won && p.margin < 0).sort((a, b) => b.margin - a.margin)[0];
      const lucky = performances.filter(p => p.won).sort((a, b) => a.score - b.score)[0];
      if (high) add(`weekly-${year}-${week}-team`, "Team of the Week", high.team, `${high.score.toFixed(1)} points scored.`, "weekly", week);
      if (low) add(`weekly-${year}-${week}-disaster`, "Disaster of the Week", low.team, `${low.score.toFixed(1)} points scored, the lowest completed team score that week.`, "weekly", week);
      if (blowout && blowout.margin > 0) add(`weekly-${year}-${week}-beatdown`, "Beatdown of the Week", blowout.team, `Won by ${blowout.margin.toFixed(1)} points over ${blowout.opponent.name}.`, "weekly", week);
      if (heartbreak) add(`weekly-${year}-${week}-heartbreaker`, "Heartbreaker", heartbreak.team, `Lost by just ${Math.abs(heartbreak.margin).toFixed(1)} points to ${heartbreak.opponent.name}.`, "weekly", week);
      if (lucky) add("weekly-" + year + "-" + week + "-lucky", "Lucky Duck of the Week", lucky.team, "Won with " + lucky.score.toFixed(1) + " points, the lowest winning score that week.", "weekly", week);
    }

    const unluckiest = teams.map((team: any) => ({ team, stats: weeklyStats.get(Number(team.id)) }))
      .filter((x: any) => x.stats && x.stats.scores.length >= 4)
      .map((x: any) => ({ ...x, gap: x.stats.expectedWins - x.stats.wins }))
      .sort((a: any, b: any) => b.gap - a.gap)[0];
    if (unluckiest && unluckiest.gap > 0)
      add("fun-" + year + "-unluckiest", "Unluckiest Manager", unluckiest.team,
        unluckiest.gap.toFixed(1) + " more expected wins than actual wins, using weekly league median scoring as the benchmark.", "fun");

    const weeklyRows = [...weeks.entries()].sort((a, b) => a[0] - b[0]);
    const collapse = teams.map((team: any) => {
      const results = weeklyRows.flatMap(([week, games]) => {
        const found = games.find((g: any) => Number(g.h.id) === Number(team.id) || Number(g.a.id) === Number(team.id));
        if (!found) return [];
        const home = Number(found.h.id) === Number(team.id);
        const win = found.game.winner === (home ? "HOME" : "AWAY");
        return [{ week, win }];
      });
      const split = Math.floor(results.length / 2);
      if (results.length < 6 || split < 2 || results.length - split < 2) return null;
      const early = results.slice(0, split), late = results.slice(split);
      const earlyPct = early.filter(r => r.win).length / early.length;
      const latePct = late.filter(r => r.win).length / late.length;
      return { team, drop: earlyPct - latePct, earlyPct, latePct };
    }).filter(Boolean).sort((a: any, b: any) => b.drop - a.drop)[0] as any;
    if (collapse && collapse.drop >= 0.25)
      add("fun-" + year + "-choke", "Choke Artist", collapse.team,
        "Winning percentage fell from " + (collapse.earlyPct * 100).toFixed(0) + "% in the first half to " + (collapse.latePct * 100).toFixed(0) + "% in the second half.", "fun");

    const rankedByRecord = [...teams].sort((a: any, b: any) => pct(b) - pct(a) || b.pointsFor - a.pointsFor);
    const eliteCount = Math.max(1, Math.ceil(rankedByRecord.length / 4));
    const eliteIds = new Set(rankedByRecord.slice(0, eliteCount).map((t: any) => Number(t.id)));
    const giantWins = new Map<number, number>();
    for (const games of weeks.values()) for (const { game, h, a } of games) {
      if (eliteIds.has(Number(a.id)) && game.winner === "HOME") giantWins.set(Number(h.id), (giantWins.get(Number(h.id)) || 0) + 1);
      if (eliteIds.has(Number(h.id)) && game.winner === "AWAY") giantWins.set(Number(a.id), (giantWins.get(Number(a.id)) || 0) + 1);
    }
    const giant = [...giantWins.entries()].sort((a, b) => b[1] - a[1])[0];
    const giantTeam = giant ? teams.find((t: any) => Number(t.id) === giant[0]) : null;
    if (giantTeam && giant[1] > 0)
      add("fun-" + year + "-giant-killer", "Giant Killer", giantTeam,
        giant[1] + " wins against teams in the season's top quarter by winning percentage.", "fun");

    if (teams.length && teams.every((t: any) => Number.isFinite(Number(t.finalRank)))) {
      const basement = [...teams].sort((a: any, b: any) => Number(b.finalRank) - Number(a.finalRank))[0];
      add("fun-" + year + "-basement", "Basement Dweller", basement,
        "Finished " + basement.finalRank + " in the final ESPN standings.", "fun");
    }
  }

  const trophyCase = [...managerMap.values()].map(m => ({
    id: m.id, name: m.name, teamNames: [...m.teamNames], teamNameHistory: [...m.teamNameSeasons.entries()].map(([name, seasons]) => ({ name, seasons: [...seasons].sort((a: number, b: number) => a - b) })), seasonRecords: m.seasonRecords.sort((a: any, b: any) => a.year - b.year), awards: m.awards,
    championships: m.championships, wins: m.wins, losses: m.losses, ties: m.ties,
    pointsFor: Number(m.pointsFor.toFixed(1)), pointsAgainst: Number(m.pointsAgainst.toFixed(1)),
    seasons: [...m.seasons].sort((a: number, b: number) => a - b),
    completedSeasons: m.seasonRecords.filter((s: any) => s.completed).length,
    winPct: (m.wins + m.ties * 0.5) / Math.max(1, m.wins + m.losses + m.ties),
    // A seed alone is not proof of a playoff appearance. The current importer
    // does not yet identify verified postseason participation, so award no HOF credit.
    playoffAppearances: 0,
    playoffAppearancesVerified: false
  })).map((m: any) => {
    const pct = m.winPct;
    const winPctPoints = pct < 0.45 ? 0 : pct < 0.48 ? 5 : pct < 0.50 ? 10 : pct < 0.525 ? 15 : pct < 0.55 ? 20 : pct < 0.60 ? 25 : 30;
    const championshipsPoints = Math.min(20, m.championships * 10);
    const mvpCount = m.awards.filter((a: any) => a.category === "annual" && a.title === "League MVP").length;
    const mvpPoints = Math.min(15, mvpCount * 7.5);
    const longevityPoints = Math.min(10, m.completedSeasons * 1.25);
    const majorAnnualCount = m.awards.filter((a: any) => a.category === "annual" && a.title !== "League MVP" && a.title !== "League Champion").length;
    const annualPoints = Math.min(10, majorAnnualCount * 2);
    const playoffPoints = Math.min(15, m.playoffAppearances * 3);
    const hofScore = Math.round((winPctPoints + championshipsPoints + mvpPoints + longevityPoints + annualPoints + playoffPoints) * 10) / 10;
    const hasMajorAccomplishment = m.championships >= 1 || mvpCount >= 1 || majorAnnualCount >= 3;
    const hofEligible = m.completedSeasons >= 8 && pct >= 0.525 && hofScore >= 75 && hasMajorAccomplishment;
    return { ...m, hofScore, hofEligible, hofBreakdown: { winPctPoints, championshipsPoints, mvpPoints, longevityPoints, annualPoints, playoffPoints, mvpCount, majorAnnualCount } };
  }).sort((a, b) => b.championships - a.championships || b.awards.length - a.awards.length || b.wins - a.wins);

  return NextResponse.json({ leagueId, coverage, seasonsLoaded: loaded.filter(x => x.status === "ok" && x.year !== 2024).length, awards, trophyCase });
}
