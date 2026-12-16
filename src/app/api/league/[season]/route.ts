import { NextResponse } from "next/server";
import { getLeagueSeason } from "@/lib/espn";
import { calculatePowerRankings } from "@/lib/rankings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Backward-compatible KFC North pilot endpoint.
// New integrations should use /api/leagues/{leagueId}/{season}.
export async function GET(_request: Request, context: { params: Promise<{ season: string }> }) {
  const { season: raw } = await context.params;
  const season = Number(raw);
  const leagueId = Number(process.env.ESPN_LEAGUE_ID || "91558362");
  try {
    const league = await getLeagueSeason(leagueId, season, "KFC North");
    const rankings = league.status === "ok" ? calculatePowerRankings(league.teams) : [];
    return NextResponse.json({ ...league, rankings }, { status: league.status === "ok" ? 200 : 502 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unexpected error" }, { status: 400 });
  }
}
