import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/share";

export const messages = {
  "mobile.share.signInTitle": "Увійди, щоб поділитися",
  "mobile.share.signInDescription":
    "Відскануй QR-код в OpenBot на комп’ютері. Тоді зможеш обрати агента або канал, якому надійде цей вміст.",
  "mobile.share.reading": "Читання вмісту…",
  "mobile.share.readFailedTitle": "Помилка читання вмісту",
  "mobile.share.readFailed": "Не вдалося прочитати вміст в OpenBot. Поділися ним ще раз.",
  "mobile.share.content": "Вміст",
  "mobile.share.footer":
    "Чат відкриється з цим вмістом у полі повідомлення. Ти самостійно вирішуєш, коли його надіслати.",
  "mobile.share.sendFooter": "OpenBot надішле цей вміст і відкриє чат.",
  "mobile.share.lastUsed": "Нещодавні",
  "mobile.share.noAgents": "Немає агентів чи каналів",
  "mobile.share.chooseAgent": "Обери чат",
  "mobile.share.action": "Поділися з {name}",
  "mobile.share.extension.send": "Надішли",
  "mobile.share.extension.footer": "OpenBot одразу надішле цей вміст без відкриття застосунку.",
  "mobile.share.extension.message": "Додай повідомлення",
  "mobile.share.extension.sending": "Надсилання для {name}…",
  "mobile.share.extension.sent": "Надіслано для {name}",
  "mobile.share.extension.failed": "Помилка надсилання в OpenBot. Відкрий застосунок і надішли звідти.",
  "mobile.share.extension.unconfirmed":
    "Сервер не підтвердив отримання повідомлення. Перевір чат перед повторним надсиланням.",
  "mobile.share.extension.openApp": "Відкрий OpenBot",
} as const satisfies PartialTranslation<typeof source>;
