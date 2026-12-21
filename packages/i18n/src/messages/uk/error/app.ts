import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/app";

export const messages = {
  "error.app.externalLinkProtocol": "У зовнішньому браузері можна відкривати лише посилання HTTP(S).",
  "error.app.notificationsUnsupported": "Ця система не підтримує сповіщення на робочому столі.",
  "error.app.notificationSettingsMissing": "У цій системі немає сторінки налаштувань сповіщень.",
  "error.app.notReady": "OpenBot ще не готовий.",
  "error.app.macSecureStorageUnavailable": "Захищене сховище macOS недоступне.",
  "error.app.secretStorageUnavailable": "Системне сховище секретів недоступне.",
  "error.app.remoteIdentityUnavailable": "Ідентифікатор віддаленого хоста недоступний.",
  "error.app.iceServersMissing": "Remote Signal ще не надав ICE-сервери.",
  "error.app.finishLocalTest": "Заверши локальний тест перед перемиканням дисплеїв.",
  "error.app.windowBlockedBySecuritySoftware":
    "Імовірно, антивірус або захисне ПЗ на цьому комп’ютері заблокувало вікно OpenBot. У налаштуваннях захисного ПЗ (наприклад, Kaspersky) додай OpenBot.exe до довірених програм, а потім знову запусти OpenBot.",
} as const satisfies PartialTranslation<typeof source>;
