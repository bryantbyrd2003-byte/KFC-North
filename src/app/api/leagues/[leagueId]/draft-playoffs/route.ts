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
            return manager
              ? { ...pick, managerName: manager, ...(playerName ? { playerName, playerResolved: true, playerSource: "in_person_draft_board_photo" } : {}) }
              : pick;
          });
        }
      }

      const overallNumbers = picks.map(pick => pick.overallPickNumber).filter(n => Number.isInteger(n) && n > 0);
      const maxOverallPick = overallNumbers.length ? Math.max(...overallNumbers) : 0;
      const overallCounts = new Map<number, number>();
      overallNumbers.forEach(n => overallCounts.set(n, (overallCounts.get(n) || 0) + 1));
      const duplicateOverallPicks = [...overallCounts.entries()].filter(([, count]) => count > 1).map(([pick]) => pick).sort((a, b) => a - b);
      const missingOverallPicks = Array.from({ length: maxOverallPick }, (_, index) => index + 1).filter(n => !overallCounts.has(n));
      const observedRounds = picks.map(pick => pick.round).filter(n => Number.isInteger(n) && n > 0);
      const maxRound = observedRounds.length ? Math.max(...observedRounds) : 0;
      const rounds = Array.from({ length: maxRound }, (_, index) => index + 1);
      const roundCounts = rounds.map(round => ({ round, picks: picks.filter(pick => pick.round === round).length }));
      const incompleteRounds = roundCounts.filter(item => item.picks !== season.teams.length);
      const missingManagerPicks = picks.filter(pick => !pick.managerName || pick.managerName === "Manager unavailable").length;
      const unresolvedPlayerPicks = picks.filter(pick => !pick.playerResolved).length;
      const expectedPickCount = season.teams.length * rounds.length;
      const boardSelections = year === 2026 && leagueId === 91558362
        ? MANUAL_DRAFT_2026.reduce((total, entry) => total + entry.players.length, 0)
        : null;
      const boardSelectionsApplied = year === 2026 && leagueId === 91558362
        ? picks.filter(pick => pick.playerSource === "in_person_draft_board_photo").length
        : null;
      const integrityIssues = [
        ...(picks.length !== expectedPickCount ? [`Expected ${expectedPickCount} picks from ${season.teams.length} teams × ${rounds.length} rounds; found ${picks.length}.`] : []),
        ...(missingOverallPicks.length ? [`Missing overall pick numbers: ${missingOverallPicks.join(", ")}.`] : []),
        ...(duplicateOverallPicks.length ? [`Duplicate overall pick numbers: ${duplicateOverallPicks.join(", ")}.`] : []),
        ...(incompleteRounds.length ? [`Round pick counts differ from the ${season.teams.length}-team league: ${incompleteRounds.map(item => `round ${item.round} (${item.picks})`).join(", ")}.`] : []),
        ...(missingManagerPicks ? [`${missingManagerPicks} picks have no resolved manager assignment.`] : []),
        ...(unresolvedPlayerPicks ? [`${unresolvedPlayerPicks} player names are unresolved.`] : []),
        ...(boardSelections !== null && boardSelectionsApplied !== boardSelections ? [`In-person board has ${boardSelections} selections but only ${boardSelectionsApplied} were mapped onto ESPN picks.`] : [])
      ];
      const draftIntegrity = {
        status: integrityIssues.length ? "needs_review" : "complete",
        teamCount: season.teams.length,
        roundCount: rounds.length,
        expectedPickCount,
        actualPickCount: picks.length,
        missingOverallPicks,
        duplicateOverallPicks,
        roundCounts,
        incompleteRounds,
        missingManagerPicks,
        unresolvedPlayerPicks,
        boardSelections,
        boardSelectionsApplied,
        issues: integrityIssues
      };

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
          unresolvedPlayerCount: picks.filter(pick => !pick.playerResolved).length, integrity: draftIntegrity, picks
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
