import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pollDuo } from '../../../services/games/game-recorder.js'
import {
  CHALLENGE_END,
  CHALLENGE_START,
  createChallenge,
  hoursAfterStart,
  type Challenge,
} from '../../fixtures/challenge.js'
import { stubRiotApi, type FakeRiotApi } from '../../fixtures/riot-api.js'

const MINUTE_MS = 60 * 1000

// Avec 4/4/4 : Noob = 1.5*4 + 0.75*4 - 4 = 5, Carry = 4 + 0.5*4 - 1.5*4 = 0
const BASE_KDA_POINTS = 5

describe('pollDuo', () => {
  let api: FakeRiotApi
  let challenge: Challenge

  const poll = () => pollDuo(challenge.state, challenge.riotService, challenge)
  const pointsOf = (matchId: string) => challenge.state.games.get(matchId)?.pointsAwarded

  beforeEach(() => {
    api = stubRiotApi()
    challenge = createChallenge()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should score a win and update the duo and both players', async () => {
    api.matches = [{ id: 'EUW1_1', startedAt: hoursAfterStart(1) }]

    await poll()

    const expectedPoints = BASE_KDA_POINTS + 20
    expect(challenge.state.games.get('EUW1_1')).toMatchObject({
      scored: true,
      pointsAwarded: expectedPoints,
    })
    expect(challenge.duo).toMatchObject({ totalPoints: expectedPoints, gamesPlayed: 1, wins: 1 })
    expect(challenge.noob).toMatchObject({ gamesPlayed: 1, wins: 1 })
    expect(challenge.carry).toMatchObject({ gamesPlayed: 1, wins: 1 })
  })

  it('should reward a pentakill, first blood and killing spree', async () => {
    api.matches = [
      {
        id: 'EUW1_1',
        startedAt: hoursAfterStart(1),
        noob: { pentaKills: 1, firstBloodKill: true, largestKillingSpree: 7 },
      },
    ]

    await poll()

    expect(pointsOf('EUW1_1')).toBe(BASE_KDA_POINTS + 45 + 20)
  })

  it('should apply the surrender malus', async () => {
    api.matches = [{ id: 'EUW1_1', startedAt: hoursAfterStart(1), win: false, surrender: true }]

    await poll()

    expect(pointsOf('EUW1_1')).toBe(BASE_KDA_POINTS - 30)
  })

  it('should not break a win streak on a remake', async () => {
    api.matches = [
      { id: 'EUW1_1', startedAt: hoursAfterStart(1) },
      { id: 'EUW1_2', startedAt: hoursAfterStart(2), win: false, remake: true, duration: 200 },
    ]

    await poll()

    expect(pointsOf('EUW1_2')).toBe(0)
    expect(challenge.duo).toMatchObject({ currentStreak: 1, losses: 0 })
  })

  it('should apply loss streak maluses', async () => {
    api.matches = [1, 2, 3].map((n) => ({
      id: `EUW1_${n}`,
      startedAt: hoursAfterStart(n),
      win: false,
    }))

    await poll()

    // Malus par joueur : 0, puis -2, puis -3 - 10
    expect(pointsOf('EUW1_1')).toBe(BASE_KDA_POINTS - 20)
    expect(pointsOf('EUW1_2')).toBe(BASE_KDA_POINTS - 2 * 2 - 20)
    expect(pointsOf('EUW1_3')).toBe(BASE_KDA_POINTS - 2 * 13 - 20)
    expect(challenge.duo).toMatchObject({ currentStreak: -3, longestLossStreak: 3 })
    expect(challenge.noob.streaks).toEqual({ current: -3, longestWin: 0, longestLoss: 3 })
  })

  it('should score games in chronological order', async () => {
    api.matches = [
      { id: 'EUW1_LOSS_FIRST', startedAt: hoursAfterStart(1), win: false },
      { id: 'EUW1_WIN_LAST', startedAt: hoursAfterStart(2), win: true },
    ]

    const { scoredGames } = await poll()

    expect(scoredGames.map(({ gameData }) => gameData.matchId)).toEqual([
      'EUW1_LOSS_FIRST',
      'EUW1_WIN_LAST',
    ])
    expect(challenge.duo.currentStreak).toBe(1)
  })

  it('should only count ranked games played during the challenge', async () => {
    api.matches = [
      { id: 'EUW1_BEFORE', startedAt: new Date(CHALLENGE_START.getTime() - MINUTE_MS) },
      { id: 'EUW1_AFTER', startedAt: new Date(CHALLENGE_END.getTime() + MINUTE_MS) },
      { id: 'EUW1_FLEX', startedAt: hoursAfterStart(1), queueId: 440 },
    ]

    await poll()

    expect(challenge.state.games.size).toBe(0)
  })

  it('should ignore games played against each other', async () => {
    api.matches = [{ id: 'EUW1_1', startedAt: hoursAfterStart(1), carry: { teamId: 200 } }]

    await poll()

    expect(challenge.state.games.size).toBe(0)
  })

  it('should not score the same game twice, even with concurrent polls', async () => {
    api.matches = [{ id: 'EUW1_1', startedAt: hoursAfterStart(1) }]

    await Promise.all([poll(), poll()])
    const { alreadyTrackedCount } = await poll()

    expect(alreadyTrackedCount).toBe(1)
    expect(challenge.duo.gamesPlayed).toBe(1)
  })

  it('should track rank changes', async () => {
    api.soloRank = { tier: 'GOLD', rank: 'III', leaguePoints: 10 }
    api.matches = [{ id: 'EUW1_1', startedAt: hoursAfterStart(1) }]

    await poll()

    const newRank = { tier: 'GOLD', division: 'III', lp: 10 }
    expect(challenge.noob.currentRank).toEqual(newRank)
    expect(challenge.state.games.get('EUW1_1')?.ranks?.noob).toEqual({
      previous: { tier: 'GOLD', division: 'IV', lp: 0 },
      current: newRank,
    })
  })
})
