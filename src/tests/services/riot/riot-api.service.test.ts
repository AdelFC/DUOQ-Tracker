import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ConfigService } from '../../../services/config/index.js'
import { RiotApiError, RiotApiService } from '../../../services/riot/riot-api.service.js'
import { stubRiotApi, type FakeRiotApi } from '../../fixtures/riot-api.js'

const STARTED_AT = new Date('2025-11-10T20:00:00Z')

describe('RiotApiService', () => {
  let api: FakeRiotApi
  let service: RiotApiService

  beforeEach(() => {
    api = stubRiotApi()
    const config = new ConfigService()
    config.setSync('riotApiKey', 'RGAPI-test')
    service = new RiotApiService(config)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  describe('getMatchDetails', () => {
    it('should extract the stats used by special bonuses', async () => {
      const stats = {
        pentaKills: 1,
        quadraKills: 2,
        tripleKills: 3,
        firstBloodKill: true,
        largestKillingSpree: 9,
      }
      api.matches = [{ id: 'EUW1_1', startedAt: STARTED_AT, noob: stats }]

      const match = await service.getMatchDetails('EUW1_1')

      expect(match.participants[0]).toMatchObject(stats)
    })

    it('should read surrender and remake flags from the participants', async () => {
      api.matches = [
        { id: 'EUW1_1', startedAt: STARTED_AT, surrender: true },
        { id: 'EUW1_2', startedAt: STARTED_AT, remake: true },
      ]

      expect(await service.getMatchDetails('EUW1_1')).toMatchObject({
        gameEndedInSurrender: true,
        gameEndedInEarlySurrender: false,
      })
      expect(await service.getMatchDetails('EUW1_2')).toMatchObject({
        gameEndedInSurrender: false,
        gameEndedInEarlySurrender: true,
      })
    })
  })

  describe('getRankByPuuid', () => {
    it('should return the solo queue rank, not the flex one', async () => {
      api.soloRank = { tier: 'GOLD', rank: 'II', leaguePoints: 42 }

      expect(await service.getRankByPuuid('abc')).toEqual({ tier: 'GOLD', division: 'II', lp: 42 })
      expect(api.requestedUrls).toEqual([
        'https://euw1.api.riotgames.com/lol/league/v4/entries/by-puuid/abc',
      ])
    })

    it('should return null when the player is unranked', async () => {
      expect(await service.getRankByPuuid('abc')).toBeNull()
    })
  })

  describe('match IDs', () => {
    it('should filter recent matches by queue', async () => {
      await service.getRecentMatchIds('abc', 5, 420)

      const { searchParams } = new URL(api.requestedUrls[0]!)
      expect(Object.fromEntries(searchParams)).toEqual({ start: '0', count: '5', queue: '420' })
    })

    it('should fetch every page of the history', async () => {
      const matchCount = 250
      api.matches = Array.from({ length: matchCount }, (_, i) => ({
        id: `EUW1_${i}`,
        startedAt: new Date(STARTED_AT.getTime() + i * 1000),
      }))

      const matchIds = await service.getMatchIdsSince('abc', STARTED_AT)

      expect(new Set(matchIds).size).toBe(matchCount)
      expect(api.requestedUrls).toHaveLength(3)
    })
  })

  describe('errors', () => {
    it('should fail instead of returning an empty list', async () => {
      api.failure = { status: 500 }

      await expect(service.getRecentMatchIds('abc')).rejects.toThrow(RiotApiError)
    })

    it('should explain that the API key has expired', async () => {
      api.failure = { status: 403 }

      await expect(service.getMatchDetails('EUW1_1')).rejects.toThrow('invalide ou expirée')
    })

    it('should explain that the account does not exist', async () => {
      api.failure = { status: 404 }

      await expect(service.getAccountByRiotId('Ghost', 'EUW')).rejects.toThrow(
        "Ghost#EUW n'existe pas"
      )
    })

    it('should fail when no API key is configured', async () => {
      const unconfiguredService = new RiotApiService(new ConfigService())

      await expect(unconfiguredService.getRankByPuuid('abc')).rejects.toThrow('non configurée')
    })
  })

  describe('rate limiting', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    it('should wait for Retry-After before retrying', async () => {
      api.failure = { status: 429, headers: { 'Retry-After': '7' }, times: 1 }

      const request = service.getRecentMatchIds('abc')
      await vi.advanceTimersByTimeAsync(6_900)
      expect(api.requestedUrls).toHaveLength(1)

      await vi.advanceTimersByTimeAsync(200)
      expect(await request).toEqual([])
      expect(api.requestedUrls).toHaveLength(2)
    })

    it('should give up after three retries', async () => {
      api.failure = { status: 429, headers: { 'Retry-After': '1' } }

      const expectation = expect(service.getRecentMatchIds('abc')).rejects.toThrow(
        'Trop de requêtes'
      )
      await vi.advanceTimersByTimeAsync(5_000)
      await expectation
      expect(api.requestedUrls).toHaveLength(4)
    })
  })
})
