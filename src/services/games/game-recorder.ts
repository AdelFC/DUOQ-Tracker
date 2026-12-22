/**
 * Scoring et enregistrement des parties dans le state.
 */

import type { GameData, GameRanks } from '../../types/game.js'
import type { Player, RankInfo } from '../../types/player.js'
import type { ScoreBreakdown } from '../../types/scoring.js'
import type { State } from '../../types/state.js'
import type { RiotApiService } from '../riot/riot-api.service.js'
import { calculateGameScore } from '../scoring/engine.js'
import { getChallengeWindow } from './challenge-window.js'
import {
  findCommonMatchIds,
  loadDuoGames,
  RANKED_SOLO_QUEUE_ID,
  type DuoGame,
} from './duo-game-finder.js'
import type { DuoPlayers } from './duo-players.js'
import { applyGameToStats } from './duo-stats.js'
import { buildGameData, buildTrackedGame } from './game-data.js'

const RECENT_MATCH_COUNT = 5

export interface ScoredGame {
  players: DuoPlayers
  gameData: GameData
  score: ScoreBreakdown
}

export interface DuoPollResult {
  scoredGames: ScoredGame[]
  alreadyTrackedCount: number
}

/**
 * Détecte, score et enregistre les nouvelles parties d'un duo
 */
export async function pollDuo(
  state: State,
  riotService: RiotApiService,
  players: DuoPlayers
): Promise<DuoPollResult> {
  const [noobMatchIds, carryMatchIds] = await Promise.all([
    riotService.getRecentMatchIds(players.noob.puuid, RECENT_MATCH_COUNT, RANKED_SOLO_QUEUE_ID),
    riotService.getRecentMatchIds(players.carry.puuid, RECENT_MATCH_COUNT, RANKED_SOLO_QUEUE_ID),
  ])

  const commonMatchIds = findCommonMatchIds(noobMatchIds, carryMatchIds)
  const newMatchIds = commonMatchIds.filter((matchId) => !state.games.has(matchId))
  const window = getChallengeWindow(state.config)
  const games = await loadDuoGames(riotService, players, newMatchIds, window)
  const scoredGames =
    games.length > 0 ? await scoreNewGames(state, riotService, players, games) : []

  return { scoredGames, alreadyTrackedCount: commonMatchIds.length - newMatchIds.length }
}

/**
 * Score une partie et met à jour le state. Synchrone : aucun autre polling ne
 * peut s'intercaler entre la vérification et l'enregistrement.
 * @returns null si la partie est déjà enregistrée
 */
export function recordGame(
  state: State,
  players: DuoPlayers,
  game: DuoGame,
  ranks: GameRanks
): ScoredGame | null {
  if (state.games.has(game.match.matchId)) return null

  const gameData = buildGameData(players, game, ranks)
  const score = calculateGameScore({
    gameData,
    noobStreak: players.noob.streaks.current,
    carryStreak: players.carry.streaks.current,
  })

  state.games.set(gameData.matchId, buildTrackedGame(gameData, score.total))
  applyGameToStats(players, gameData, score)

  return { players, gameData, score }
}

async function scoreNewGames(
  state: State,
  riotService: RiotApiService,
  players: DuoPlayers,
  games: DuoGame[]
): Promise<ScoredGame[]> {
  const [noobRank, carryRank] = await Promise.all([
    fetchRankOrCurrent(riotService, players.noob),
    fetchRankOrCurrent(riotService, players.carry),
  ])

  return games
    .map((game) =>
      recordGame(state, players, game, {
        noob: { previous: players.noob.currentRank, current: noobRank },
        carry: { previous: players.carry.currentRank, current: carryRank },
      })
    )
    .filter((scoredGame) => scoredGame !== null)
}

/** Un rang indisponible ne doit pas empêcher de scorer la partie. */
async function fetchRankOrCurrent(riotService: RiotApiService, player: Player): Promise<RankInfo> {
  try {
    return (await riotService.getRankByPuuid(player.puuid)) ?? player.currentRank
  } catch (error) {
    console.warn(
      `[Games] Rank unavailable for ${player.gameName}, keeping the last known one:`,
      error
    )
    return player.currentRank
  }
}
