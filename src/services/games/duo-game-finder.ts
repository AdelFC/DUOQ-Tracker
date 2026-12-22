/**
 * Recherche des parties ranked solo/duo jouées ensemble par un duo.
 */

import type { MatchInfo, MatchParticipant, RiotApiService } from '../riot/riot-api.service.js'
import { isWithinWindow, type ChallengeWindow } from './challenge-window.js'
import type { DuoPlayers } from './duo-players.js'

export const RANKED_SOLO_QUEUE_ID = 420

export interface DuoGame {
  match: MatchInfo
  noob: MatchParticipant
  carry: MatchParticipant
}

export function findCommonMatchIds(noobMatchIds: string[], carryMatchIds: string[]): string[] {
  const carryMatchIdSet = new Set(carryMatchIds)
  return noobMatchIds.filter((matchId) => carryMatchIdSet.has(matchId))
}

/**
 * Charge les parties éligibles parmi les match IDs donnés
 * @returns Les parties dans l'ordre chronologique, requis pour le calcul des streaks
 */
export async function loadDuoGames(
  riotService: RiotApiService,
  players: DuoPlayers,
  matchIds: string[],
  window: ChallengeWindow
): Promise<DuoGame[]> {
  const games: DuoGame[] = []

  for (const matchId of matchIds) {
    const match = await riotService.getMatchDetails(matchId)
    const game = toDuoGame(match, players)
    if (game && isEligible(match, window)) games.push(game)
  }

  return games.sort((a, b) => a.match.gameCreation - b.match.gameCreation)
}

function isEligible(match: MatchInfo, window: ChallengeWindow): boolean {
  return (
    match.queueId === RANKED_SOLO_QUEUE_ID && isWithinWindow(new Date(match.gameCreation), window)
  )
}

function toDuoGame(match: MatchInfo, { noob, carry }: DuoPlayers): DuoGame | null {
  const noobData = match.participants.find((p) => p.puuid === noob.puuid)
  const carryData = match.participants.find((p) => p.puuid === carry.puuid)

  if (!noobData || !carryData || noobData.teamId !== carryData.teamId) return null

  return { match, noob: noobData, carry: carryData }
}
