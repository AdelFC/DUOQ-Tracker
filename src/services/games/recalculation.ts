/**
 * Recalcul complet des scores à partir de l'historique Riot.
 */

import type { GameRanks, TrackedGame } from '../../types/game.js'
import type { State } from '../../types/state.js'
import type { RiotApiService } from '../riot/riot-api.service.js'
import type { ChallengeWindow } from './challenge-window.js'
import {
  findCommonMatchIds,
  loadDuoGames,
  RANKED_SOLO_QUEUE_ID,
  type DuoGame,
} from './duo-game-finder.js'
import type { DuoPlayers } from './duo-players.js'
import { resetStats } from './duo-stats.js'
import { recordGame } from './game-recorder.js'

export interface RecalculationResult {
  gameCount: number
  approximatedRankCount: number // Parties sans rang historique enregistré
}

interface DuoHistory {
  players: DuoPlayers
  games: DuoGame[]
}

/**
 * Recalcule les scores des duos donnés
 *
 * Tout l'historique est chargé avant la moindre modification du state : une
 * erreur de l'API Riot interrompt le recalcul sans perdre les scores existants.
 */
export async function recalculateDuos(
  state: State,
  riotService: RiotApiService,
  duos: DuoPlayers[],
  window: ChallengeWindow & { start: Date }
): Promise<RecalculationResult> {
  const histories: DuoHistory[] = []
  for (const players of duos) {
    histories.push({ players, games: await loadHistory(riotService, players, window) })
  }

  const results = histories.map((history) => replayHistory(state, history))

  return {
    gameCount: sum(results.map((result) => result.gameCount)),
    approximatedRankCount: sum(results.map((result) => result.approximatedRankCount)),
  }
}

async function loadHistory(
  riotService: RiotApiService,
  players: DuoPlayers,
  window: ChallengeWindow & { start: Date }
): Promise<DuoGame[]> {
  const noobMatchIds = await riotService.getMatchIdsSince(
    players.noob.puuid,
    window.start,
    RANKED_SOLO_QUEUE_ID
  )
  const carryMatchIds = await riotService.getMatchIdsSince(
    players.carry.puuid,
    window.start,
    RANKED_SOLO_QUEUE_ID
  )
  const commonMatchIds = findCommonMatchIds(noobMatchIds, carryMatchIds)
  return loadDuoGames(riotService, players, commonMatchIds, window)
}

function replayHistory(state: State, { players, games }: DuoHistory): RecalculationResult {
  const latestRanks = { noob: players.noob.currentRank, carry: players.carry.currentRank }
  const previousGames = removeTrackedGames(state, players.duo.id)
  const result: RecalculationResult = { gameCount: 0, approximatedRankCount: 0 }

  resetStats(players)

  for (const game of games) {
    const storedRanks = previousGames.get(game.match.matchId)?.ranks
    const scoredGame = recordGame(state, players, game, storedRanks ?? approximateRanks(players))
    if (!scoredGame) continue

    result.gameCount += 1
    if (!storedRanks) result.approximatedRankCount += 1
  }

  players.noob.currentRank = latestRanks.noob
  players.carry.currentRank = latestRanks.carry

  return result
}

function removeTrackedGames(state: State, duoId: number): Map<string, TrackedGame> {
  const removedGames = new Map<string, TrackedGame>()

  for (const [matchId, game] of state.games) {
    if (game.duoId !== duoId) continue
    removedGames.set(matchId, game)
    state.games.delete(matchId)
  }

  return removedGames
}

/** Sans rang enregistré, on garde le dernier rang connu à ce stade du recalcul. */
function approximateRanks({ noob, carry }: DuoPlayers): GameRanks {
  return {
    noob: { previous: noob.currentRank, current: noob.currentRank },
    carry: { previous: carry.currentRank, current: carry.currentRank },
  }
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}
