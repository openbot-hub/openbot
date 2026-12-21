import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/messaging";

export const messages = {
  "status.messaging.working": "Працюю над цим…",
  "status.messaging.queued": "Очікую завершення попереднього запиту. Відповідь надійде сюди.",
  "status.messaging.busy": "Забагато запитів у черзі. Спробуй пізніше.",
  "status.messaging.requestRefused":
    "Повідомлення від {name} не дійшло до агента, бо в черзі накопичилося забагато запитів. Надішли його знову, коли агент звільниться.",
  "status.messaging.failed": "OpenBot не зміг виконати цей запит. Деталі є на хості OpenBot.",
  "status.messaging.stalled":
    "Агент тривалий час не показував прогресу, тому OpenBot завершив цей запит. Надішли повідомлення знову.",
  "status.messaging.noAnswer": "OpenBot завершив роботу без письмової відповіді.",
  "status.messaging.noAgent": "Жоден агент ще не може відповідати тут. Додай Оркестратор Slack в OpenBot.",
  "status.messaging.delegated": "Колега працює над цим. Відповідь надійде сюди.",
  "status.messaging.delegatedBehindOtherWork":
    "Колега візьметься за це після завершення поточної роботи. Відповідь надійде сюди.",
  "status.messaging.delegatedTo": "Колега {agent} працює над цим. Відповідь надійде сюди.",
  "status.messaging.delegatedToBusy":
    "Колега {agent} візьметься за це після завершення поточної роботи. Відповідь надійде сюди.",
  "status.messaging.stopped": "Зупинено.",
  "status.messaging.stop": "Зупинити",
  "status.messaging.approvalTitle": "OpenBot запитує схвалення для продовження.",
  "status.messaging.approvalTitleTeammate": "Колега {agent} запитує схвалення для продовження.",
  "status.messaging.approvalCommand": "Виконати команду",
  "status.messaging.approvalFileChange": "Змінити файли",
  "status.messaging.approvalPermissions": "Отримати більше дозволів",
  "status.messaging.approve": "Схвалити",
  "status.messaging.deny": "Відхилити",
  "status.messaging.approvedBy": "Схвалено: {user}.",
  "status.messaging.deniedBy": "Відхилено: {user}.",
  "status.messaging.answeredOnHost": "Відповідь надано на хості OpenBot.",
  "status.messaging.requestInactive": "Цей запит більше не активний.",
  "status.messaging.onlyRequester": "Це може зробити лише {user}. Також може відповісти хост OpenBot.",
  "status.messaging.hostOnly": "Лише хост OpenBot може відповісти на цей запит.",
  "status.messaging.filesSkipped": "Деякі файли не надіслано: {names}.",
  "status.messaging.orchestratorName": "Оркестратор Slack",
  "status.messaging.orchestratorTitle": "Відповідає в Slack і запитує команду",
  "status.messaging.discordNoAgent": "Жоден агент ще не може відповідати тут. Додай Оркестратор Discord в OpenBot.",
  "status.messaging.discordOrchestratorName": "Оркестратор Discord",
  "status.messaging.discordOrchestratorTitle": "Відповідає в Discord і запитує команду",
  "status.messaging.integrationsSection": "Інтеграції",
  "status.messaging.signInReceived": "OpenBot отримав інтеграцію зі Slack. Можеш закрити цю вкладку.",
  "status.messaging.signInUnknown": "OpenBot не запускав це підключення Slack. Почни його знову в OpenBot.",
  "status.messaging.telegramNoAgent":
    "Жоден агент ще не може відповідати тут. В OpenBot відкрий Маркетплейс > Програми > Telegram і натисни «Додати агента».",
  "status.messaging.telegramLinked":
    "OpenBot підключено до цього чату. Згадай {bot} або відповідай на повідомлення OpenBot, щоб запитати агентів.",
  "status.messaging.telegramNotLinked":
    "OpenBot не підключено до цього чату. Щоб підключити його, відкрий OpenBot, перейди до розділу «Маркетплейс → Програми → Telegram» і обери «Додати до групи» або «Відкрити прямий чат».",
  "status.messaging.telegramLinkTaken":
    "До цього чату підключено інший обліковий запис OpenBot. Щоб підключити його до свого OpenBot, спочатку відключи його в іншому обліковому записі: Маркетплейс → Програми → Telegram → Відключити.",
  "status.messaging.telegramLinkLimit":
    "Цей сервер OpenBot досяг максимуму чатів Telegram. Щоб підключити цей чат, відключи інший чат в OpenBot: Маркетплейс → Програми → Telegram.",
  "status.messaging.telegramLinkExpired":
    "Термін дії цього посилання минув або його вже використано. В OpenBot перейди до розділу «Маркетплейс → Програми → Telegram» і обери «Відкрити прямий чат» або «Додати до групи» ще раз.",
  "status.messaging.telegramLinkFailed":
    "OpenBot не зміг підключити цей чат. Зачекай кілька хвилин. Потім в OpenBot перейди до розділу «Маркетплейс → Програми → Telegram» і обери «Додати до групи» або «Відкрити прямий чат» ще раз.",
  "status.messaging.telegramLinkRefusedGroup":
    "OpenBot не зміг підключити цю групу. Можливі причини: термін дії посилання минув, сервер OpenBot досяг максимуму чатів або до групи підключено інший обліковий запис OpenBot. В OpenBot перейди до розділу «Маркетплейс → Програми → Telegram» і обери «Додати до групи» ще раз.",
  "status.messaging.telegramOrchestratorName": "Оркестратор Telegram",
  "status.messaging.telegramOrchestratorTitle": "Відповідає в Telegram і запитує команду",
  "status.messaging.whatsappGroupFailed": "Не вдалося виконати твій запит.",
  "status.messaging.whatsappNoAgent": "Жоден агент ще не може відповідати тут. Додай Оркестратор WhatsApp в OpenBot.",
  "status.messaging.whatsappApprovalMenu": "Надішли 1 для схвалення або 2 для відхилення.",
  "status.messaging.whatsappStopMenu": "Надішли stop, щоб зупинити.",
  "status.messaging.whatsappPairingCode":
    "Цей номер відповідає лише людям, яких дозволив його власник. Передай власнику цей код: {code}",
  "status.messaging.whatsappPairingApproved": "Тепер ти можеш надсилати запити на цей номер.",
  "status.messaging.whatsappOwnChat": "Написати собі",
  "status.messaging.whatsappWelcomeOwn":
    "👋 *OpenBot підключено*\n\nПиши сюди, щоб звертатися до своїх агентів. Оркестратор WhatsApp відповість або передасть завдання потрібному агенту.\n\nНадішли *stop*, щоб зупинити запит.",
  "status.messaging.whatsappWelcomeDedicated":
    "👋 *OpenBot підключено*\n\nЛюди, яким надано доступ в OpenBot, тепер можуть писати на цей номер. Нова людина отримує код: схвали його в OpenBot у розділі «Запити».\n\nНадішли *stop*, щоб зупинити запит.",
  "status.messaging.whatsappOtherOpenBot":
    "До цього номера WhatsApp прив’язаний інший OpenBot, тому ти можеш отримувати дві відповіді. Щоб виправити це, відкрий «Пов’язані пристрої» у WhatsApp на телефоні та вийди з OpenBot, який не використовуєш.",
  "status.messaging.whatsappPaused":
    "OpenBot припинив відповідати тут на 10 хвилин: надійшло забагато повідомлень за короткий час. Якщо до цього номера прив’язаний інший OpenBot, відкрий «Пов’язані пристрої» у WhatsApp на телефоні та вийди з OpenBot, який не використовуєш.",
  "status.messaging.whatsappNotDelivered": "WhatsApp не прийняв цю відповідь, тому людина її не отримала.",
  "status.messaging.whatsappPartlyDelivered":
    "WhatsApp не прийняв усю цю відповідь, тому людина отримала лише її частину.",
  "status.messaging.whatsappOrchestratorName": "Оркестратор WhatsApp",
  "status.messaging.whatsappOrchestratorTitle": "Відповідає у WhatsApp і запитує команду",
} as const satisfies PartialTranslation<typeof source>;
