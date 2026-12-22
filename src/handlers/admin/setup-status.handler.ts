/**
 * Handler pour /setup status
 * Affiche la configuration actuelle du challenge
 */

import type { Message, Response } from '../../types/message.js'
import { readConfigValue } from '../../services/config/index.js'
import { MessageType } from '../../types/message.js'
import type { State } from '../../types/state.js'
import { formatSetupStatus } from '../../formatters/embeds.js'

export async function handleSetupStatus(
  message: Message,
  state: State,
  responses: Response[]
): Promise<void> {
  // Récupérer la configuration
  const generalChannelId = readConfigValue(state.config, 'generalChannelId')
  const trackerChannelId = readConfigValue(state.config, 'trackerChannelId')
  const devChannelId = readConfigValue(state.config, 'devChannelId')
  const eventStartDate = readConfigValue(state.config, 'eventStartDate')
  const eventEndDate = readConfigValue(state.config, 'eventEndDate')
  const eventTimezone = readConfigValue(state.config, 'eventTimezone') ?? 'Europe/Paris'
  const riotApiKey = readConfigValue(state.config, 'riotApiKey')

  // Vérifier si l'événement est actif
  let isActive = false
  if (eventStartDate && eventEndDate) {
    const now = new Date()
    const start = new Date(eventStartDate)
    const end = new Date(eventEndDate)
    isActive = now >= start && now <= end
  }

  // Formater les dates
  const startDate = eventStartDate ? new Date(eventStartDate) : undefined
  const endDate = eventEndDate ? new Date(eventEndDate) : undefined

  // Compter les stats
  const playerCount = state.players.size
  const duoCount = state.duos.size
  const gameCount = state.games.size

  const embed = formatSetupStatus({
    hasChannels: !!(generalChannelId && trackerChannelId && devChannelId),
    hasEvent: !!(eventStartDate && eventEndDate),
    generalChannelId: generalChannelId ?? undefined,
    trackerChannelId: trackerChannelId ?? undefined,
    devChannelId: devChannelId ?? undefined,
    startDate,
    endDate,
    timezone: eventTimezone,
    isActive,
    playerCount,
    duoCount,
    gameCount,
    hasApiKey: !!riotApiKey,
  })

  responses.push({
    type: MessageType.INFO,
    targetId: message.sourceId,
    content: JSON.stringify(embed),
    ephemeral: false,
  })
}
