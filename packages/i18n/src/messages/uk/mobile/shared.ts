import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/shared";

export const messages = {
  "mobile.shared.crop.choose": "Обери",
  "mobile.shared.crop.label": "Кадрування фото",
  "mobile.shared.crop.hint": "Перетягни фото, щоб перемістити його. Зведи або розведи пальці, щоб змінити масштаб.",
  "mobile.shared.splash.loading": "Завантаження акаунта",
  "mobile.shared.photo.openFailed": "Не вдалося відкрити це фото. Спробуй ще раз.",
  "mobile.shared.photo.tooLarge":
    "У OpenBot не вдалося достатньо стиснути це фото. Обери фото з меншою кількістю деталей.",
  "mobile.shared.save.changes": "Збережи зміни",
  "mobile.shared.permission.openSettings": "Налаштування",
  "mobile.shared.permission.notNow": "Не зараз",
  "mobile.shared.permission.camera.title": "Доступ до камери вимкнено",
  "mobile.shared.permission.camera.body":
    "У Налаштуваннях дозволь OpenBot використовувати камеру, щоб сканувати коди й робити фото.",
  "mobile.shared.permission.microphone.title": "Мікрофон вимкнено",
  "mobile.shared.permission.microphone.body":
    "У Налаштуваннях дозволь OpenBot використовувати мікрофон, щоб диктувати й спілкуватися голосом.",
  "mobile.shared.permission.photos.title": "Доступ до фото вимкнено",
  "mobile.shared.permission.photos.body":
    "У Налаштуваннях дозволь OpenBot доступ до фото, щоб зберігати й прикріплювати їх.",
  "mobile.shared.permission.notifications.title": "Сповіщення вимкнено",
  "mobile.shared.permission.notifications.body":
    "У Налаштуваннях увімкни сповіщення OpenBot, щоб отримувати відповіді й запити.",
  "mobile.shared.permission.location.title": "Доступ до геоданих вимкнено",
  "mobile.shared.permission.location.body":
    "У Налаштуваннях надай OpenBot доступ до геоданих, щоб ділитися своїм місцем перебування.",
  "mobile.shared.unavailable.permissionTitle": "Твоя роль не дає цього доступу",
  "mobile.shared.unavailable.permissionBody": "Звернися до власника або адміністратора цього сервера.",
  "mobile.shared.unavailable.updateTitle": "Сервер потребує оновлення",
  "mobile.shared.unavailable.updateBody": "Онови OpenBot на цьому сервері, щоб користуватися цією функцією з телефона.",
  "mobile.shared.unavailable.offlineTitle": "Цей сервер офлайн",
  "mobile.shared.unavailable.offlineBody": "Ці дані з’являться, коли сервер підключиться.",
} as const satisfies PartialTranslation<typeof source>;
