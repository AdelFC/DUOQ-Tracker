/**
 * Période du challenge : seules les parties lancées pendant cette période comptent.
 */

import { readConfigValue } from '../config/read-config.js'
import type { State } from '../../types/state.js'

export interface ChallengeWindow {
  start: Date | null
  end: Date | null
}

export function getChallengeWindow(config: State['config']): ChallengeWindow {
  return {
    start: toDate(readConfigValue(config, 'eventStartDate')),
    end: toDate(readConfigValue(config, 'eventEndDate')),
  }
}

export function isWithinWindow(date: Date, { start, end }: ChallengeWindow): boolean {
  if (start && date < start) return false
  if (end && date > end) return false
  return true
}

function toDate(value: string | null): Date | null {
  return value ? new Date(value) : null
}
