/**
 * Tests du bonus de prise de risque (SCORING.md v3.0 - section 2.2)
 *
 * H = nombre de conditions "hors main" remplies par le duo.
 */

import { describe, it, expect } from 'vitest'
import { calculateRiskBonus } from '../../../services/scoring/risk.js'

const EXPECTED_BONUS_BY_CONDITION_COUNT = [0, 0, 0, 10, 15]
const BOOLEANS = [false, true]

const allCombinations = BOOLEANS.flatMap((noobOffRole) =>
  BOOLEANS.flatMap((noobOffChampion) =>
    BOOLEANS.flatMap((carryOffRole) =>
      BOOLEANS.map((carryOffChampion) => ({
        noobOffRole,
        noobOffChampion,
        carryOffRole,
        carryOffChampion,
      }))
    )
  )
)

describe('calculateRiskBonus', () => {
  it.each(allCombinations)(
    'noob role=$noobOffRole champ=$noobOffChampion, carry role=$carryOffRole champ=$carryOffChampion',
    (input) => {
      const conditionCount = Object.values(input).filter(Boolean).length

      expect(calculateRiskBonus(input).final).toBe(
        EXPECTED_BONUS_BY_CONDITION_COUNT[conditionCount]
      )
    }
  )

  it('should count off-role and off-champion players separately', () => {
    const result = calculateRiskBonus({
      noobOffRole: true,
      noobOffChampion: true,
      carryOffRole: false,
      carryOffChampion: true,
    })

    expect(result).toEqual({ offRole: 1, offChampion: 2, final: 10 })
  })
})
