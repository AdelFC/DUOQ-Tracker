import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Client } from 'discord.js'
import { ApiKeyReminderService } from '../../services/api-key-reminder.service.js'
import { ConfigService } from '../../services/config/index.js'
import { createChallenge } from '../fixtures/challenge.js'

const KEY_UPDATED_AT = new Date('2025-11-10T12:00:00Z')
const MINUTE_MS = 60 * 1000

describe('ApiKeyReminderService', () => {
  const send = vi.fn()
  const client = { users: { fetch: async () => ({ send }) } } as unknown as Client
  let service: ApiKeyReminderService
  let state: ReturnType<typeof createChallenge>['state']

  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    send.mockReset()
    state = createChallenge().state
    const config = new ConfigService()
    config.setSync('riotApiKey', 'RGAPI-test')
    config.setSync('riotApiKeyUpdatedAt', KEY_UPDATED_AT.toISOString())
    state.config = config
    state.devs.set('dev', { userId: 'dev', username: 'dev', registeredAt: KEY_UPDATED_AT })
    service = new ApiKeyReminderService(client, state)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  async function checkAtKeyAge(hours: number, minutes = 0): Promise<void> {
    vi.setSystemTime(KEY_UPDATED_AT.getTime() + (hours * 60 + minutes) * MINUTE_MS)
    await service.checkApiKeyAge()
  }

  it('should stay silent while the key is recent', async () => {
    await checkAtKeyAge(21, 59)
    expect(send).not.toHaveBeenCalled()
  })

  it('should never send the key itself', async () => {
    for (const hours of [22, 23, 23.5, 24]) await checkAtKeyAge(hours)

    expect(send).toHaveBeenCalledTimes(4)
    for (const [content] of send.mock.calls) {
      expect(content).not.toContain('RGAPI')
      expect(content).toContain('/key set')
    }
  })

  it('should announce the expiration only once when earlier reminders were missed', async () => {
    for (const hours of [24, 25, 26, 27]) await checkAtKeyAge(hours)

    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0]?.[0]).toContain('EXPIRÉE')
  })

  it('should keep the reminder pending until a dev is registered', async () => {
    const dev = state.devs.get('dev')!
    state.devs.clear()
    await checkAtKeyAge(22)
    expect(send).not.toHaveBeenCalled()

    state.devs.set('dev', dev)
    await checkAtKeyAge(22, 30)
    expect(send).toHaveBeenCalledTimes(1)
  })
})
