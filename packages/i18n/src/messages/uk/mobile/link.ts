import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/link";

export const messages = {
  "mobile.link.connectFailed": "OpenBot не вдалося підключитися. Спробуй ще раз.",
  "mobile.link.invite.signInTitle": "Увійди, щоб приєднатися до сервера",
  "mobile.link.invite.signInDescription":
    "Відскануй QR-код в OpenBot на комп’ютері. Тоді зможеш переглянути запрошення.",
  "mobile.link.invite.cancel": "Скасувати запрошення",
  "mobile.link.pairing.title": "Підключити цей телефон",
  "mobile.link.pairing.alreadySignedIn":
    "Вхід уже виконано. Вийди в Налаштуваннях, перш ніж підключати інший обліковий запис.",
  "mobile.link.pairing.description":
    "Продовжуй, лише якщо це посилання Mobile Connect створено на твій запит із комп’ютера.",
  "mobile.link.pairing.accountService":
    "Посилання веде до служби облікових записів за адресою {origin}. Це стороння служба за межами OpenBot.",
  "mobile.link.pairing.connect": "Підключи",
  "mobile.link.plugin.title": "Сторінка плагіна",
  "mobile.link.plugin.description": "Переглянь цей плагін на сайті OpenBot.",
  "mobile.link.plugin.openFailed": "Не вдалося відкрити сторінку плагіна.",
  "mobile.link.plugin.view": "Переглянути плагін",
  "mobile.link.email.title": "Відкрий лист на комп’ютері",
  "mobile.link.email.description": "Сторінка «Пошта» є в OpenBot на комп’ютері. Також лист можна відкрити в браузері.",
  "mobile.link.email.browser": "У браузері",
  "mobile.link.email.openFailed": "Не вдалося відкрити лист у браузері.",
  "mobile.link.unavailable.title": "Посилання недоступне",
  "mobile.link.unavailable.description": "Посилання хибне, застаріле або недоступне на телефоні.",
  "mobile.link.unavailable.home": "На головну",
  "mobile.link.template.signInTitle": "Увійди, щоб додати агента",
  "mobile.link.template.signInDescription":
    "Відскануй QR-код в OpenBot на комп’ютері. Тоді зможеш переглянути агента перед додаванням.",
  "mobile.link.template.loading": "Завантаження агента…",
  "mobile.link.template.creator": "Автор: {name}",
  "mobile.link.template.section.instructions": "Інструкції",
  "mobile.link.template.section.skills": "Навички",
  "mobile.link.template.section.noSkills": "Навичок немає.",
  "mobile.link.template.section.routines": "Автозадачі",
  "mobile.link.template.section.noRoutines": "Автозадач немає.",
  "mobile.link.template.skill.local": "Локальна навичка (лише SKILL.md)",
  "mobile.link.template.skill.marketplace": "Навичка з Marketplace, версія {version}",
  "mobile.link.template.server.title": "Додати на сервер",
  "mobile.link.template.server.footer": "Тут лише сервери, де ти маєш права власника або адміністратора.",
  "mobile.link.template.server.updateRequired": "Онови OpenBot на сервері, щоб додавати спільних агентів.",
  "mobile.link.template.server.none":
    "Для додавання спільного агента потрібні права власника або адміністратора сервера.",
  "mobile.link.template.install.action": "Додати агента",
  "mobile.link.template.install.pending": "Додавання…",
  "mobile.link.template.install.failed": "Не вдалося додати агента.",
  "mobile.link.template.notFound.title": "Агента не знайдено",
  "mobile.link.template.notFound.description": "Цього спільного агента немає або автор зняв його з публікації.",
  "mobile.link.template.error.title": "Не вдалося завантажити агента",
  "mobile.link.template.error.loadFailed": "Не вдалося прочитати дані спільного агента. Спробуй ще раз.",
  "mobile.link.template.error.unsupported":
    "Сервер не підтримує додавання спільних агентів. Онови OpenBot на комп’ютері, де працює сервер.",
} as const satisfies PartialTranslation<typeof source>;
