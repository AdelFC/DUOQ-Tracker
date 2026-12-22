import type { Duo } from '../../types/duo.js'
import type { Player } from '../../types/player.js'
import type { State } from '../../types/state.js'

export interface DuoPlayers {
  duo: Duo
  noob: Player
  carry: Player
}

/**
 * Associe un duo à ses deux joueurs
 * @returns null si un joueur est introuvable ou sans PUUID
 */
export function resolveDuoPlayers(state: State, duo: Duo): DuoPlayers | null {
  const noob = state.players.get(duo.noobId)
  const carry = state.players.get(duo.carryId)

  if (!noob?.puuid || !carry?.puuid) return null

  return { duo, noob, carry }
}
