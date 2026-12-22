/**
 * Auto Poll Service
 *
 * Détecte et score en continu les parties terminées de chaque duo,
 * puis publie le résultat dans le channel tracker.
 */

import type { Client } from 'discord.js'
import type { State } from '../types/state.js'
import type { RiotApiService } from './riot/riot-api.service.js'
import type { ScoredGame } from './games/game-recorder.js'
import type { Duo } from '../types/duo.js'
import { toEmbedBuilder } from '../formatters/embed-builder.js'
import { formatScoredGame } from '../formatters/scored-game.js'
import { logError } from '../utils/discord-logger.js'
import { readConfigValue } from './config/read-config.js'
import { resolveDuoPlayers } from './games/duo-players.js'
import { pollDuo } from './games/game-recorder.js'
import { calculatePollingInterval } from './polling-interval.js'

export class AutoPollService {
  private timeoutId: NodeJS.Timeout | null = null
  private running = false
  private lastErrorByDuo = new Map<number, string>()

  constructor(
    private client: Client,
    private state: State,
    private riotService: RiotApiService
  ) {}

  start(): void {
    if (this.running) {
      console.log('[AutoPoll] Already running')
      return
    }

    this.running = true
    console.log(`[AutoPoll] Started - ${this.state.duos.size} duo(s)`)
    void this.runCycle()
  }

  stop(): void {
    if (!this.running) return

    this.running = false
    if (this.timeoutId) clearTimeout(this.timeoutId)
    this.timeoutId = null
    console.log('[AutoPoll] Stopped')
  }

  isRunning(): boolean {
    return this.running
  }

  /**
   * Vérifie tous les duos une fois
   */
  async poll(): Promise<void> {
    for (const duo of this.state.duos.values()) {
      await this.pollOneDuo(duo)
    }
  }

  /** Le cycle suivant n'est planifié qu'une fois le précédent terminé. */
  private async runCycle(): Promise<void> {
    await this.poll()
    if (!this.running) return

    const intervalMs = calculatePollingInterval(this.state.duos.size)
    this.timeoutId = setTimeout(() => void this.runCycle(), intervalMs)
  }

  private async pollOneDuo(duo: Duo): Promise<void> {
    const players = resolveDuoPlayers(this.state, duo)
    if (!players) return

    try {
      const { scoredGames } = await pollDuo(this.state, this.riotService, players)
      this.lastErrorByDuo.delete(duo.id)

      for (const scoredGame of scoredGames) {
        console.log(`[AutoPoll] Scored ${scoredGame.gameData.matchId} for duo ${duo.name}`)
        await this.notify(scoredGame)
      }
    } catch (error) {
      await this.reportError(duo, error)
    }
  }

  /** Une panne qui dure n'est signalée qu'une fois sur Discord. */
  private async reportError(duo: Duo, error: unknown): Promise<void> {
    const message = error instanceof Error ? error.message : String(error)
    if (this.lastErrorByDuo.get(duo.id) === message) return

    this.lastErrorByDuo.set(duo.id, message)
    await logError(`Erreur polling duo ${duo.name} (ID: ${duo.id})`, error)
  }

  private async notify(scoredGame: ScoredGame): Promise<void> {
    const trackerChannelId = readConfigValue(this.state.config, 'trackerChannelId')
    if (!trackerChannelId) return

    try {
      const channel = await this.client.channels.fetch(trackerChannelId)
      if (channel?.isSendable()) {
        await channel.send({ embeds: [toEmbedBuilder(formatScoredGame(scoredGame))] })
      }
    } catch (error) {
      console.error('[AutoPoll] Error sending scoring notification:', error)
    }
  }
}
