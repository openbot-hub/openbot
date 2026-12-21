import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/provider";

export const messages = {
  "status.provider.downloadStopped": "Завантаження зупинено. Спробуй ще раз.",
  "status.provider.downloadFailed": "Завантаження не вдалося. Спробуй ще раз.",
  "status.provider.updateWaiting": "Оновлення почнеться після завершення поточного кроку.",
  "status.provider.confirmContinue": "Продовжити",
  "status.provider.confirmCancel": "Скасувати",
  "status.provider.retryUnreachable":
    "{provider} не може підключитися до свого сервера. Спроба {attempt} із {maxAttempts}.",
  "status.provider.retryServerError":
    "Сервер {provider} перевантажений або повернув помилку. Спроба {attempt} із {maxAttempts}.",
  "status.provider.retryUnreachableAgain": "{provider} не може підключитися до свого сервера та повторює спробу.",
  "status.provider.retryServerErrorAgain":
    "Сервер {provider} перевантажений або повернув помилку. {provider} повторює спробу.",
  "status.provider.modelRetryUnreachable":
    "{provider} не може підключитися до провайдера моделей. Повторна спроба: спроба {attempt}.",
  "status.provider.modelRetryServerError":
    "Провайдер моделей перевантажений або повернув помилку. {provider} повторює спробу: спроба {attempt}.",
  "status.provider.modelRetryOutOfMemory":
    "Серверу моделей забракло пам’яті для цього чату. {provider} повторює спробу: спроба {attempt}. Новий чат потребує менше пам’яті.",
  "status.provider.modelRetryRateLimited":
    "Провайдер моделей обмежує кількість запитів. {provider} повторює спробу: спроба {attempt}.",
  "status.provider.endpointRetryNotFound":
    "OpenBot не може знайти {host} — адресу «{provider}». Повторна спроба: спроба {attempt}.",
  "status.provider.endpointRetryRefused":
    "«{provider}» за адресою {host} не приймає з’єднання. OpenBot повторює спробу: спроба {attempt}.",
  "status.provider.endpointRetryCertificate":
    "Сертифікат безпеки «{provider}» за адресою {host} не є довіреним. OpenBot повторює спробу: спроба {attempt}.",
  "status.provider.endpointRetryUnreachable":
    "OpenBot не може підключитися до «{provider}» за адресою {host}. Повторна спроба: спроба {attempt}.",
  "status.provider.modelRetryRecovered": "Провайдер моделей знову відповідає.",
  "status.provider.modelAttemptRetried": "Модель зупинилася до завершення. {provider} повторив спробу.",
  "status.provider.retryRecovered": "{provider} знову отримує відповіді від свого сервера.",
  "status.provider.claudeFastModeNeedsUsageCredits":
    "Claude відповів зі стандартною швидкістю. Швидкий режим за підпискою Claude використовує кредити використання. Увімкни їх у своєму обліковому записі Claude.",
  "status.provider.claudeFastModeNotOnPlan":
    "Claude відповів зі стандартною швидкістю. Твій тариф Claude не включає швидкий режим.",
  "status.provider.claudeFastModeNotFirstParty":
    "Claude відповів зі стандартною швидкістю. Швидкий режим працює лише з API-ключем Anthropic або підпискою Claude, а не з Bedrock, Vertex, Foundry чи шлюзом.",
  "status.provider.claudeFastModeModelNotAllowed":
    "Claude відповів зі стандартною швидкістю. Ця модель не може використовувати швидкий режим на твоєму обліковому записі.",
  "status.provider.claudeFastModeTurnedOff":
    "Claude відповів зі стандартною швидкістю. Швидкий режим вимкнено в налаштуваннях Claude Code або твоєю організацією.",
  "status.provider.claudeFastModeUnavailable":
    "Claude відповів зі стандартною швидкістю. Claude Code не зміг використати швидкий режим для цього кроку.",
  "status.provider.claudeOwnApiKey":
    "Claude Code налаштовано на використання API-ключа Anthropic. Anthropic списує кожен запит із кредитного балансу ключа, а не з твого тарифу Claude. Щоб використовувати тариф, видали ключ із налаштувань Claude Code або змінних середовища, а потім перезапусти OpenBot.",
  "status.provider.accountRemovesAfterTurn":
    "OpenBot видалить цей обліковий запис після завершення активних кроків. Після цього його агенти використовуватимуть інші облікові записи.",
} as const satisfies PartialTranslation<typeof source>;
