import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/attachment";

export const messages = {
  "error.attachment.notFound": "Вкладення не знайдено.",
  "error.attachment.fileTooLarge": "Файл перевищує ліміт у 100 МБ.",
  "error.attachment.namedFileTooLarge": "Файл {name} перевищує ліміт у 100 МБ.",
  "error.attachment.emptyFile":
    "Файл {name} порожній або OpenBot не може його прочитати. Збережи файл повторно та прикріпи знову.",
  "error.attachment.totalTooLarge": "Загальний розмір вкладень перевищує ліміт у 250 МБ.",
  "error.attachment.unavailable": "Цей файл більше недоступний.",
  "error.attachment.noApp":
    "На цьому комп’ютері не знайдено програми для відкриття цього файлу. Завантаж його та відкрий через файловий менеджер.",
  "error.attachment.tooMany": "Обери щонайбільше {limit} файлів.",
  "error.attachment.mediaUnsupported":
    "Цей сервер не підтримує вкладення MP3 або MOV. Онови OpenBot на хості та спробуй ще раз.",
  "error.attachment.emlUnsupported": "Цей сервер не підтримує вкладення EML. Онови OpenBot на хості та спробуй ще раз.",
  "error.attachment.zipUnsupported": "Цей сервер не підтримує вкладення ZIP. Онови OpenBot на хості та спробуй ще раз.",
  "error.attachment.mp4Unsupported": "Цей сервер не підтримує вкладення MP4. Онови OpenBot на хості та спробуй ще раз.",
  "error.attachment.svgUnsupported": "Цей сервер не підтримує вкладення SVG. Онови OpenBot на хості та спробуй ще раз.",
  "error.attachment.previewTooLarge": "Файл перевищує ліміт у 100 МБ.",
} as const satisfies PartialTranslation<typeof source>;
