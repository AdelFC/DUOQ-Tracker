/**
 * Handler pour /admin recalculate
 * Rejoue tout l'historique du challenge avec le barème de scoring actuel
 */

import type { Message, Response } from '../../types/message.js'
import { MessageType } from '../../types/message.js'
import type { Duo } from '../../types/duo.js'
import type { State } from '../../types/state.js'
import { getChallengeWindow } from '../../services/games/challenge-window.js'
import { resolveDuoPlayers, type DuoPlayers } from '../../services/games/duo-players.js'
import { recalculateDuos, type RecalculationResult } from '../../services/games/recalculation.js'

const ERROR_COLOR = 0xff0000
const SUCCESS_COLOR = 0x00ff00
const FRENCH_DATE_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/

interface RecalculatePayload {
  startDate?: string | null
  team?: string | null
}

export async function handleRecalculate(
  message: Message,
  state: State,
  responses: Response[]
): Promise<void> {
  const { startDate, team } = (message.payload ?? {}) as RecalculatePayload

  try {
    if (!state.riotService) throw new Error('Service Riot non disponible')

    const window = getChallengeWindow(state.config)
    const start = startDate ? parseFrenchDate(startDate) : window.start
    if (!start) {
      throw new Error('Aucune date de début : précisez start-date ou configurez /setup event.')
    }

    const duos = selectDuos(state, team)
    const result = await recalculateDuos(state, state.riotService, duos, { ...window, start })

    responses.push(buildSuccessResponse(message, start, duos, result))
  } catch (error) {
    console.error('[Recalculate] Error:', error)
    responses.push(buildErrorResponse(message, error))
  }
}

function parseFrenchDate(value: string): Date {
  const parts = FRENCH_DATE_PATTERN.exec(value.trim())
  if (!parts) throw new Error(`Date invalide "${value}". Format attendu : JJ/MM/AAAA.`)

  const [day, month, year] = parts.slice(1).map(Number) as [number, number, number]
  const date = new Date(year, month - 1, day)
  if (date.getMonth() !== month - 1) throw new Error(`Date invalide "${value}".`)

  return date
}

function selectDuos(state: State, teamName?: string | null): DuoPlayers[] {
  const allDuos = Array.from(state.duos.values())
  const selectedDuos = teamName ? [findDuoByName(allDuos, teamName)] : allDuos
  if (selectedDuos.length === 0) throw new Error('Aucun duo enregistré')

  return selectedDuos
    .map((duo) => resolveDuoPlayers(state, duo))
    .filter((players) => players !== null)
}

function findDuoByName(duos: Duo[], teamName: string): Duo {
  const duo = duos.find(({ name }) => name.toLowerCase() === teamName.toLowerCase())
  if (duo) return duo

  const availableTeams = duos.map(({ name }) => `• ${name}`).join('\n')
  throw new Error(
    `Aucune team trouvée avec le nom "${teamName}"\n\nTeams disponibles:\n${availableTeams}`
  )
}

function buildSuccessResponse(
  message: Message,
  start: Date,
  duos: DuoPlayers[],
  { gameCount, approximatedRankCount }: RecalculationResult
): Response {
  const rankWarning =
    approximatedRankCount > 0
      ? `\n\n⚠️ ${approximatedRankCount} partie(s) sans rang historique : multiplicateur peak elo approximatif.`
      : ''

  return {
    type: MessageType.SUCCESS,
    targetId: message.sourceId,
    content: JSON.stringify({
      title: '✅ Recalcul terminé',
      description: `Les scores ont été recalculés avec le barème actuel.\nLes points ajoutés via /add-points sont à réattribuer.${rankWarning}`,
      fields: [
        { name: 'Période', value: `Depuis le ${start.toLocaleDateString('fr-FR')}`, inline: false },
        { name: 'Games rescorées', value: `${gameCount} match(s)`, inline: true },
        { name: 'Teams', value: duos.map(({ duo }) => duo.name).join(', '), inline: true },
      ],
      color: SUCCESS_COLOR,
    }),
    ephemeral: true,
  }
}

function buildErrorResponse(message: Message, error: unknown): Response {
  const reason = error instanceof Error ? error.message : 'Erreur inconnue'

  return {
    type: MessageType.ERROR,
    targetId: message.sourceId,
    content: JSON.stringify({
      title: 'Recalcul annulé',
      description: `${reason}\n\nAucun score n'a été modifié.`,
      color: ERROR_COLOR,
    }),
    ephemeral: true,
  }
}
