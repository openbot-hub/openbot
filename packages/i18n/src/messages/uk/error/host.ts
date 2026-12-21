import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/host";

export const messages = {
  "error.host.iceServersMissing": "Remote Signal не надав ICE-сервери.",
  "error.host.keyRotationUnavailable": "Цей сервер не може змінити свій ключ без сервісу облікових записів.",
  "error.host.keyRotationRefused":
    "Сервіс облікових записів не прийняв новий ключ сервера. Продовжує діяти поточний ключ.",
  "error.host.webRtcNotConfigured": "Хост-сервіс WebRTC не налаштовано.",
  "error.host.runtimeNotInstalled": "Середовище виконання віддаленого робочого столу не встановлено.",
  "error.host.setupUnavailable": "Налаштування дозволів недоступне.",
  "error.host.accountChangedDuringUpdate": "Поточний обліковий запис змінився під час оновлення цього сервера.",
  "error.host.nameBeforePublish": "Дай назву цьому OpenBot перед публікацією.",
  "error.host.memberNotFound": "Віддаленого учасника не існує.",
  "error.host.publishBeforeInvite": "Зроби цей OpenBot публічним перед створенням запрошення.",
  "error.host.teamAccessUnavailable": "Доступ до команди недоступний.",
  "error.host.ownerIdentityUnavailable": "Ідентифікатор власника хоста недоступний.",
  "error.host.reserveAddressFailed": "Не вдалося зарезервувати публічну адресу.",
  "error.host.publishFailed": "Не вдалося опублікувати цей OpenBot.",
  "error.host.mobileConnectPublishFailed": "Не вдалося опублікувати цей OpenBot для Mobile Connect.",
  "error.host.mobileConnectHostChanged": "Хост Mobile Connect змінився. Спробуй ще раз.",
  "error.host.mobileConnectHostMismatch": "У твоєму обліковому записі інший ключ для цього сервера. Спробуй ще раз.",
  "error.host.noServer": "На цьому комп’ютері немає сервера для зміни.",
  "error.host.identityLocalOnly": "Назву та логотип сервера можна змінити лише на комп’ютері, де він працює.",
  "error.host.timezoneInvalid": "Цей часовий пояс невідомий.",
  "error.host.signalHomeUnknown": "Цей сервер Signal недоступний.",
  "error.host.turnLimitInvalid": "Цей ліміт кроків некоректний.",
  "error.host.agentLimitInvalid": "Цей ліміт агентів некоректний.",
  "error.host.maintenanceInterrupted":
    "Технічне обслуговування хоста перервано. Перевір програму та скинь стан хоста перед повторною спробою.",
  "error.host.updateFailed":
    "Оновлення хоста завершилося помилкою на етапі {phase}. Перевір права власності на бандл, підпис, статус орендарів і вільне місце на диску перед скиданням стану.",
  "error.host.tenantsNotIdle": "Орендарі не залишалися неактивними протягом п’яти хвилин упродовж двох годин.",
  "error.host.tenantShutdownTimeout": "Час завершення роботи орендарів вичерпано. Заміну програми не запущено.",
  "error.host.tenantHealthMissing":
    "Після перезапуску відсутні або пошкоджені звіти про стан орендарів. Перевір сесії орендарів перед наступним оновленням.",
  "error.host.sharedInstructionsInvalid": "Цей текст некоректний або занадто довгий.",
  "error.host.personalityInvalid": "Цей стиль відповідей невідомий.",
} as const satisfies PartialTranslation<typeof source>;
