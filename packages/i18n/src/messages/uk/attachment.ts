import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/attachment";

export const messages = {
  "attachment.openFile": "Відкрити файл",
  "attachment.preview": "Попередній перегляд {name}",
  "attachment.notFound": "Файл не знайдено",
  "attachment.download": "Завантажити {name}",
  "attachment.downloadProgress": "{received} із {total}",
  "attachment.stopDownload": "Зупинити завантаження {name}, {percent}%",
  "attachment.downloadFailed": "Помилка завантаження",
  "attachment.retryDownload": "Повторити завантаження {name}",
  "attachment.open": "Відкрити {name}",
  "attachment.loadMedia": "Відтворити {name}",
  "attachment.previewUnavailable": "Попередній перегляд недоступний.",
  "attachment.error.preview": "Не вдалося переглянути {name}. Спробуй ще раз.",
  "attachment.error.download": "Не вдалося завантажити вкладення. Спробуй ще раз.",
  "attachment.error.open": "Не вдалося відкрити або зберегти це вкладення. Спробуй ще раз.",
  "attachment.error.openFile": "Не вдалося відкрити цей файл. Спробуй ще раз.",
  "attachment.error.fileFallback": "Файл",
  "attachment.error.fileNotFound": "Файл «{name}» не знайдено за цим шляхом. Можливо, його переміщено або видалено.",
  "attachment.error.linkBesideOriginal":
    "Це посилання відносне до початкового файлу, а вкладення не зберігає його папку. Попроси агента надіслати також зв’язаний файл або відкрий початковий файл із папки агента.",
  "attachment.error.previewFile": "Не вдалося переглянути «{name}». Спробуй ще раз.",
} as const satisfies PartialTranslation<typeof source>;
