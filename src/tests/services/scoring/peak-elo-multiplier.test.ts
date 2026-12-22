/**
 * Tests du multiplicateur Peak Elo (SCORING.md v3.0 - section 1.6)
 */

import { describe, it, expect } from 'vitest'
import { calculatePeakEloMultiplier } from '../../../services/scoring/peak-elo-multiplier.js'
import { parseRankString } from '../../../services/scoring/rank-utils.js'

describe('calculatePeakEloMultiplier', () => {
  it.each([
    { peak: 'S4', current: 'D4', expected: 1.2, label: '4 tiers above (max bonus)' },
    { peak: 'G4', current: 'E4', expected: 1.2, label: '2 tiers above' },
    { peak: 'G4', current: 'P4', expected: 1.1, label: '1 tier above' },
    { peak: 'P2', current: 'P2', expected: 1.0, label: 'at peak' },
    { peak: 'P1', current: 'P4', expected: 1.0, label: 'same tier, lower division' },
    { peak: 'P4', current: 'G4', expected: 1.0, label: '1 tier below (tolerance)' },
    { peak: 'P4', current: 'S4', expected: 0.9, label: '2 tiers below' },
    { peak: 'D4', current: 'G4', expected: 0.8, label: '3 tiers below' },
    { peak: 'E4', current: 'B4', expected: 0.7, label: '4 tiers below' },
    { peak: 'D1', current: 'B4', expected: 0.7, label: '5+ tiers below (max malus)' },
  ])('should be x$expected when $label ($peak -> $current)', ({ peak, current, expected }) => {
    expect(calculatePeakEloMultiplier(peak, parseRankString(current))).toBe(expected)
  })

  it('should be neutral when the peak elo is unknown', () => {
    expect(calculatePeakEloMultiplier(undefined, parseRankString('G4'))).toBe(1.0)
  })
})
