import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/preview";

export const messages = {
  "preview.panel.label": "Перегляд файлу",
  "preview.panel.resize": "Змінити розмір панелі перегляду",
  "preview.panel.copy": "Копіювати текст файлу",
  "preview.panel.openExternally": "Відкрити в зовнішній програмі",
  "preview.panel.download": "Завантажити файл",
  "preview.panel.reveal": "Показати файл у Finder",
  "preview.panel.transfer.title": "Завантаження із сервера",
  "preview.panel.transfer.speed": "{size}/с",
  "preview.panel.transfer.timeLeft": "Залишилося {time}",
  "preview.panel.close": "Закрити перегляд файлу",
  "preview.panel.back": "Назад",
  "preview.panel.rawMarkdown": "Показати код Markdown",
  "preview.panel.rawHtml": "Показати код HTML",
  "preview.panel.wrapLines": "Переносити довгі рядки",
  "preview.folder.empty": "Ця папка порожня.",
  "preview.folder.truncated": "Показано лише перші {limit} елементів.",
  "preview.truncated": "Перегляд обрізано після {limit} символів.",
  "preview.unavailable": "Перегляд недоступний.",
  "preview.unsupported.title": "Перегляд недоступний",
  "preview.unsupported.description": "Цей тип файлу можна відкрити у типовій програмі.",
  "preview.unsupported.openExternally": "Відкрити зовні",
  "preview.tooLarge.title": "Файл завеликий для перегляду",
  "preview.tooLarge.description":
    "Перегляд підтримується для файлів до 100 МБ. Можеш відкрити цей файл у типовій програмі.",
  "preview.spreadsheet.readFailed": "Не вдалося прочитати цю таблицю.",
  "preview.spreadsheet.tooLarge":
    "Ця таблиця завелика для перегляду. Відкрий або завантаж файл, щоб побачити її повністю.",
  "preview.spreadsheet.truncated": "Перегляд обмежено першими {rows} рядками та {columns} стовпцями.",
  "preview.spreadsheet.editCell": "Зміни клітинку {cell}",
  "preview.spreadsheet.readCellFailed": "Не вдалося прочитати цю клітинку.",
  "preview.spreadsheet.saveCellFailed": "Не вдалося зберегти цю клітинку.",
  "preview.document.readFailed": "Не вдалося прочитати цей документ.",
  "preview.document.empty": "У цьому документі немає тексту для показу.",
  "preview.document.truncated": "Перегляд обмежено початковою частиною документа.",
} as const satisfies PartialTranslation<typeof source>;
