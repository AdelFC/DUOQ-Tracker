import { afterEach, expect, it, vi } from 'vitest'
import { registerHandler } from '../../../handlers/auth/register.handler.js'
import { MessageType, type Response } from '../../../types/message.js'
import { message } from '../../fixtures/builders.js'
import { createChallenge } from '../../fixtures/challenge.js'
import { stubRiotApi } from '../../fixtures/riot-api.js'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('should use the current Riot rank as initial rank, not the peak elo', async () => {
  stubRiotApi().soloRank = { tier: 'SILVER', rank: 'I', leaguePoints: 30 }
  const { state } = createChallenge()
  state.players.clear()
  const responses: Response[] = []
  const payload = { riotId: 'Noob#EUW', mainRole: 'MID', mainChampion: 'Yasuo', peakElo: 'D4' }

  await registerHandler(
    message(MessageType.REGISTER).fromSource('123').withPayload(payload).build(),
    state,
    responses
  )

  expect(state.players.get('123')).toMatchObject({
    peakElo: 'D4',
    initialRank: { tier: 'SILVER', division: 'I', lp: 30 },
    currentRank: { tier: 'SILVER', division: 'I', lp: 30 },
  })
})

it.each(['BANANE', 'G5', 'X1', 'G', 'M2'])('should reject the peak elo "%s"', async (peakElo) => {
  const { state } = createChallenge()
  state.players.clear()
  const responses: Response[] = []
  const payload = { riotId: 'Noob#EUW', mainRole: 'MID', mainChampion: 'Yasuo', peakElo }

  await registerHandler(
    message(MessageType.REGISTER).fromSource('123').withPayload(payload).build(),
    state,
    responses
  )

  expect(responses[0]?.type).toBe(MessageType.ERROR)
  expect(state.players.size).toBe(0)
})
