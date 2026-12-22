import type { Player } from '../types/player.js'
import { formatKda } from '../services/games/game-data.js'
import type { ScoredGame } from '../services/games/game-recorder.js'
import { formatGameScored, type DiscordEmbed } from './embeds.js'

export function formatScoredGame({ players, gameData, score }: ScoredGame): DiscordEmbed {
  return formatGameScored({
    win: gameData.win,
    noobName: formatRiotId(players.noob),
    carryName: formatRiotId(players.carry),
    noobKDA: formatKda(gameData.noobStats),
    carryKDA: formatKda(gameData.carryStats),
    noobPoints: score.noob.final,
    carryPoints: score.carry.final,
    totalPoints: score.total,
    duration: gameData.duration,
    breakdown: score,
    alerts: score.alerts,
    isRemakeOrEarlyGame: score.isRemakeOrEarlyGame,
  })
}

function formatRiotId({ gameName, tagLine }: Player): string {
  return `${gameName}#${tagLine}`
}
