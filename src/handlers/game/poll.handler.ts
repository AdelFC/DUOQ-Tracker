/**
 * Handler pour /poll : vérification manuelle des parties terminées
 *
 * Même traitement que l'auto-poll, les résultats sont renvoyés dans le channel
 * de la commande.
 */

import type { Message, Response } from '../../types/message.js'
import { MessageType } from '../../types/message.js'
import type { State } from '../../types/state.js'
import { formatError } from '../../formatters/embeds.js'
import { formatScoredGame } from '../../formatters/scored-game.js'
import { resolveDuoPlayers } from '../../services/games/duo-players.js'
import { pollDuo } from '../../services/games/game-recorder.js'

const INFO_COLOR = 0x5865f2

interface PollSummary {
  scored: number
  alreadyTracked: number
  failed: number
}

export async function pollGamesHandler(
  msg: Message,
  state: State,
  responses: Response[]
): Promise<void> {
  if (state.duos.size === 0) {
    pushInfo(msg, responses, formatError({ error: 'Aucun duo enregistré à tracker.' }))
    return
  }

  if (!state.riotService) {
    pushInfo(msg, responses, formatError({ error: 'Service Riot non disponible.' }))
    return
  }

  const summary: PollSummary = { scored: 0, alreadyTracked: 0, failed: 0 }

  for (const duo of state.duos.values()) {
    const players = resolveDuoPlayers(state, duo)
    if (!players) continue

    try {
      const { scoredGames, alreadyTrackedCount } = await pollDuo(state, state.riotService, players)
      summary.scored += scoredGames.length
      summary.alreadyTracked += alreadyTrackedCount

      for (const scoredGame of scoredGames) {
        responses.push({
          type: MessageType.GAME_SCORED,
          targetId: msg.sourceId,
          content: JSON.stringify(formatScoredGame(scoredGame)),
          ephemeral: false,
        })
      }
    } catch (error) {
      summary.failed += 1
      console.error(`[Poll] Error polling duo ${duo.id}:`, error)
    }
  }

  pushInfo(msg, responses, {
    title: '🔍 Polling terminé',
    description: formatSummary(summary),
    color: INFO_COLOR,
  })
}

function formatSummary({ scored, alreadyTracked, failed }: PollSummary): string {
  const summary = `Polling terminé : ${scored} nouveau(x) match(s) scoré(s), ${alreadyTracked} déjà tracké(s).`
  return failed > 0 ? `${summary}\n⚠️ ${failed} duo(s) non vérifié(s) : erreur API Riot.` : summary
}

function pushInfo(msg: Message, responses: Response[], embed: object): void {
  responses.push({
    type: MessageType.INFO,
    targetId: msg.sourceId,
    content: JSON.stringify(embed),
    ephemeral: true,
  })
}
