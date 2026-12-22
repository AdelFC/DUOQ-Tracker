import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleRecalculate } from '../../../handlers/admin/recalculate.handler.js'
import { pollDuo } from '../../../services/games/game-recorder.js'
import { MessageType, type Response as BotResponse } from '../../../types/message.js'
import { message } from '../../fixtures/builders.js'
import { createChallenge, hoursAfterStart, type Challenge } from '../../fixtures/challenge.js'
import { stubRiotApi, type FakeRiotApi } from '../../fixtures/riot-api.js'

describe('handleRecalculate', () => {
  let api: FakeRiotApi
  let challenge: Challenge

  const recalculate = async (payload = {}): Promise<BotResponse> => {
    const responses: BotResponse[] = []
    const request = message(MessageType.ADMIN_RECALCULATE).withPayload(payload).build()
    await handleRecalculate(request, challenge.state, responses)
    return responses.at(-1)!
  }

  const snapshot = () =>
    structuredClone({
      duo: challenge.duo,
      noob: challenge.noob,
      carry: challenge.carry,
      games: challenge.state.games,
    })

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    api = stubRiotApi([
      { id: 'EUW1_1', startedAt: hoursAfterStart(1), win: false },
      { id: 'EUW1_2', startedAt: hoursAfterStart(2), win: false },
      { id: 'EUW1_3', startedAt: hoursAfterStart(3), win: true, noob: { pentaKills: 1 } },
    ])
    challenge = createChallenge()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('should give exactly the same result as live scoring', async () => {
    api.soloRank = { tier: 'PLATINUM', rank: 'IV', leaguePoints: 0 }
    await pollDuo(challenge.state, challenge.riotService, challenge)
    const liveResult = snapshot()

    // Un rang différent aujourd'hui ne doit pas modifier les scores passés
    challenge.noob.currentRank = { tier: 'IRON', division: 'IV', lp: 0 }
    const response = await recalculate()

    expect(response.type).toBe(MessageType.SUCCESS)
    const recalculated = snapshot()
    expect(recalculated.duo).toEqual(liveResult.duo)
    expect(recalculated.games).toEqual(liveResult.games)
    expect(recalculated.noob.totalPoints).toBe(liveResult.noob.totalPoints)
    expect(recalculated.noob.currentRank.tier).toBe('IRON')
  })

  it.each([403, 500])('should keep every score when Riot answers %d', async (status) => {
    await pollDuo(challenge.state, challenge.riotService, challenge)
    const before = snapshot()
    api.failure = { status }

    const response = await recalculate()

    expect(response.type).toBe(MessageType.ERROR)
    expect(response.content).toContain("Aucun score n'a été modifié")
    expect(snapshot()).toEqual(before)
  })

  it('should warn when historical ranks are unknown', async () => {
    const response = await recalculate()

    expect(challenge.duo.gamesPlayed).toBe(3)
    expect(response.content).toContain('3 partie(s) sans rang historique')
  })

  it('should honour a custom start date', async () => {
    api.matches[0]!.startedAt = hoursAfterStart(1)
    api.matches[1]!.startedAt = hoursAfterStart(24 * 9)
    api.matches[2]!.startedAt = hoursAfterStart(24 * 10)

    await recalculate({ startDate: '05/11/2025' })

    expect([...challenge.state.games.keys()]).toEqual(['EUW1_2', 'EUW1_3'])
  })

  it.each(['31/02/2025', '2025-11-05', 'hier'])(
    'should reject the date "%s"',
    async (startDate) => {
      const response = await recalculate({ startDate })

      expect(response.type).toBe(MessageType.ERROR)
      expect(response.content).toContain('Date invalide')
    }
  )

  it('should list the available teams when the name is unknown', async () => {
    const response = await recalculate({ team: 'Inconnue' })

    expect(response.type).toBe(MessageType.ERROR)
    expect(response.content).toContain('Les Zinzins')
  })
})
