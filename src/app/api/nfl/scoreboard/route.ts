import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const dates = url.searchParams.get("dates");
  const params = new URLSearchParams({ limit: "100" });
  if (dates && /^\d{8}(?:-\d{8})?$/.test(dates)) params.set("dates", dates);
  try {
    const upstream = await fetch(
      "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?" + params.toString(),
      { cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(12000) }
    );
    if (!upstream.ok) {
      return NextResponse.json({ error: "NFL scoreboard provider returned HTTP " + upstream.status }, { status: 502 });
    }
    const raw: any = await upstream.json();
    const events = (raw.events || []).map((event: any) => {
      const competition = event.competitions?.[0];
      const competitors = competition?.competitors || [];
      const home = competitors.find((team: any) => team.homeAway === "home");
      const away = competitors.find((team: any) => team.homeAway === "away");
      const status = competition?.status || event.status || {};
      const state = status.type?.state || "pre";
      return {
        id: String(event.id),
        name: event.name || "",
        shortName: event.shortName || "",
        date: event.date || null,
        venue: competition?.venue?.fullName || null,
        broadcast: competition?.broadcasts?.[0]?.names?.[0] || null,
        status: status.type?.description || status.type?.detail || "Scheduled",
        statusState: state,
        period: status.period || null,
        clock: status.displayClock || null,
        completed: Boolean(status.type?.completed),
        home: home ? {
          id: String(home.team?.id || ""),
          name: home.team?.displayName || home.team?.name || "Home",
          abbreviation: home.team?.abbreviation || "",
          logo: home.team?.logo || null,
          score: home.score == null ? null : Number(home.score),
          record: home.records?.[0]?.summary || null,
          winner: Boolean(home.winner)
        } : null,
        away: away ? {
          id: String(away.team?.id || ""),
          name: away.team?.displayName || away.team?.name || "Away",
          abbreviation: away.team?.abbreviation || "",
          logo: away.team?.logo || null,
          score: away.score == null ? null : Number(away.score),
          record: away.records?.[0]?.summary || null,
          winner: Boolean(away.winner)
        } : null
      };
    }).filter((game: any) => game.home && game.away);
    return NextResponse.json({
      events,
      season: raw.leagues?.[0]?.season?.year || new Date().getFullYear(),
      week: raw.week?.number || null,
      fetchedAt: new Date().toISOString(),
      source: "ESPN NFL scoreboard"
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Unable to load NFL scoreboard."
    }, { status: 502 });
  }
}
