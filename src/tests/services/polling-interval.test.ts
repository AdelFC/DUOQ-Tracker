import { describe, expect, it } from 'vitest'
import { calculatePollingInterval } from '../../services/polling-interval.js'

describe('calculatePollingInterval', () => {
  it.each([
    { duoCount: 0, expected: 60_000 },
    { duoCount: 1, expected: 30_000 },
    { duoCount: 4, expected: 30_000 },
    { duoCount: 5, expected: 45_000 },
    { duoCount: 8, expected: 45_000 },
    { duoCount: 9, expected: 60_000 },
    { duoCount: 13, expected: 90_000 },
    { duoCount: 20, expected: 120_000 },
    { duoCount: 21, expected: 157_500 },
  ])('should be $expected ms for $duoCount duos', ({ duoCount, expected }) => {
    expect(calculatePollingInterval(duoCount)).toBe(expected)
  })

  it('should stay under 40 match list calls per minute', () => {
    for (let duoCount = 1; duoCount <= 50; duoCount++) {
      const callsPerMinute = (2 * duoCount * 60_000) / calculatePollingInterval(duoCount)
      expect(callsPerMinute).toBeLessThan(40)
    }
  })
})
