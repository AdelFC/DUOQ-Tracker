/**
 * Conversion d'une partie Riot vers les structures du domaine.
 */

import type {
  GameData,
  GameRanks,
  PlayerGameStats,
  RankSnapshot,
  TrackedGame,
} from '../../types/game.js'
import type { Lane, Player } from '../../types/player.js'
import type { MatchParticipant } from '../riot/riot-api.service.js'
import type { DuoGame } from './duo-game-finder.js'
import type { DuoPlayers } from './duo-players.js'

const LANE_BY_ROLE: Record<string, Lane> = {
  TOP: 'TOP',
  JUNGLE: 'JUNGLE',
  MID: 'MIDDLE',
  ADC: 'BOTTOM',
  SUPPORT: 'UTILITY',
}

export function buildGameData(players: DuoPlayers, game: DuoGame, ranks: GameRanks): GameData {
  const { match } = game

  return {
    matchId: match.matchId,
    gameId: match.gameId,
    startTime: new Date(match.gameCreation),
    endTime: new Date(match.gameCreation + match.gameDuration * 1000),
    duration: match.gameDuration,
    duoId: players.duo.id,
    win: game.noob.win,
    remake: match.gameEndedInEarlySurrender,
    surrender: match.gameEndedInSurrender,
    status: 'COMPLETED',
    detectedAt: new Date(),
    scoredAt: null,
    noobStats: buildPlayerStats(players.noob, game.noob, ranks.noob),
    carryStats: buildPlayerStats(players.carry, game.carry, ranks.carry),
  }
}

export function buildTrackedGame(gameData: GameData, pointsAwarded: number): TrackedGame {
  const { noobStats, carryStats } = gameData

  return {
    id: gameData.matchId,
    matchId: gameData.matchId,
    duoId: gameData.duoId,
    startTime: gameData.startTime,
    endTime: gameData.endTime ?? gameData.startTime,
    createdAt: gameData.startTime,
    duration: gameData.duration,
    win: gameData.win,
    scored: true,
    noobKDA: formatKda(noobStats),
    carryKDA: formatKda(carryStats),
    noobKills: noobStats.kills,
    noobDeaths: noobStats.deaths,
    noobAssists: noobStats.assists,
    carryKills: carryStats.kills,
    carryDeaths: carryStats.deaths,
    carryAssists: carryStats.assists,
    noobChampion: noobStats.championName,
    carryChampion: carryStats.championName,
    pointsAwarded,
    ranks: {
      noob: { previous: noobStats.previousRank, current: noobStats.newRank },
      carry: { previous: carryStats.previousRank, current: carryStats.newRank },
    },
  }
}

export function formatKda(stats: { kills: number; deaths: number; assists: number }): string {
  return `${stats.kills}/${stats.deaths}/${stats.assists}`
}

function buildPlayerStats(
  player: Player,
  participant: MatchParticipant,
  rank: RankSnapshot
): PlayerGameStats {
  return {
    puuid: player.puuid,
    summonerId: participant.summonerId,
    teamId: participant.teamId,
    championId: participant.championId,
    championName: participant.championName,
    lane: participant.teamPosition as Lane,
    kills: participant.kills,
    deaths: participant.deaths,
    assists: participant.assists,
    pentaKills: participant.pentaKills,
    quadraKills: participant.quadraKills,
    tripleKills: participant.tripleKills,
    firstBloodKill: participant.firstBloodKill,
    largestKillingSpree: participant.largestKillingSpree,
    previousRank: rank.previous,
    newRank: rank.current,
    peakElo: player.peakElo,
    isOffRole: isOffRole(player, participant),
    isOffChampion: Boolean(player.mainChampion) && player.mainChampion !== participant.championName,
  }
}

function isOffRole(player: Player, participant: MatchParticipant): boolean {
  if (!player.mainRoleString) return false

  const mainLane = LANE_BY_ROLE[player.mainRoleString.toUpperCase()] ?? player.mainRoleString
  return mainLane !== participant.teamPosition
}
