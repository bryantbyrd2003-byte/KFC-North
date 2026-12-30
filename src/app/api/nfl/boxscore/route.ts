import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const eventId = new URL(request.url).searchParams.get("eventId") || "";
  if (!/^\d{5,12}$/.test(eventId)) return NextResponse.json({ error: "A valid ESPN event ID is required." }, { status: 400 });
  try {
    const upstream = await fetch("https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary?event=" + encodeURIComponent(eventId), {
      cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12000)
    });
    if (!upstream.ok) return NextResponse.json({ error: "ESPN game summary returned HTTP " + upstream.status }, { status: 502 });
    const raw: any = await upstream.json();
    const competitors = raw.header?.competitions?.[0]?.competitors || [];
    const teams = competitors.map((competitor: any) => {
      const teamId = String(competitor.team?.id || "");
      const boxTeam = (raw.boxscore?.teams || []).find((team: any) => String(team.team?.id) === teamId);
      const linescores = (competitor.linescores || []).map((line: any, index: number) => ({ period: Number(line.period || index + 1), value: Number(line.value ?? 0) }));
      const statistics = (boxTeam?.statistics || []).map((stat: any) => ({ label: String(stat.label || stat.name || "Stat"), displayValue: String(stat.displayValue ?? stat.value ?? "—") }));
      return { id: teamId, name: competitor.team?.displayName || competitor.team?.name || "Team", linescores, statistics };
    });
    const players = (raw.boxscore?.players || []).map((team: any) => ({
      teamId: String(team.team?.id || ""),
      teamName: team.team?.displayName || team.team?.name || "Team",
      groups: (team.statistics || []).map((group: any) => ({
        name: String(group.name || group.text || "Players"),
        players: (group.athletes || []).map((athlete: any) => ({
          name: String(athlete.athlete?.displayName || athlete.athlete?.fullName || "Player"),
          position: String(athlete.athlete?.position?.abbreviation || ""),
          stats: (athlete.stats || []).map((value: any, index: number) => ({ label: String(group.labels?.[index] || group.names?.[index] || "Stat"), value: String(value) }))
        }))
      }))
    }));
    return NextResponse.json({ teams, players, fetchedAt: new Date().toISOString(), source: "ESPN NFL game summary" }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load NFL game summary." }, { status: 502 });
  }
}
