import type { EspnTeam } from "./espn";

export type RankedTeam = EspnTeam & { score: number; rank: number; explanation: string };

function minMax(values: number[]) {
  const min = Math.min(...values), max = Math.max(...values);
  return values.map(v => max === min ? 50 : ((v - min) / (max - min)) * 100);
}

// Transparent first-pass model. Weights are intentionally centralized for later tuning.
export function calculatePowerRankings(teams: EspnTeam[]): RankedTeam[] {
  if (!teams.length) return [];
  const winPct = teams.map(t => (t.wins + t.losses + t.ties) ? (t.wins + t.ties * .5) / (t.wins + t.losses + t.ties) : 0);
  const points = minMax(teams.map(t => t.pointsFor));
  const defense = minMax(teams.map(t => -t.pointsAgainst));
  const score = teams.map((t, i) => ({
    team: t,
    score: winPct[i] * 35 + points[i] * .30 + defense[i] * .10 + (t.wins + t.ties * .5) * 2.5
  })).sort((a, b) => b.score - a.score);

  return score.map(({ team, score }, i) => ({
    ...team, score: Math.round(score * 10) / 10, rank: i + 1,
    explanation: `Record ${team.wins}-${team.losses}${team.ties ? `-${team.ties}` : ""}; ${team.pointsFor.toFixed(1)} points scored and ${team.pointsAgainst.toFixed(1)} allowed.`
  }));
}
