/**
 * Rappelle aux développeurs, par message privé, de renouveler la clé API Riot
 * avant son expiration. La clé elle-même n'est jamais envoyée.
 */

import schedule from 'node-schedule'
import type { Client } from 'discord.js'
import type { State } from '../types/state.js'
import { readConfigValue } from './config/index.js'

const EVERY_HOUR = '0 * * * *'
const HOUR_MS = 60 * 60 * 1000

interface Reminder {
  keyAgeHours: number
  title: string
  body: string
}

/** Paliers par âge croissant de la clé */
const REMINDERS: Reminder[] = [
  {
    keyAgeHours: 22,
    title: '⏰ **Rappel Clé API Riot**',
    body: 'La clé API a **22 heures**. Elle expirera dans **2 heures**.',
  },
  {
    keyAgeHours: 23,
    title: '⏰ **Rappel Clé API Riot**',
    body: 'La clé API a **23 heures**. Elle expirera dans **1 heure**.',
  },
  {
    keyAgeHours: 23.5,
    title: '⚠️ **WARNING - Clé API Riot**',
    body: 'La clé API a **23h30**. Elle expirera dans **30 minutes** !',
  },
  {
    keyAgeHours: 24,
    title: '🚨 **CRITIQUE - Clé API Riot EXPIRÉE**',
    body: 'La clé API a **24 heures** : le tracking des parties est probablement **interrompu**.',
  },
]

export class ApiKeyReminderService {
  private job: schedule.Job | null = null

  constructor(
    private client: Client,
    private state: State
  ) {}

  start(): void {
    this.stop()
    this.job = schedule.scheduleJob(EVERY_HOUR, () => this.checkApiKeyAge())
    console.log('⏰ API key reminder service started (checks every hour)')
  }

  stop(): void {
    if (!this.job) return

    this.job.cancel()
    this.job = null
    console.log('⏰ API key reminder service stopped')
  }

  isRunning(): boolean {
    return this.job !== null
  }

  /**
   * Envoie le rappel du palier atteint, une seule fois par palier
   */
  async checkApiKeyAge(): Promise<void> {
    const updatedAt = readConfigValue(this.state.config, 'riotApiKeyUpdatedAt')
    if (!updatedAt) return

    const reachedCount = countReachedReminders(new Date(updatedAt))
    const reminder = REMINDERS[reachedCount - 1]
    if (!reminder || this.getSentReminders().length >= reachedCount) return

    if (this.state.devs.size === 0) {
      console.warn('⚠️ API key reminder: No devs registered')
      return
    }

    this.markAsSent(reachedCount)
    await this.sendToDevs(formatReminder(reminder))
  }

  private getSentReminders(): string[] {
    const sentReminders = readConfigValue(this.state.config, 'riotApiKeyReminders')
    return sentReminders ? JSON.parse(sentReminders) : []
  }

  /** Les paliers sautés, bot arrêté par exemple, comptent comme envoyés. */
  private markAsSent(reachedCount: number): void {
    if (!('setSync' in this.state.config)) return

    const sentReminders = this.getSentReminders()
    while (sentReminders.length < reachedCount) {
      sentReminders.push(new Date().toISOString())
    }
    this.state.config.setSync('riotApiKeyReminders', JSON.stringify(sentReminders))
  }

  private async sendToDevs(content: string): Promise<void> {
    for (const { userId } of this.state.devs.values()) {
      try {
        const user = await this.client.users.fetch(userId)
        await user.send(content)
      } catch (error) {
        console.error(`❌ Failed to send API key reminder to dev ${userId}:`, error)
      }
    }
  }
}

function countReachedReminders(updatedAt: Date): number {
  const keyAgeHours = (Date.now() - updatedAt.getTime()) / HOUR_MS
  return REMINDERS.filter((reminder) => keyAgeHours >= reminder.keyAgeHours).length
}

function formatReminder({ title, body }: Reminder): string {
  return `${title}\n\n${body}\n\n📝 Commande : \`/key set\``
}
