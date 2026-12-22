/**
 * Tests des bonus/malus de streaks (SCORING.md v3.0 - section 1.3)
 *
 * Le total cumule un bonus progressif (à chaque game) et un bonus ponctuel
 * (sur la game qui atteint un seuil).
 */

import { describe, it, expect } from 'vitest'
import { calculateStreakBonus } from '../../../services/scoring/streaks.js'

describe('calculateStreakBonus', () => {
  describe('Win streaks', () => {
    it.each([
      { before: 0, progressive: 0, milestone: 0 },
      { before: 1, progressive: 2, milestone: 0 },
      { before: 2, progressive: 3, milestone: 10 },
      { before: 3, progressive: 4, milestone: 0 },
      { before: 4, progressive: 5, milestone: 20 },
      { before: 5, progressive: 6, milestone: 0 },
      { before: 6, progressive: 7, milestone: 30 },
      { before: 7, progressive: 7, milestone: 0 },
      { before: 100, progressive: 7, milestone: 0 },
    ])('win after a streak of $before', ({ before, progressive, milestone }) => {
      expect(calculateStreakBonus(true, before)).toEqual({
        progressive,
        milestone,
        total: progressive + milestone,
        newStreak: before + 1,
      })
    })
  })

  describe('Loss streaks', () => {
    it.each([
      { before: 0, progressive: 0, milestone: 0 },
      { before: -1, progressive: -2, milestone: 0 },
      { before: -2, progressive: -3, milestone: -10 },
      { before: -3, progressive: -4, milestone: 0 },
      { before: -4, progressive: -5, milestone: -25 },
      { before: -5, progressive: -5, milestone: 0 },
      { before: -100, progressive: -5, milestone: 0 },
    ])('loss after a streak of $before', ({ before, progressive, milestone }) => {
      expect(calculateStreakBonus(false, before)).toEqual({
        progressive,
        milestone,
        total: progressive + milestone,
        newStreak: before - 1,
      })
    })
  })

  describe('Streak resets', () => {
    it('should restart at 1 without bonus when a win ends a loss streak', () => {
      expect(calculateStreakBonus(true, -5)).toMatchObject({ total: 0, newStreak: 1 })
    })

    it('should restart at -1 without malus when a loss ends a win streak', () => {
      expect(calculateStreakBonus(false, 5)).toMatchObject({ total: 0, newStreak: -1 })
    })
  })
})
