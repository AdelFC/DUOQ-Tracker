/**
 * Tests du résultat de partie (SCORING.md v3.0 - section 1.2)
 * Priorité : Remake > Surrender > Victoire rapide > Victoire > Défaite
 */

import { describe, it, expect } from 'vitest'
import { calculateGameResult } from '../../../services/scoring/game-result.js'

const FAST_WIN_LIMIT_SECONDS = 20 * 60
const STANDARD_DURATION_SECONDS = 30 * 60

const standardGame = {
  win: true,
  duration: STANDARD_DURATION_SECONDS,
  surrender: false,
  remake: false,
}

describe('calculateGameResult', () => {
  it.each([
    { label: 'standard win', input: {}, expected: 20 },
    { label: 'win at exactly 20:00', input: { duration: FAST_WIN_LIMIT_SECONDS }, expected: 20 },
    { label: 'win at 19:59', input: { duration: FAST_WIN_LIMIT_SECONDS - 1 }, expected: 25 },
    { label: 'very long win', input: { duration: 3600 }, expected: 20 },
    { label: 'win by enemy surrender', input: { surrender: true }, expected: 20 },
    { label: 'standard loss', input: { win: false }, expected: -20 },
    { label: 'fast loss', input: { win: false, duration: 1000 }, expected: -20 },
    { label: 'loss by surrender', input: { win: false, surrender: true }, expected: -30 },
    { label: 'remake', input: { win: false, duration: 180, remake: true }, expected: 0 },
    {
      label: 'remake over surrender',
      input: { win: false, surrender: true, remake: true },
      expected: 0,
    },
  ])('should give $expected points for $label', ({ input, expected }) => {
    const result = calculateGameResult({ ...standardGame, ...input })

    expect(result).toEqual({ basePoints: expected, streakBonus: 0, final: expected })
  })
})
