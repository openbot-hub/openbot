import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/remote";

export const messages = {
  "status.remote.setupMacOnly": "Налаштування дозволів доступне на macOS.",
  "status.remote.setupInstallHost": "Встанови компонент хоста віддаленого робочого столу й перевір знову.",
  "status.remote.setupUpdateRuntime":
    "Онови середовище виконання віддаленого робочого столу, щоб перевірити дозволи macOS.",
  "status.remote.setupCheckFailed":
    "Sunshine не зміг завершити перевірку дозволів. Перевір сесію хоста та спробуй ще раз.",
  "status.remote.setupServiceFailed":
    "Служба віддаленого робочого столу не змогла запуститися. Перевір, чи цей користувач macOS має активну графічну сесію.",
  "status.remote.connectingSunshine": "Підключення через Sunshine…",
  "status.remote.switchingMonitor": "Перемикання спільного монітора…",
  "status.remote.controlConnected": "Віддалене керування підключено.",
  "status.remote.controlFailed": "Віддалене керування не вдалося.",
  "status.remote.stagePreferences": "Завантаження локальних параметрів чату: {reason}",
  "status.remote.stageConnection": "Підключення до робочого столу: {reason}",
  "status.remote.stageCompatibility": "Перевірка сумісності робочого столу: {reason}",
  "status.remote.stageAgents": "Завантаження агентів: {reason}",
  "status.remote.stageReads": "Завантаження статусу прочитання: {reason}",
  "status.remote.suspendedDetail": "Онови OpenBot Mobile або десктопну програму перед підключенням.\n{detail}",
  "status.remote.cooldownDetail":
    "Підключення не вдалося після {limit} спроб. Повтор через {minutes}:{seconds}.\n{detail}",
  "status.remote.cooldown": "Підключення не вдалося після {limit} спроб. Повтор через {minutes}:{seconds}.",
  "status.remote.connectionLostDetail": {
    one: "З’єднання втрачено. Повтор через {count} с.\n{detail}",
    few: "З’єднання втрачено. Повтор через {count} с.\n{detail}",
    many: "З’єднання втрачено. Повтор через {count} с.\n{detail}",
    other: "З’єднання втрачено. Повтор через {count} с.\n{detail}",
  },
  "status.remote.connectionLost": {
    one: "З’єднання втрачено. Повтор через {count} с.",
    few: "З’єднання втрачено. Повтор через {count} с.",
    many: "З’єднання втрачено. Повтор через {count} с.",
    other: "З’єднання втрачено. Повтор через {count} с.",
  },
  "status.remote.attemptFailedDetail": {
    one: "Спроба підключення не вдалася. Повтор через {count} с.\n{detail}",
    few: "Спроба підключення не вдалася. Повтор через {count} с.\n{detail}",
    many: "Спроба підключення не вдалася. Повтор через {count} с.\n{detail}",
    other: "Спроба підключення не вдалася. Повтор через {count} с.\n{detail}",
  },
  "status.remote.attemptFailed": {
    one: "Спроба підключення не вдалася. Повтор через {count} с.",
    few: "Спроба підключення не вдалася. Повтор через {count} с.",
    many: "Спроба підключення не вдалася. Повтор через {count} с.",
    other: "Спроба підключення не вдалася. Повтор через {count} с.",
  },
  "status.remote.reconnectingDetail": {
    one: "Повторне підключення {attempt}/{count}\n{detail}",
    few: "Повторне підключення {attempt}/{count}\n{detail}",
    many: "Повторне підключення {attempt}/{count}\n{detail}",
    other: "Повторне підключення {attempt}/{count}\n{detail}",
  },
  "status.remote.reconnecting": {
    one: "Повторне підключення {attempt}/{count}",
    few: "Повторне підключення {attempt}/{count}",
    many: "Повторне підключення {attempt}/{count}",
    other: "Повторне підключення {attempt}/{count}",
  },
  "status.remote.messageCut":
    "[{size} МБ цього повідомлення не показано на цьому пристрої. Відкрий його на комп’ютері, де працює сервер, щоб прочитати повністю.]",
} as const satisfies PartialTranslation<typeof source>;
