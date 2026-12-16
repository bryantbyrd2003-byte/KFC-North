import { NextResponse } from "next/server";
import { getLeagueSeason } from "@/lib/espn";
import { MANUAL_DRAFT_2026 } from "@/lib/manualDraft2026";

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
      if (season.status !== "ok") return { year, status: season.status, warning: season.warnings[0] || "", draft: null, playoff: null };
      const teamById = new Map(season.teams.map(team => [team.id, team]));
      let picks = season.draft.picks.map(pick => ({
        ...pick,
        teamName: teamById.get(pick.teamId)?.name || `Team ${pick.teamId}`,
        managerName: teamById.get(pick.teamId)?.ownerName || "Manager unavailable"
      }));

      // The 2026 draft was conducted in person. The league-provided board photo
      // is authoritative for player-by-manager-by-round; ESPN's already-checked
      // pick sequence supplies the team IDs for each draft slot.
      if (year === 2026 && leagueId === 91558362) {
        const roundOneTeamIds = season.draft.picks
          .filter(pick => pick.round === 1)
          .sort((a, b) => a.overallPickNumber - b.overallPickNumber)
          .map(pick => pick.teamId);
        if (roundOneTeamIds.length === MANUAL_DRAFT_2026.length) {
          const managerByTeamId = new Map<number, string>(
            MANUAL_DRAFT_2026.map((entry, index) => [roundOneTeamIds[index], entry.manager])
          );
          const playerByManagerRound = new Map<string, string>();
          for (const entry of MANUAL_DRAFT_2026) {
            entry.players.forEach((player, index) => {
              if (player) playerByManagerRound.set(`${entry.manager}:${index + 1}`, player);
            });
          }
          picks = picks.map(pick => {
            const manager = managerByTeamId.get(pick.teamId);
            const playerName = manager ? playerByManagerRound.get(`${manager}:${pick.round}`) : undefined;
            return playerName
              ? { ...pick, playerName, playerResolved: true, playerSource: "in_person_draft_board_photo" }
              : pick;
          });
        }
      }

      const postseason = season.matchups.filter(game => {
        const tier = (game.playoffTierType || "").toUpperCase();
        return tier !== "" && tier !== "NONE" && tier !== "0";
      }).map(game => {
        const home = teamById.get(game.homeTeamId);
        const away = teamById.get(game.awayTeamId);
        const winnerId = game.winner === "HOME" ? game.homeTeamId : game.winner === "AWAY" ? game.awayTeamId : null;
        return {
          id: game.id, week: game.week, tier: game.playoffTierType || "POSTSEASON",
          homeTeamId: game.homeTeamId, awayTeamId: game.awayTeamId,
          homeTeam: home?.name || `Team ${game.homeTeamId}`,
          awayTeam: away ? away.name : game.awayTeamId ? `Team ${game.awayTeamId}` : "Bye",
          homeSeed: home?.playoffSeed ?? null, awaySeed: away?.playoffSeed ?? null,
          homeScore: game.homeScore, awayScore: game.awayScore, winner: game.winner,
          winnerTeam: winnerId ? teamById.get(winnerId)?.name || `Team ${winnerId}` : null,
          status: game.winner === "PENDING" ? "pending" : "complete"
        };
      }).sort((a,b) => a.week-b.week || a.id-b.id);
      const playoffTeams = [...new Set(postseason.flatMap(game => [game.homeTeamId, game.awayTeamId]).filter(Boolean))];
      return {
        year, status: "ok",
        // The league has confirmed that its own 2024 records were not retained.
        // ESPN-imported data, if present, is still shown but clearly marked as
        // an external reconstruction rather than the league's saved record.
        archiveRecordStatus: year === 2024 ? "league_records_missing" : "espn_import",
        warning: year === 2024
          ? "2024 league-owned draft records were not saved. Any picks shown are ESPN-imported only and have not been independently corroborated."
          : "",
        draft: {
          drafted: season.draft.drafted, inProgress: season.draft.inProgress,
          completeDate: season.draft.completeDate || null, pickCount: picks.length,
          resolvedPlayerCount: picks.filter(pick => pick.playerResolved).length,
          playerSource: year === 2026 && leagueId === 91558362 ? "in_person_draft_board_photo" : "espn_player_id_lookup",
          unresolvedPlayerCount: picks.filter(pick => !pick.playerResolved).length, picks
        },
        playoff: {
          matchupCount: postseason.length, completedMatchups: postseason.filter(game => game.status === "complete").length,
          verifiedTeamCount: playoffTeams.length, matchups: postseason,
          note: postseason.length ? "Teams are counted as playoff participants only when ESPN places them in a matchup with a non-NONE playoff tier. Bracket advancement and champion labels are not inferred from regular-season seeds." : "No postseason matchups were returned by ESPN for this season."
        }
      };
    } catch (error) {
      return { year, status: "upstream_error", warning: error instanceof Error ? error.message : "Request failed", draft: null, playoff: null };
    }
  }));
  return NextResponse.json({
    leagueId,
    seasonsLoaded: results.filter(result => result.status === "ok").length,
    coverage: results.map(({ year, status, warning }) => ({ year, status, warning })),
    seasons: results
  });
}
