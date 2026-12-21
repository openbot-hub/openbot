import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/update";

export const messages = {
  "error.update.unsupported": "Оновлення доступні у встановлених десктопних збірках.",
  "error.update.notReady": "Оновлення ще не готове до встановлення.",
  "error.update.restartFailed": "OpenBot не зміг перезапуститися для встановлення оновлення.",
  "error.update.downloadStalled": "Завантаження оновлення перестало відповідати. Спробуй ще раз.",
  "error.update.downloadStopped": "Завантаження оновлення зупинилося. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.update.installFailed":
    "Не вдалося встановити оновлення. Вийди з OpenBot, відкрий його знову та спробуй ще раз.",
  "error.update.notInstalled":
    "Останній перезапуск не встановив оновлення. Перезапусти програму, щоб спробувати ще раз.",
  "error.update.notInstalledAgain":
    "Оновлення знову не встановилося. Перезапусти програму, щоб відкрити сторінку завантаження, і встанови OpenBot звідти.",
  "error.update.needsAdministrator":
    "OpenBot не зміг встановити оновлення самостійно, оскільки macOS запитує пароль адміністратора для заміни OpenBot. Натисни «Перезапустити» на цьому комп’ютері та введи пароль.",
  "error.update.downloadFailed": "Не вдалося завантажити оновлення. Спробуй ще раз.",
  "error.update.signatureNotConfirmed":
    "OpenBot не зміг перевірити підпис оновлення. Спробуй ще раз. Якщо помилка повторюється, завантаж OpenBot із openbot.run/download.",
  "error.update.checkFailed": "Не вдалося перевірити оновлення. Спробуй ще раз.",
  "error.update.checkStalled": "Перевірка оновлень перестала відповідати. Спробуй ще раз.",
  "error.update.checkOffline":
    "Не вдалося зв’язатися із сервісом оновлень. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.update.checkUnavailable": "Сервіс оновлень не відповів. OpenBot повторить спробу самостійно за кілька хвилин.",
  "error.update.checkNoRelease":
    "Опублікованого оновлення для цієї платформи не знайдено. OpenBot повторить спробу самостійно за кілька хвилин.",
  "error.update.managedByNix": "Оновлення для цієї копії OpenBot встановлює Nix. Онови її через Nix.",
  "error.update.managedByHost":
    "Оновлення на цьому Mac встановлює хост. Оновлення залишатиметься готовим до запуску обслуговування на хості.",
  "error.update.siblingSession":
    "Інша сесія OpenBot досі запущена з цієї програми. Спочатку зупини OpenBot у кожному іншому обліковому записі macOS, а потім встанови оновлення знову.",
  "error.update.siblingSessionSameAccount":
    "Інший процес OpenBot досі працює в цьому обліковому записі. Заверши його та встанови оновлення знову.",
  "error.update.siblingCheckFailed": "Не вдалося перевірити інші сесії OpenBot. Спробуй ще раз перед встановленням.",
  "error.update.readOnlyLocation":
    "OpenBot не може встановлювати оновлення з цього розташування. Вийди з OpenBot. У Finder перетягни OpenBot до папки «Програми» (якщо програма вже там — витягни її та перетягни назад). Потім відкрий OpenBot і встанови оновлення знову.",
  "error.update.appImageMissing":
    "OpenBot не може встановити оновлення, оскільки його файл AppImage переміщено, перейменовано або замінено. Вийди з OpenBot і відкрий файл AppImage знову.",
  "error.update.appImageReadOnly":
    "OpenBot не може встановлювати оновлення в папці файлу AppImage. Вийди з OpenBot, перемісти файл AppImage до папки у своєму домашньому каталозі, відкрий його та встанови оновлення знову.",
  "error.update.remoteDisabled": "На цьому комп’ютері вимкнено оновлення від адміністраторів сервера.",
  "error.update.restartStarted": "OpenBot уже перезапускається для встановлення оновлення.",
  "error.update.alreadyRestarting": "OpenBot уже перезапускається.",
} as const satisfies PartialTranslation<typeof source>;
