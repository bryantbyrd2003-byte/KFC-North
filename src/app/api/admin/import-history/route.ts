import { NextResponse } from "next/server";
import { createClient as createUserClient } from "@/lib/supabase/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { canonicalManagerIds, getLeagueSeason } from "@/lib/espn";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const userClient = await createUserClient();
    const { data: { user }, error: authError } = await userClient.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Sign in before importing league history." }, { status: 401 });

    const leagueId = 91558362;
    const { data: league, error: leagueError } = await userClient
      .from("leagues").select("id,name").eq("espn_league_id", leagueId).single();
    if (leagueError || !league) return NextResponse.json({ error: "KFC North is not registered in this database." }, { status: 404 });

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!url || !secret) return NextResponse.json({ error: "Server-side SUPABASE_SECRET_KEY is missing. Add it to Netlify environment variables; never expose it in browser code." }, { status: 503 });
    const admin = createAdminClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } });

    // Check the authenticated user's membership with the server-only client.
    // The normal user's SELECT policy may hide their own league_members row,
    // which otherwise produces a false "Commissioner permission is required."
    const { data: membership, error: memberError } = await admin
      .from("league_members").select("role").eq("league_id", league.id).eq("user_id", user.id).maybeSingle();
    if (memberError) {
      console.error("[KFC import] Commissioner membership lookup failed:", memberError);
      return NextResponse.json({ error: "The server could not verify your commissioner membership.", diagnostic: memberError.message }, { status: 500 });
    }
    if (!membership) {
      console.error("[KFC import] No league_members row for authenticated user", { leagueId: league.id, userId: user.id });
      return NextResponse.json({ error: "No commissioner membership was found for the signed-in account in the KFC North league record.", diagnostic: "membership_row_not_found" }, { status: 403 });
    }
    if (!["owner", "commissioner"].includes(membership.role)) {
      console.error("[KFC import] Signed-in user has non-commissioner role", { role: membership.role });
      return NextResponse.json({ error: "Your KFC North membership exists, but its role is not commissioner.", diagnostic: "role_not_commissioner" }, { status: 403 });
    }

    const years = Array.from({ length: 8 }, (_, i) => 2019 + i);
    const loaded = await Promise.all(years.map(async year => ({ year, season: await getLeagueSeason(leagueId, year, "KFC North") })));
    const canonicalIds = canonicalManagerIds(loaded.filter(entry => entry.year !== 2024 && entry.season.status === "ok").map(entry => entry.season));
    const report: Array<{year:number;status:string;teams:number;matchups:number;warning?:string}> = [];
    for (const { year, season } of loaded) {
      if (season.status !== "ok") {
        report.push({ year, status: season.status, teams: 0, matchups: 0, warning: season.warnings.join(" ") });
        continue;
      }
      const { error: seasonError } = await admin.from("seasons").upsert({
        league_id: league.id, year, league_name: season.name, import_status: "imported",
        imported_at: new Date().toISOString(), raw_payload: { fetched_at: season.fetchedAt, warnings: season.warnings }
      }, { onConflict: "league_id,year" });
      if (seasonError) throw new Error(`Season ${year}: ${seasonError.message}`);

      const managerRows = new Map<string,{league_id:number;id:string;display_name:string}>();
      const teamRows = season.teams.map(team => {
        const rawManagerId = team.ownerIds?.[0] || null;
        const managerId = rawManagerId ? (canonicalIds.get(rawManagerId) || rawManagerId) : null;
        if (managerId) managerRows.set(managerId, { league_id: league.id, id: managerId, display_name: team.ownerName || managerId });
        return {
          league_id: league.id, season_year: year, espn_team_id: team.id, manager_id: managerId,
          team_name: team.name, wins: team.wins, losses: team.losses, ties: team.ties,
          points_for: team.pointsFor, points_against: team.pointsAgainst,
          playoff_seed: team.playoffSeed ?? null, final_rank: team.finalRank ?? null
        };
      });
      if (managerRows.size) {
        const { error } = await admin.from("managers").upsert([...managerRows.values()], { onConflict: "league_id,id" });
        if (error) throw new Error(`Managers ${year}: ${error.message}`);
      }
      if (teamRows.length) {
        const { error } = await admin.from("teams").upsert(teamRows, { onConflict: "league_id,season_year,espn_team_id" });
        if (error) throw new Error(`Teams ${year}: ${error.message}`);
      }
      const matchupRows = season.matchups.filter(m => m.homeTeamId > 0 && m.awayTeamId > 0).map(m => ({
        league_id: league.id, season_year: year, espn_matchup_id: String(m.id),
        matchup_week: m.week, home_team_id: m.homeTeamId, away_team_id: m.awayTeamId,
        home_score: m.homeScore, away_score: m.awayScore, playoff_tier: m.playoffTierType ?? null
      }));
      if (matchupRows.length) {
        const { error } = await admin.from("matchups").upsert(matchupRows, { onConflict: "league_id,season_year,espn_matchup_id" });
        if (error) throw new Error(`Matchups ${year}: ${error.message}`);
      }
      report.push({ year, status: "imported", teams: teamRows.length, matchups: matchupRows.length });
    }
    return NextResponse.json({ success: true, league: "KFC North", report });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Historical import failed." }, { status: 500 });
  }
}
