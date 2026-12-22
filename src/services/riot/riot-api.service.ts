/**
 * Client de l'API Riot Games (Account-v1, Match-v5, League-v4)
 *
 * Toute erreur est propagée sous forme de RiotApiError : un appelant ne doit
 * jamais confondre "aucune donnée" et "l'API n'a pas répondu".
 */

import { readConfigValue } from '../config/read-config.js'
import type { RankInfo } from '../../types/player.js'
import type { State } from '../../types/state.js'
import { logWarn } from '../../utils/discord-logger.js'

const REGIONAL_BASE_URL = 'https://europe.api.riotgames.com'
const DEFAULT_PLATFORM = 'EUW1'
const RANKED_SOLO_QUEUE_TYPE = 'RANKED_SOLO_5x5'

const MATCH_IDS_PAGE_SIZE = 100
const REQUEST_TIMEOUT_MS = 10_000
const MAX_RATE_LIMIT_RETRIES = 3
const DEFAULT_RETRY_AFTER_SECONDS = 10

const HTTP_NOT_FOUND = 404
const HTTP_TOO_MANY_REQUESTS = 429
const INVALID_KEY_STATUSES = [401, 403]

export interface RiotAccount {
  puuid: string
  gameName: string
  tagLine: string
}

export interface MatchParticipant {
  puuid: string
  summonerId: string
  championId: number
  championName: string
  teamPosition: string
  kills: number
  deaths: number
  assists: number
  pentaKills: number
  quadraKills: number
  tripleKills: number
  firstBloodKill: boolean
  largestKillingSpree: number
  win: boolean
  teamId: number
}

export interface MatchInfo {
  matchId: string
  gameId: number
  gameCreation: number
  gameStartTimestamp: number
  gameEndTimestamp: number
  gameDuration: number
  gameMode: string
  queueId: number
  gameEndedInEarlySurrender: boolean // true = remake
  gameEndedInSurrender: boolean
  participants: MatchParticipant[]
}

/** Participant tel que renvoyé par Match-v5 : les drapeaux de surrender sont ici, pas dans `info`. */
interface MatchParticipantDto extends MatchParticipant {
  gameEndedInEarlySurrender?: boolean
  gameEndedInSurrender?: boolean
}

interface MatchDto {
  metadata: { matchId: string }
  info: Omit<
    MatchInfo,
    'matchId' | 'participants' | 'gameEndedInEarlySurrender' | 'gameEndedInSurrender'
  > & { participants: MatchParticipantDto[] }
}

interface LeagueEntryDto {
  queueType: string
  tier: RankInfo['tier']
  rank: NonNullable<RankInfo['division']>
  leaguePoints: number
}

export class RiotApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null = null
  ) {
    super(message)
    this.name = 'RiotApiError'
  }
}

export class RiotApiService {
  constructor(private readonly config: State['config']) {}

  /**
   * Récupère un compte par Riot ID (gameName#tagLine)
   * @throws RiotApiError si le compte n'existe pas ou si l'API échoue
   */
  async getAccountByRiotId(gameName: string, tagLine: string): Promise<RiotAccount> {
    const path = `${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`
    const url = `${REGIONAL_BASE_URL}/riot/account/v1/accounts/by-riot-id/${path}`

    try {
      const account = await this.request<RiotAccount>(url)
      return { puuid: account.puuid, gameName: account.gameName, tagLine: account.tagLine }
    } catch (error) {
      if (error instanceof RiotApiError && error.status === HTTP_NOT_FOUND) {
        throw new RiotApiError(
          `Le compte Riot ${gameName}#${tagLine} n'existe pas.`,
          HTTP_NOT_FOUND
        )
      }
      throw error
    }
  }

  /**
   * Récupère les derniers match IDs d'un joueur, du plus récent au plus ancien
   * @param queue - Filtre de queue (ex: 420 pour la ranked solo/duo)
   */
  async getRecentMatchIds(puuid: string, count: number = 5, queue?: number): Promise<string[]> {
    return this.requestMatchIds(puuid, { start: 0, count, queue })
  }

  /**
   * Récupère tous les match IDs d'un joueur depuis une date, page par page
   */
  async getMatchIdsSince(puuid: string, since: Date, queue?: number): Promise<string[]> {
    const startTime = Math.floor(since.getTime() / 1000)
    const matchIds: string[] = []
    let page: string[]

    do {
      page = await this.requestMatchIds(puuid, {
        start: matchIds.length,
        count: MATCH_IDS_PAGE_SIZE,
        queue,
        startTime,
      })
      matchIds.push(...page)
    } while (page.length === MATCH_IDS_PAGE_SIZE)

    return matchIds
  }

  async getMatchDetails(matchId: string): Promise<MatchInfo> {
    const match = await this.request<MatchDto>(
      `${REGIONAL_BASE_URL}/lol/match/v5/matches/${matchId}`
    )
    return toMatchInfo(match)
  }

  /**
   * Récupère le rang solo/duo d'un joueur
   * @returns null si le joueur n'est pas classé
   */
  async getRankByPuuid(puuid: string): Promise<RankInfo | null> {
    const url = `${this.getPlatformBaseUrl()}/lol/league/v4/entries/by-puuid/${puuid}`
    const entries = await this.request<LeagueEntryDto[]>(url)
    const soloEntry = entries.find((entry) => entry.queueType === RANKED_SOLO_QUEUE_TYPE)

    if (!soloEntry) return null

    return { tier: soloEntry.tier, division: soloEntry.rank, lp: soloEntry.leaguePoints }
  }

  private async requestMatchIds(
    puuid: string,
    query: { start: number; count: number; queue?: number; startTime?: number }
  ): Promise<string[]> {
    const params = new URLSearchParams()
    for (const [name, value] of Object.entries(query)) {
      if (value !== undefined) params.set(name, String(value))
    }
    return this.request<string[]>(
      `${REGIONAL_BASE_URL}/lol/match/v5/matches/by-puuid/${puuid}/ids?${params}`
    )
  }

  /**
   * Exécute une requête en respectant le Retry-After de Riot en cas de rate limit
   */
  private async request<T>(url: string): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(url, {
        headers: { 'X-Riot-Token': this.getApiKey() },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })

      if (response.ok) return (await response.json()) as T

      if (response.status !== HTTP_TOO_MANY_REQUESTS) throw toRiotApiError(response)

      if (attempt === MAX_RATE_LIMIT_RETRIES) {
        await logWarn('🚨 RATE LIMIT RIOT API', `Abandon après ${attempt} tentatives.`)
        throw new RiotApiError(
          'Trop de requêtes API Riot. Réessayez dans quelques instants.',
          HTTP_TOO_MANY_REQUESTS
        )
      }

      await waitSeconds(getRetryAfterSeconds(response))
    }
  }

  private getPlatformBaseUrl(): string {
    const region = 'region' in this.config ? this.config.region : DEFAULT_PLATFORM
    return `https://${(region || DEFAULT_PLATFORM).toLowerCase()}.api.riotgames.com`
  }

  private getApiKey(): string {
    const apiKey = readConfigValue(this.config, 'riotApiKey')
    if (!apiKey) {
      throw new RiotApiError('Clé API Riot non configurée. Utilisez /key set pour la définir.')
    }
    return apiKey
  }
}

function toMatchInfo({ metadata, info }: MatchDto): MatchInfo {
  return {
    matchId: metadata.matchId,
    gameId: info.gameId,
    gameCreation: info.gameCreation,
    gameStartTimestamp: info.gameStartTimestamp,
    gameEndTimestamp: info.gameEndTimestamp,
    gameDuration: info.gameDuration,
    gameMode: info.gameMode,
    queueId: info.queueId,
    gameEndedInEarlySurrender: info.participants.some((p) => p.gameEndedInEarlySurrender === true),
    gameEndedInSurrender: info.participants.some((p) => p.gameEndedInSurrender === true),
    participants: info.participants.map(toMatchParticipant),
  }
}

function toMatchParticipant(participant: MatchParticipantDto): MatchParticipant {
  return {
    puuid: participant.puuid,
    summonerId: participant.summonerId,
    championId: participant.championId,
    championName: participant.championName,
    teamPosition: participant.teamPosition || 'UNKNOWN',
    kills: participant.kills,
    deaths: participant.deaths,
    assists: participant.assists,
    pentaKills: participant.pentaKills ?? 0,
    quadraKills: participant.quadraKills ?? 0,
    tripleKills: participant.tripleKills ?? 0,
    firstBloodKill: participant.firstBloodKill ?? false,
    largestKillingSpree: participant.largestKillingSpree ?? 0,
    win: participant.win,
    teamId: participant.teamId,
  }
}

function toRiotApiError(response: Response): RiotApiError {
  if (INVALID_KEY_STATUSES.includes(response.status)) {
    return new RiotApiError(
      'Clé API Riot invalide ou expirée. Utilisez /key set pour la mettre à jour.',
      response.status
    )
  }
  return new RiotApiError(`Erreur API Riot: ${response.status}`, response.status)
}

function getRetryAfterSeconds(response: Response): number {
  const seconds = Number(response.headers.get('Retry-After'))
  return seconds > 0 ? seconds : DEFAULT_RETRY_AFTER_SECONDS
}

function waitSeconds(seconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, seconds * 1000))
}
