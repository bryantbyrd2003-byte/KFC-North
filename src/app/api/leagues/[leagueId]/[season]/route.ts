import { NextResponse } from "next/server";
import { getLeagueSeason } from "@/lib/espn";
import { calculatePowerRankings } from "@/lib/rankings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ leagueId: string; season: string }> }) {
  const { leagueId: rawLeagueId, season: rawSeason } = await context.params;
  const leagueId = Number(rawLeagueId);
  const season = Number(rawSeason);
  const requestedWeek = Number(new URL(_request.url).searchParams.get("week") || 0);
  const scoringPeriodId = Number.isInteger(requestedWeek) && requestedWeek >= 1 && requestedWeek <= 18 ? requestedWeek : undefined;
  if (!/^\d+$/.test(rawLeagueId) || !Number.isSafeInteger(leagueId) || leagueId <= 0)
    return NextResponse.json({ error: "A valid numeric ESPN league ID is required." }, { status: 400 });
  try {
    const league = await getLeagueSeason(leagueId, season, leagueId === 91558362 ? "KFC North" : "Fantasy League", scoringPeriodId);
    const rankings = league.status === "ok" ? calculatePowerRankings(league.teams) : [];
    return NextResponse.json({ ...league, rankings }, { status: league.status === "ok" ? 200 : 502 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unexpected error" }, { status: 400 });
  }
}
