/**
 * Tests des plafonds (SCORING.md v3.0 - sections 1.5 et 2.4)
 * Joueur : [-40, +60] - Duo : [-70, +120]
 */

import { describe, it, expect } from 'vitest'
import { applyPlayerCap, applyDuoCap } from '../../../services/scoring/caps.js'

describe('applyPlayerCap', () => {
  it.each([-40, -39.5, 0, 45, 59.8, 60])('should keep %d unchanged', (score) => {
    expect(applyPlayerCap(score)).toBe(score)
  })

  it.each([60.2, 85, 1000])('should cap %d to +60', (score) => {
    expect(applyPlayerCap(score)).toBe(60)
  })

  it.each([-40.5, -55, -1000])('should cap %d to -40', (score) => {
    expect(applyPlayerCap(score)).toBe(-40)
  })
})

describe('applyDuoCap', () => {
  it.each([-70, -69.5, 0, 95, 119.5, 120])('should keep %d unchanged', (score) => {
    expect(applyDuoCap(score)).toBe(score)
  })

  it.each([120.5, 145, 1000])('should cap %d to +120', (score) => {
    expect(applyDuoCap(score)).toBe(120)
  })

  it.each([-70.5, -85, -1000])('should cap %d to -70', (score) => {
    expect(applyDuoCap(score)).toBe(-70)
  })
})
