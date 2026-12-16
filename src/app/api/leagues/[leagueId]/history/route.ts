import { NextResponse } from "next/server";
import { getLeagueSeason } from "@/lib/espn";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ leagueId: string }> }) {
  const { leagueId: rawLeagueId } = await context.params;
  const leagueId = Number(rawLeagueId);
  if (!/^\\d+$/.test(rawLeagueId) || !Number.isSafeInteger(leagueId) || leagueId <= 0) {
    return NextResponse.json({ error: "A valid numeric ESPN league ID is required." }, { status: 400 });
  }

  const years = Array.from({ length: 8 }, (_, index) => 2019 + index);
  const results = [];
  // Keep requests sequential to reduce the chance of ESPN rate-limiting the archive import.
  for (const year of years) {
    try {
      const season = await getLeagueSeason(leagueId, year, leagueId === 91558362 ? "KFC North" : "Fantasy League");
      results.push({
        year,
        status: season.status,
        name: season.name,
        fetchedAt: season.fetchedAt,
        endpoint: season.endpoint,
        teamCount: season.teams.length,
        matchupCount: season.matchups.length,
        teams: season.teams,
        matchups: season.matchups,
        warnings: season.warnings
      });
    } catch (error) {
      results.push({
        year,
        status: "upstream_error",
        name: "Fantasy League",
        teamCount: 0,
        matchupCount: 0,
        teams: [],
        matchups: [],
        warnings: [error instanceof Error ? error.message : "Unexpected import error"]
      });
    }
  }

  const available = results.filter(item => item.status === "ok").length;
  return NextResponse.json({
    leagueId,
    range: { from: 2019, through: 2026 },
    importedAt: new Date().toISOString(),
    availableSeasons: available,
    totalSeasons: years.length,
    seasons: results
  });
}
