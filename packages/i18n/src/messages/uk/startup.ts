import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/startup";

export const messages = {
  "startup.failedTitle": "OpenBot не зміг запуститися",
  "startup.failedBody":
    "{message}\n\nТвої локальні дані не скинуто й не перезаписано. Переглянь інструкцію з усунення несправностей для кроків відновлення.",
  "startup.damagedDataBody":
    "Дані OpenBot на цьому комп’ютері пошкоджено, і OpenBot не може їх відкрити. Твої локальні дані не скинуто й не перезаписано.\n\nНе видаляй теку даних OpenBot. Зроби її копію перед повторною спробою. Якщо OpenBot не відкриється після кількох спроб, з’явиться вікно відновлення. Там ти зможеш експортувати діагностику й надіслати файл разом зі звітом.",
  "startup.archiveChangedTitle": "Файли OpenBot було змінено",
  "startup.archiveChangedBody":
    "Інша програма змінила файл OpenBot app.asar. Зараз OpenBot працює, але не відкриється після виходу.\n\nЩоб відновити OpenBot, встанови його повторно. Твої локальні дані залишаться.",
  "startup.archiveChangedDownload": "Завантажити OpenBot",
  "startup.filesDamagedBody":
    "Деякі файли OpenBot пошкоджено або вони відсутні.\n\nЩоб відновити OpenBot, встанови його повторно. Твої локальні дані залишаться.",
  "startup.newerDataUpdatingTitle": "Оновлення OpenBot",
  "startup.newerDataUpdatingBody":
    "Новіша версія OpenBot зберегла твої дані. OpenBot встановить останню версію й знову відкриється.\n\nТвої локальні дані не скинуто й не перезаписано.",
  "startup.newerDataTitle": "Встанови останню версію OpenBot",
  "startup.newerDataBody":
    "Новіша версія OpenBot зберегла твої дані, і ця версія ({version}) не може їх відкрити. Встанови останню версію, щоб відкрити свої дані.\n\nТвої локальні дані не скинуто й не перезаписано.",
  "startup.newerDataDownload": "Завантажити OpenBot",
  "startup.newerDataGuide": "Відкрити інструкцію",
  "startup.newerDataQuit": "Вийти",
  "startup.newerDataLoopTitle": "Остання версія OpenBot не відкрилася",
  "startup.newerDataLoopBody":
    "Новіша версія OpenBot зберегла твої дані, і ця версія ({version}) не може їх відкрити. OpenBot {loopVersion} зупинявся до відкриття кілька разів поспіль, тому його не встановлено повторно.\n\nВстанови версію, новішу за {loopVersion}, коли вона з’явиться. Щоб отримати допомогу, відкрий інструкцію.\n\nТвої локальні дані не скинуто й не перезаписано.",
  "startup.newerDataReleases": "Показати релізи",
  "startup.windowBlockedTitle": "OpenBot не зміг відкрити своє вікно",
  "startup.windowBlockedBody":
    "Програма безпеки на цьому комп’ютері, ймовірно, заблокувала вікно OpenBot. Встанови останню версію OpenBot і запусти її знову. Якщо OpenBot усе одно не відкриється, додай OpenBot.exe до довірених програм у програмі безпеки. Smart App Control у Windows Security не має налаштування для цього.\n\nТвої локальні дані не скинуто й не перезаписано.",
  "startup.windowBlockedUpdatingBody":
    "Програма безпеки на цьому комп’ютері, ймовірно, заблокувала вікно OpenBot. OpenBot встановить останню версію й знову відкриється.\n\nТвої локальні дані не скинуто й не перезаписано.",
  "startup.recoveryWindowTitle": "Відновлення OpenBot",
  "startup.recoveryTitle": "OpenBot не відкрився",
  "startup.recoveryBody": {
    one: "OpenBot {version} закрився до відкриття {count} раз поспіль. Твої локальні дані не скинуто й не перезаписано.",
    few: "OpenBot {version} закрився до відкриття {count} рази поспіль. Твої локальні дані не скинуто й не перезаписано.",
    many: "OpenBot {version} закрився до відкриття {count} разів поспіль. Твої локальні дані не скинуто й не перезаписано.",
    other:
      "OpenBot {version} закрився до відкриття {count} раза поспіль. Твої локальні дані не скинуто й не перезаписано.",
  },
  "startup.recoveryHint":
    "Спробуй ще раз або встанови попередню версію, яка відкривалася. Щоб отримати допомогу, експортуй діагностику й надішли файл разом зі звітом.",
  "startup.recoveryHintLatest":
    "OpenBot не знайшов ранішої версії, що може відкрити твої дані. Спробуй ще раз або встанови останню версію. Щоб отримати допомогу, експортуй діагностику й надішли файл разом зі звітом.",
  "startup.recoveryHintDamagedData":
    "Дані OpenBot на цьому комп’ютері пошкоджено. Інша версія OpenBot не зможе їх відкрити. Не видаляй теку даних: відкрий її та зроби копію. Потім експортуй діагностику й надішли файл разом зі звітом.",
  "startup.recoveryRetry": "Спробувати ще раз",
  "startup.recoveryPreviousVersion": "Завантажити попередню версію",
  "startup.recoveryLatestVersion": "Завантажити останню версію",
  "startup.recoveryExportDiagnostics": "Експортувати діагностику",
  "startup.recoveryOpenDataFolder": "Відкрити теку даних",
  "startup.recoveryQuit": "Вийти",
  "startup.recoveryDiagnosticsSaved": "Файл діагностики збережено.",
  "startup.recoveryActionFailed": "OpenBot не зміг виконати цю дію.",
  "startup.databaseCheckTitle": "Перевірка бази даних",
  "startup.databaseCheckBody":
    "OpenBot перевіряє твої дані перед відкриттям. За великої бази даних це може тривати кілька хвилин.",
} as const satisfies PartialTranslation<typeof source>;
