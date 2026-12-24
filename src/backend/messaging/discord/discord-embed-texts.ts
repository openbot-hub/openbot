import type { DiscordEmbed } from "@openbot/contracts/signal-protocol/discord-api";
import { redactPostText } from "@openbot/logging";

function mapEmbedTexts(embed: DiscordEmbed, change: (text: string) => string): DiscordEmbed {
  const optional = (value: string | undefined) => (value === undefined ? undefined : change(value));
  return {
    title: optional(embed.title),
    description: optional(embed.description),
    url: optional(embed.url),
    color: embed.color,
    timestamp: embed.timestamp,
    author: embed.author && {
      name: change(embed.author.name),
      url: optional(embed.author.url),
      icon_url: optional(embed.author.icon_url),
    },
    footer: embed.footer && { text: change(embed.footer.text), icon_url: optional(embed.footer.icon_url) },
    thumbnail: embed.thumbnail && { url: change(embed.thumbnail.url) },
    image: embed.image && { url: change(embed.image.url) },
    fields: embed.fields?.map((field) => ({
      name: change(field.name),
      value: change(field.value),
      inline: field.inline,
    })),
  };
}

export function redactEmbed(embed: DiscordEmbed): DiscordEmbed {
  return mapEmbedTexts(embed, redactPostText);
}

export function redactionChangesEmbed(embed: DiscordEmbed): boolean {
  let changed = false;
  mapEmbedTexts(embed, (text) => {
    changed ||= redactPostText(text) !== text;
    return text;
  });
  return changed;
}
