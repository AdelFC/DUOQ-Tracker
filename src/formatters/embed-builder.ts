import { EmbedBuilder } from 'discord.js'
import type { DiscordEmbed } from './embeds.js'

const DEFAULT_COLOR = 0x5865f2

export function toEmbedBuilder(embed: DiscordEmbed): EmbedBuilder {
  const builder = new EmbedBuilder()
    .setTitle(embed.title || null)
    .setDescription(embed.description || null)
    .setColor(embed.color || DEFAULT_COLOR)

  if (embed.fields) builder.addFields(embed.fields)
  if (embed.footer) builder.setFooter({ text: embed.footer.text })
  if (embed.timestamp) builder.setTimestamp(embed.timestamp)

  return builder
}
