import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PersistenceService } from '../../services/persistence.service.js'
import { pollDuo } from '../../services/games/game-recorder.js'
import { createChallenge, hoursAfterStart } from '../fixtures/challenge.js'
import { stubRiotApi } from '../fixtures/riot-api.js'

describe('PersistenceService', () => {
  let dataDir: string

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), 'duoq-'))
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    rmSync(dataDir, { recursive: true })
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('should restore players, duos and games after a restart', async () => {
    stubRiotApi([{ id: 'EUW1_1', startedAt: hoursAfterStart(1) }])
    const before = createChallenge()
    await pollDuo(before.state, before.riotService, before)
    await new PersistenceService(before.state, dataDir).save()

    const after = createChallenge()
    const isLoaded = await new PersistenceService(after.state, dataDir).load()

    expect(isLoaded).toBe(true)
    expect(after.state.players).toEqual(before.state.players)
    expect(after.state.duos).toEqual(before.state.duos)
    expect(after.state.games).toEqual(before.state.games)
  })

  it('should start fresh when nothing was saved', async () => {
    expect(await new PersistenceService(createChallenge().state, dataDir).load()).toBe(false)
  })

  it('should fall back to the backup when the save is corrupted', async () => {
    const service = new PersistenceService(createChallenge().state, dataDir)
    await service.save()
    await service.save()
    writeFileSync(path.join(dataDir, 'state.json'), '{ corrupted')

    expect(await service.load()).toBe(true)
  })

  it('should refuse to start rather than overwrite unreadable data', async () => {
    writeFileSync(path.join(dataDir, 'state.json'), '{ corrupted')

    await expect(new PersistenceService(createChallenge().state, dataDir).load()).rejects.toThrow(
      'Sauvegarde illisible'
    )
  })
})
