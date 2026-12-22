/**
 * Intervalle de polling selon le nombre de duos, pour rester sous les limites
 * de l'API Riot (100 requêtes / 2 minutes).
 */

const IDLE_INTERVAL_MS = 60_000
const INTERVAL_TIERS = [
  { maxDuos: 4, intervalMs: 30_000 },
  { maxDuos: 8, intervalMs: 45_000 },
  { maxDuos: 12, intervalMs: 60_000 },
  { maxDuos: 16, intervalMs: 90_000 },
  { maxDuos: 20, intervalMs: 120_000 },
]
const MS_PER_DUO_ABOVE_TIERS = 7_500

export function calculatePollingInterval(duoCount: number): number {
  if (duoCount === 0) return IDLE_INTERVAL_MS

  const tier = INTERVAL_TIERS.find(({ maxDuos }) => duoCount <= maxDuos)
  return tier?.intervalMs ?? duoCount * MS_PER_DUO_ABOVE_TIERS
}
