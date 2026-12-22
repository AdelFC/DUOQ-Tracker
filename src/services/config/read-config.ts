import type { State } from '../../types/state.js'
import type { ConfigKey } from './types.js'

/**
 * Lit une valeur de configuration, que le state porte un ConfigService
 * ou l'ancien objet Config.
 */
export function readConfigValue(config: State['config'], key: ConfigKey): string | null {
  if (config && 'getSync' in config) {
    return config.getSync(key)
  }

  const value = (config as unknown as Record<string, unknown> | undefined)?.[key]
  return typeof value === 'string' ? value : null
}
