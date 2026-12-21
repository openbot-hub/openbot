import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/notification";

export const messages = {
  "notification.needsInput": "Потрібне твоє введення.",
  "notification.needsApproval": "Потрібне твоє підтвердження.",
  "notification.needsBrowserStep": "Потрібно завершити крок у браузері.",
  "notification.waitsForSignIn": "Очікує входу в {provider}.",
  "notification.needsApprovalFor": "Потрібне твоє підтвердження: {action}",
  "notification.finished": "Роботу завершено.",
  "notification.workflowApproval": "Крок очікує твого підтвердження.",
  "notification.workflowOutput": "Робочий процес має новий результат.",
  "notification.failed": "Зупинився через помилку.",
  "notification.subagentFailed": "Субагент зупинився через помилку.",
  "notification.subagentFailedFor": "Субагент зупинився через помилку: {task}",
  "notification.channelTitle": "{agent} у {channel}",
  "notification.channelMessage": "Надіслано повідомлення.",
  "notification.usageLimit.title": "Обліковий запис {provider} досяг ліміту",
  "notification.usageLimit.body": {
    one: "{count} агент чекає. OpenBot спробує знову пізніше.",
    few: "{count} агенти чекають. OpenBot спробує знову пізніше.",
    many: "{count} агентів чекають. OpenBot спробує знову пізніше.",
    other: "{count} агента чекають. OpenBot спробує знову пізніше.",
  },
  "notification.usageLimit.bodyResets": {
    one: "{count} агент чекає. Скидання {reset}.",
    few: "{count} агенти чекають. Скидання {reset}.",
    many: "{count} агентів чекають. Скидання {reset}.",
    other: "{count} агента чекають. Скидання {reset}.",
  },
  "notification.machineAlert.disk": "{server}: диск заповнено на {percent}",
  "notification.machineAlert.memory": "{server}: пам’ять зайнята на {percent}",
  "notification.machineAlert.cpu": "{server}: процесор завантажено на {percent}",
  "notification.machineAlert.body": "Перевищено поріг сповіщення {level}. Переглянь Налаштування сервера > Сховище.",
  "notification.test": "Сповіщення працюють.",
  "notification.welcome": "OpenBot повідомить тут, коли ти знадобишся агенту.",
  "notification.toast.region": "Сповіщення",
  "notification.toast.close": "Закрити сповіщення",
} as const satisfies PartialTranslation<typeof source>;
