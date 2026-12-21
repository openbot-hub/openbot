import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/messaging";

export const messages = {
  "messaging.help.invalid_token":
    "Slack більше не приймає OpenBot у цьому робочому просторі. Можливо, його видалили. Підключи робочий простір знову.",
  "messaging.help.secret_storage_unavailable":
    "OpenBot не може прочитати збережені токени на цьому комп’ютері. Від’єднай робочий простір і підключи його знову.",
  "messaging.help.relay_unavailable":
    "OpenBot не може отримувати події Slack на цьому комп’ютері. Увійди в обліковий запис, задай назву цього комп’ютера в Налаштуваннях сервера й тримай OpenBot відкритим.",
  "messaging.help.not_linked":
    "Цей робочий простір не пов’язаний із цим сервером. Натисни «Перепідключити», щоб зв’язати його.",
  "messaging.discordHelp.invalid_token":
    "Discord більше не приймає OpenBot на цьому сервері Discord. Можливо, його видалили. Підключи сервер Discord знову.",
  "messaging.discordHelp.secret_storage_unavailable":
    "OpenBot не може прочитати збережені токени на цьому комп’ютері. Від’єднай сервер Discord і підключи його знову.",
  "messaging.discordHelp.relay_unavailable":
    "OpenBot не може отримувати події Discord на цьому комп’ютері. Увійди в обліковий запис, задай назву цього комп’ютера в Налаштуваннях сервера й тримай OpenBot відкритим.",
  "messaging.discordHelp.not_linked":
    "Цей сервер Discord не пов’язаний із цим сервером OpenBot. Натисни «Перепідключити», щоб зв’язати його.",
} as const satisfies PartialTranslation<typeof source>;
