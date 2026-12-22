/**
 * Simulation HTTP de l'API Riot : les réponses suivent le format réel de Match-v5,
 * ce qui permet de tester toute la chaîne, du parsing au score.
 */

import { vi } from 'vitest'

export const NOOB_PUUID = 'puuid-noob'
export const CARRY_PUUID = 'puuid-carry'
const RANKED_SOLO_QUEUE_ID = 420

export interface FakeMatch {
  id: string
  startedAt: Date
  win?: boolean
  duration?: number
  queueId?: number
  surrender?: boolean
  remake?: boolean
  noob?: Record<string, unknown>
  carry?: Record<string, unknown>
}

export interface FakeRiotApi {
  matches: FakeMatch[]
  soloRank: { tier: string; rank: string; leaguePoints: number } | null
  failure: { status: number; headers?: Record<string, string>; times?: number } | null
  requestedUrls: string[]
}

export function stubRiotApi(matches: FakeMatch[] = []): FakeRiotApi {
  const api: FakeRiotApi = { matches, soloRank: null, failure: null, requestedUrls: [] }

  vi.stubGlobal('fetch', async (input: string) => {
    const url = new URL(input)
    api.requestedUrls.push(url.href)
    return takeFailure(api) ?? Response.json(getBody(api, url))
  })

  return api
}

function takeFailure(api: FakeRiotApi): Response | null {
  if (!api.failure) return null

  const { status, headers, times = Infinity } = api.failure
  api.failure = times > 1 ? { status, headers, times: times - 1 } : null
  return new Response('{}', { status, headers })
}

function getBody(api: FakeRiotApi, url: URL): unknown {
  if (url.pathname.endsWith('/ids')) return listMatchIds(api, url.searchParams)
  if (url.pathname.includes('/league/v4/entries/by-puuid/')) return listLeagueEntries(api)
  if (url.pathname.includes('/accounts/by-riot-id/')) {
    return { puuid: NOOB_PUUID, gameName: 'Noob', tagLine: 'EUW' }
  }

  const match = api.matches.find(({ id }) => url.pathname.endsWith(`/matches/${id}`))
  if (!match) throw new Error(`Unexpected Riot API call: ${url.href}`)
  return toMatchDto(match)
}

/** Match-v5 renvoie les parties de la plus récente à la plus ancienne. */
function listMatchIds(api: FakeRiotApi, params: URLSearchParams): string[] {
  const start = Number(params.get('start') ?? 0)
  const count = Number(params.get('count') ?? 20)
  const startTimeMs = Number(params.get('startTime') ?? 0) * 1000

  return api.matches
    .filter(({ startedAt }) => startedAt.getTime() >= startTimeMs)
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime())
    .map(({ id }) => id)
    .slice(start, start + count)
}

function listLeagueEntries({ soloRank }: FakeRiotApi): unknown[] {
  const flexEntry = { queueType: 'RANKED_FLEX_SR', tier: 'IRON', rank: 'IV', leaguePoints: 1 }
  return soloRank ? [flexEntry, { queueType: 'RANKED_SOLO_5x5', ...soloRank }] : [flexEntry]
}

function toMatchDto(match: FakeMatch): unknown {
  const duration = match.duration ?? 1800
  const startedAt = match.startedAt.getTime()

  return {
    metadata: { matchId: match.id },
    info: {
      gameId: 1,
      gameCreation: startedAt,
      gameStartTimestamp: startedAt,
      gameEndTimestamp: startedAt + duration * 1000,
      gameDuration: duration,
      gameMode: 'CLASSIC',
      queueId: match.queueId ?? RANKED_SOLO_QUEUE_ID,
      participants: [
        toParticipantDto(NOOB_PUUID, match, match.noob),
        toParticipantDto(CARRY_PUUID, match, match.carry),
      ],
    },
  }
}

function toParticipantDto(puuid: string, match: FakeMatch, overrides = {}): unknown {
  return {
    puuid,
    summonerId: `summoner-${puuid}`,
    championId: 157,
    championName: 'Yasuo',
    teamPosition: 'MIDDLE',
    teamId: 100,
    kills: 4,
    deaths: 4,
    assists: 4,
    win: match.win ?? true,
    gameEndedInSurrender: match.surrender ?? false,
    gameEndedInEarlySurrender: match.remake ?? false,
    ...overrides,
  }
}
