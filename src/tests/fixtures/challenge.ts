/**
 * State d'un challenge avec un duo prêt à jouer, branché sur le vrai client Riot.
 */

import type { State } from '../../types/state.js'
import type { DuoPlayers } from '../../services/games/duo-players.js'
import { ConfigService } from '../../services/config/index.js'
import { RiotApiService } from '../../services/riot/riot-api.service.js'
import { duo, player } from './builders.js'
import { CARRY_PUUID, NOOB_PUUID } from './riot-api.js'

export const CHALLENGE_START = new Date('2025-11-01T00:00:00Z')
export const CHALLENGE_END = new Date('2025-11-30T23:59:59Z')
const HOUR_MS = 60 * 60 * 1000

export interface Challenge extends DuoPlayers {
  state: State
  riotService: RiotApiService
}

export function createChallenge(): Challenge {
  const config = new ConfigService()
  config.setSync('riotApiKey', 'RGAPI-test')
  config.setSync('eventStartDate', CHALLENGE_START.toISOString())
  config.setSync('eventEndDate', CHALLENGE_END.toISOString())

  const noob = createPlayer('noob', NOOB_PUUID)
  const carry = createPlayer('carry', CARRY_PUUID)
  const testDuo = duo('noob', 'carry').withId(1).withName('Les Zinzins').build()
  const riotService = new RiotApiService(config)

  const state: State = {
    players: new Map([noob, carry].map((p) => [p.discordId, p])),
    duos: new Map([[testDuo.id, testDuo]]),
    games: new Map(),
    devs: new Map(),
    config,
    riotService,
  }

  return { state, riotService, duo: testDuo, noob, carry }
}

/** Heure de la n-ième partie du challenge */
export function hoursAfterStart(hours: number): Date {
  return new Date(CHALLENGE_START.getTime() + hours * HOUR_MS)
}

function createPlayer(discordId: string, puuid: string) {
  const testPlayer = player(discordId).withGameName(discordId).withPuuid(puuid).build()
  testPlayer.initialRank = { tier: 'GOLD', division: 'IV', lp: 0 }
  return testPlayer
}
