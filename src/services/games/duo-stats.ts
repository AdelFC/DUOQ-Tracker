/**
 * Mise à jour des statistiques d'un duo après une partie scorée.
 */

import type { GameData } from '../../types/game.js'
import type { Player, Streaks } from '../../types/player.js'
import type { Duo } from '../../types/duo.js'
import type { ScoreBreakdown } from '../../types/scoring.js'
import { nextStreak } from '../scoring/streaks.js'
import type { DuoPlayers } from './duo-players.js'

export function applyGameToStats(
  { duo, noob, carry }: DuoPlayers,
  gameData: GameData,
  score: ScoreBreakdown
): void {
  noob.currentRank = gameData.noobStats.newRank
  carry.currentRank = gameData.carryStats.newRank

  addGame(noob, gameData, score.noob.final)
  addGame(carry, gameData, score.carry.final)
  addGame(duo, gameData, score.total)

  // Un remake n'affecte ni les victoires, ni les défaites, ni les streaks
  if (gameData.remake) return

  applyResultToPlayer(noob, gameData.win)
  applyResultToPlayer(carry, gameData.win)
  applyResultToDuo(duo, gameData.win)
}

export function resetStats({ duo, noob, carry }: DuoPlayers): void {
  for (const target of [duo, noob, carry]) {
    target.totalPoints = 0
    target.gamesPlayed = 0
    target.wins = 0
    target.losses = 0
    target.lastGameAt = null
  }

  for (const player of [noob, carry]) {
    player.streaks = { current: 0, longestWin: 0, longestLoss: 0 }
    player.currentRank = player.initialRank
  }

  duo.currentStreak = 0
  duo.longestWinStreak = 0
  duo.longestLossStreak = 0
}

function addGame(target: Player | Duo, gameData: GameData, points: number): void {
  target.totalPoints += points
  target.gamesPlayed += 1
  target.lastGameAt = gameData.endTime
}

function countResult(target: Player | Duo, win: boolean): void {
  if (win) target.wins += 1
  else target.losses += 1
}

function applyResultToPlayer(player: Player, win: boolean): void {
  countResult(player, win)
  player.streaks = advanceStreaks(player.streaks, win)
}

function applyResultToDuo(duo: Duo, win: boolean): void {
  countResult(duo, win)

  const streaks = advanceStreaks(
    {
      current: duo.currentStreak,
      longestWin: duo.longestWinStreak,
      longestLoss: duo.longestLossStreak,
    },
    win
  )
  duo.currentStreak = streaks.current
  duo.longestWinStreak = streaks.longestWin
  duo.longestLossStreak = streaks.longestLoss
}

function advanceStreaks(streaks: Streaks, win: boolean): Streaks {
  const current = nextStreak(win, streaks.current)

  return {
    current,
    longestWin: Math.max(streaks.longestWin, current),
    longestLoss: Math.max(streaks.longestLoss, -current),
  }
}
