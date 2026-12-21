import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/computerUse";

export const messages = {
  "computerUse.permission.screenRecording.title": "Запис екрана",
  "computerUse.permission.screenRecording.description": "Дозволяє OpenBot бачити вікна програм.",
  "computerUse.permission.screenRecording.stillMissing":
    "Якщо перемикач уже увімкнено, видали OpenBot із розділу «Запис екрана та системного аудіо» кнопкою − і додай знову. Потім перезапусти OpenBot.",
  "computerUse.permission.screenRecording.pane": "Запис екрана та системного аудіо",
  "computerUse.permission.accessibility.title": "Доступність",
  "computerUse.permission.accessibility.description": "Дозволяє OpenBot натискати й друкувати.",
  "computerUse.permission.accessibility.stillMissing":
    "Якщо перемикач уже увімкнено, видали OpenBot із розділу «Доступність» кнопкою − і додай знову.",
  "computerUse.permission.accessibility.pane": "Доступність",
  "computerUse.error.check": "OpenBot не зміг перевірити Керування комп’ютером.",
  "computerUse.error.openSettings": "OpenBot не зміг відкрити Системні параметри.",
  "computerUse.error.startDriver": "OpenBot не зміг запустити драйвер Керування комп’ютером.",
  "computerUse.checkAgain": "Перевірити знову",
  "computerUse.checking": "Перевірка Керування ПК",
  "computerUse.unavailable.title": "Керування комп’ютером ще недоступне",
  "computerUse.permissions.title": "Системні дозволи",
  "computerUse.permissions.description": "Дозволами керує macOS.",
  "computerUse.browserProfileAccess.title": "Використовувати профілі браузера з активними сеансами",
  "computerUse.browserProfileAccess.description":
    "Усі агенти з доступом до функції «Керування комп’ютером» на цьому комп’ютері можуть через віддалене налагодження отримувати доступ до твоїх акаунтів у Chrome та інших підтримуваних браузерах. Зміна цього налаштування перезапускає функцію «Керування комп’ютером».",
  "computerUse.ready.title": "Керування комп’ютером готове",
  "computerUse.ready.description":
    "OpenBot бачить програми на цьому комп’ютері та може з ними взаємодіяти. Ця система не потребує додаткових дозволів.",
  "computerUse.limited.title": "Керування комп’ютером обмежене на цьому робочому столі",
  "computerUse.openSettingsFailed.title": "Не вдалося відкрити Системні параметри",
  "computerUse.restartRequired.title": "Потрібен перезапуск",
  "computerUse.restartRequired.description":
    "macOS усе ще блокує натискання й введення тексту. Якщо це повториться після перезапуску, видали OpenBot із «Доступності» й додай знову.",
  "computerUse.restartRequired.action": "Перезапустити OpenBot",
  "computerUse.compact.title": "Увімкни Керування ПК",
  "computerUse.compact.description": "Дозволь OpenBot бачити програми на цьому комп’ютері й взаємодіяти з ними.",
  "computerUse.granted": "Надано",
  "computerUse.opening": "Відкриття…",
  "computerUse.manage": "Керувати",
  "computerUse.grant": "Надати",
  "computerUse.manageLabel": "Керувати: {permission}",
  "computerUse.grantLabel": "Дозволити {permission}",
  "computerUse.help.title": "Увімкни «{permission}»",
  "computerUse.help.enabled": "Дозвіл «{permission}» увімкнено",
  "computerUse.help.enableApp": "Увімкни перемикач поруч із {name}.",
  "computerUse.help.ifMissing": "Якщо програми немає у списку, перетягни її туди.",
  "computerUse.help.select": "Натисни {shortcut}, щоб вибрати область.",
  "computerUse.help.reopen": "Якщо macOS попросить, заверши роботу {name} і відкрий знову.",
  "computerUse.help.dragLabel": "Перетягни {name} у Системні параметри або натисни, щоб показати у Finder",
  "computerUse.help.showInFinder": "Показати у Finder",
  "computerUse.help.revealFailed": "Не вдалося показати програму у Finder.",
  "computerUse.help.dragFailed": "Не вдалося перетягнути програму.",
  "computerUse.highlight.working": "OpenBot працює у вікні «{title}»",
} as const satisfies PartialTranslation<typeof source>;
