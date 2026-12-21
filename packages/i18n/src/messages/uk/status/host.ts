import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/host";

export const messages = {
  "status.host.registered": "Цей OpenBot зареєстровано для доступу через WebRTC.",
  "status.host.keyRotated": "Ключ сервера змінено. Пов’язані пристрої залишаються підключеними.",
  "status.host.identityUpdated": "Ідентичність сервера оновлено.",
  "status.host.starting": "Запуск хоста WebRTC…",
  "status.host.ready": "Цей OpenBot готовий до підключень WebRTC.",
  "status.host.readyEmailSubject": "Твій сервер OpenBot готовий",
  "status.host.readyEmailTitle": "Твій сервер готовий",
  "status.host.readyEmailInstructions":
    "Увійди в OpenBot за цією електронною адресою. Потім обери {name} у списку своїх серверів.",
  "status.host.readyEmailOpen": "Перейди в OpenBot",
  "status.host.readyEmailHelp": "Потрібна допомога? Відповідай на цей лист.",
  "status.host.readyEmailFooter": "Цей лист надійшов у зв’язку з твоїм замовленням індивідуального сервера.",
  "status.host.signalLost": "Інші пристрої зараз не можуть зв’язатися із цим OpenBot. З’єднання відновиться.",
  "status.host.stopping": "Переведення цього OpenBot у приватний режим…",
  "status.host.private": "Цей OpenBot приватний.",
  "status.host.removed": "Цей OpenBot видалено з твого облікового запису. Опублікуй його знову, щоб поділитися.",
} as const satisfies PartialTranslation<typeof source>;
