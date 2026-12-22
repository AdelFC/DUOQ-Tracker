import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Client } from 'discord.js'
import { AutoPollService } from '../../services/auto-poll.service.js'
import { createChallenge, hoursAfterStart, type Challenge } from '../fixtures/challenge.js'
import { stubRiotApi, type FakeRiotApi } from '../fixtures/riot-api.js'

const POLL_INTERVAL_MS = 30_000

describe('AutoPollService', () => {
  let api: FakeRiotApi
  let challenge: Challenge
  let service: AutoPollService
  const send = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    send.mockReset()
    api = stubRiotApi()
    challenge = createChallenge()
    const client = { channels: { fetch: async () => ({ isSendable: () => true, send }) } }
    service = new AutoPollService(
      client as unknown as Client,
      challenge.state,
      challenge.riotService
    )
  })

  afterEach(() => {
    service.stop()
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('should publish each scored game in the tracker channel', async () => {
    if ('setSync' in challenge.state.config) {
      challenge.state.config.setSync('trackerChannelId', 'tracker')
    }
    api.matches = [{ id: 'EUW1_1', startedAt: hoursAfterStart(1) }]

    await service.poll()

    expect(send).toHaveBeenCalledOnce()
  })

  it('should keep polling until stopped', async () => {
    service.start()
    await vi.advanceTimersByTimeAsync(0)
    api.matches = [{ id: 'EUW1_1', startedAt: hoursAfterStart(1) }]
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS)
    expect(challenge.duo.gamesPlayed).toBe(1)

    service.stop()
    api.matches.push({ id: 'EUW1_2', startedAt: hoursAfterStart(2) })
    await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 2)
    expect(challenge.duo.gamesPlayed).toBe(1)
  })

  it('should report a lasting outage once, then recover', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    api.matches = [{ id: 'EUW1_1', startedAt: hoursAfterStart(1) }]
    api.failure = { status: 503 }

    await service.poll()
    await service.poll()
    expect(consoleError).toHaveBeenCalledOnce()

    api.failure = null
    await service.poll()
    expect(challenge.duo.gamesPlayed).toBe(1)
  })
})
