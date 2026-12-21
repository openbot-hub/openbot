import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/messaging";

export const messages = {
  "error.messaging.notConnected": "Цей робочий простір Slack не підключено.",
  "error.messaging.unsupported": "Цей комп’ютер не може підключитися до Slack.",
  "error.messaging.relayUnavailable":
    "OpenBot не може отримувати події Slack на цьому комп’ютері. Увійди, дай цьому комп’ютеру назву та спробуй ще раз.",
  "error.messaging.discordNotConnected": "Цей сервер Discord не підключено.",
  "error.messaging.discordUnsupported": "Цей комп’ютер не може підключитися до Discord.",
  "error.messaging.discordRelayUnavailable":
    "OpenBot не може отримувати події Discord на цьому комп’ютері. Увійди, дай цьому комп’ютеру назву та спробуй ще раз.",
  "error.messaging.discordRolesUnsupported": "OpenBot ще не може отримати список ролей Discord. Спробуй пізніше.",
  "error.messaging.telegramNotConnected": "Цей чат Telegram не підключено.",
  "error.messaging.telegramUnsupported": "Цей комп’ютер не може підключитися до Telegram.",
  "error.messaging.telegramRelayUnavailable":
    "OpenBot не може зв’язатися з Telegram на цьому комп’ютері. Увійди, дай цьому комп’ютеру назву та спробуй ще раз.",
  "error.messaging.telegramRelayUnreachable":
    "OpenBot не може підключитися до свого сервісу з цього комп’ютера. Перевір інтернет-з’єднання, VPN, проксі або брандмауер і спробуй ще раз.",
  "error.messaging.telegramRelayCertificate":
    "OpenBot не може встановити захищене з’єднання зі своїм сервісом на цьому комп’ютері. Причиною може бути антивірус, який перевіряє HTTPS-трафік, або неправильні дата й час. Перевір їх і спробуй ще раз.",
  "error.messaging.telegramServiceUnavailable": "OpenBot зараз не може підключити Telegram. Спробуй пізніше.",
  "error.messaging.whatsappNotConnected": "Цей номер WhatsApp не підключено.",
  "error.messaging.whatsappUnsupported": "Цей комп’ютер не може підключитися до WhatsApp.",
  "error.messaging.whatsappTooManySenders": "Один номер WhatsApp може дозволяти до 200 контактів і груп.",
  "error.messaging.whatsappNumberNotFound":
    "Цей номер не має облікового запису WhatsApp. Введи його з кодом країни, наприклад +380 50 123 45 67.",
  "error.messaging.whatsappSenderNotFound": "Цього контакту або групи зараз немає у списку.",
  "error.messaging.whatsappRequestEnded":
    "Цей запит завершився. Попроси людину написати знову, щоб отримати новий код.",
  "error.messaging.whatsappAgentUnsupported": "Цей комп’ютер не може підключити агента WhatsApp.",
  "error.messaging.whatsappAgentAgentMissing": "Цього агента більше немає. Обери іншого агента.",
  "error.messaging.whatsappAgentTokenRefused":
    "WhatsApp не прийняв цей API-ключ. Скопіюй ключ ще раз із WhatsApp → Налаштування → Агенти або створи новий ключ.",
  "error.messaging.whatsappAgentUnreachable":
    "OpenBot зараз не може зв’язатися з WhatsApp. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.messaging.whatsappAgentLimit":
    "WhatsApp дозволяє щонайбільше 5 агентів. Відключи одного тут, а потім підключи новий ключ.",
  "error.messaging.memoryLimit":
    "Підключений робочий простір може мати щонайбільше {limit} спогадів. Спочатку видали один.",
} as const satisfies PartialTranslation<typeof source>;
