import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/workflow";

export const messages = {
  "error.workflow.missing": "Цього процесу більше не існує.",
  "error.workflow.versionMissing": "Цієї версії процесу більше не існує.",
  "error.workflow.annotation": "Текст, нотатки та фігури не можуть мати з’єднань.",
  "error.workflow.port": "Крок не може приймати цей тип вхідних даних.",
  "error.workflow.unknownValue": "Цей OpenBot не розпізнає параметр кроку. Онови OpenBot і спробуй ще раз.",
  "error.workflow.branch": "Лише умова може мати з’єднання «так» і «ні».",
  "error.workflow.conditionBranch": "Кожне з’єднання від умови має бути «так» або «ні».",
  "error.workflow.duplicateEdge": "Ці два кроки вже мають таке з’єднання.",
  "error.workflow.serverTooOld": "Цей сервер не підтримує процеси. Онови OpenBot на комп’ютері, де він працює.",
  "error.workflow.newerSteps": "Цей процес містить кроки з новішої версії OpenBot. Онови OpenBot, щоб змінити його.",
  "error.workflow.nodeUnsupported": "Ця версія OpenBot ще не може виконувати кроки зображень, файлів і повідомлень.",
  "error.workflow.approvalAlone":
    "Крок схвалення не може запускатися окремо. Запусти весь процес або запусти його з цього кроку.",
  "error.workflow.interrupted": "OpenBot зупинився під час виконання цього кроку. Запусти його знову.",
  "error.workflow.agentMissing": "Обери агента для цього кроку.",
  "error.workflow.handoffFailed": "OpenBot не зміг передати цей крок агенту.",
  "error.workflow.agentStepEnded": "Повідомлення агента для цього кроку було видалено до того, як він відповів.",
  "error.workflow.agentStepStopped": "Агент зупинився до того, як відповів на цей крок. Запусти крок знову.",
  "error.workflow.conditionUnclear": "Модель не відповіла «так» або «ні».",
  "error.workflow.answerInvalid": "Відповідь не містила полів, яких вимагає цей крок: {fields}. Запусти крок знову.",
  "error.workflow.answerSetup":
    "У полях відповіді цього процесу є проблема тут: {fields}. Виправ процес і запусти крок знову.",
  "error.workflow.answerSourceEnded":
    "Ці поля не мають значення, бо крок, який їх надає, не завершився: {fields}. Спочатку запусти той крок знову.",
  "error.workflow.runInputInvalid":
    "Вхідні дані запуску не відповідають полям відповіді тригера: {fields}. Надішли один JSON-об’єкт із цими полями.",
  "error.workflow.sourceNotDone":
    "Один із попередніх кроків завершився помилкою або зупинився під час останнього запуску. Спочатку запусти його знову.",
  "error.workflow.checkInvalid": "Перевірка цього кроку некоректна. Виправ її та запусти крок знову.",
  "error.workflow.modelFailed": "Модель не змогла відповісти. Запусти крок знову.",
  "error.workflow.modelTimedOut":
    "Модель не відповіла вчасно. Обери менший рівень зусиль або швидшу модель для цього кроку та запусти його знову.",
  "error.workflow.modelToolUse":
    "Модель спробувала використати інструмент, але цей крок може відповідати лише текстом. Запусти крок знову або обери для нього іншу модель.",
  "error.workflow.modelImageUnsupported":
    "Модель цього кроку не може читати зображення. Обери модель, яка вміє, або видали з’єднання із зображенням.",
  "error.workflow.modelImageType":
    "Крок моделі може читати лише зображення PNG, JPEG, GIF і WebP. Підключи зображення одного з цих форматів.",
  "error.workflow.modelUnavailable": "Модель цього кроку недоступна. Обери іншу модель для цього кроку.",
  "error.workflow.providerBusy": "Провайдер зайнятий. Зачекай кілька хвилин і запусти крок знову.",
  "error.workflow.providerOffline":
    "OpenBot не зміг зв’язатися з провайдером. Перевір інтернет-з’єднання та запусти крок знову.",
  "error.workflow.providerBilling":
    "На обліковому записі немає кредитів або тариф не включає цю модель. Перевір тариф або обери іншу модель.",
  "error.workflow.modelRefused": "Провайдер не дозволяє цю модель для цього облікового запису. Обери іншу модель.",
  "error.workflow.modelRefusedReason":
    "Обери іншу модель. Провайдер не дозволяє цю модель для цього облікового запису: «{reason}»",
  "error.workflow.contentBlocked":
    "Провайдер заблокував вхідні дані. Зміни вхідні дані або запит і запусти крок знову.",
  "error.workflow.inputTooLong": "Вхідні дані задовгі для цієї моделі. Скороти їх або обери іншу модель.",
  "error.workflow.requestRefused": "Провайдер не прийняв цей крок. Обери іншу модель.",
  "error.workflow.requestRefusedReason": "Обери іншу модель. Провайдер не прийняв цей крок: «{reason}»",
  "error.workflow.providerRefused": "Обери іншу модель або запусти крок знову. Провайдер відповів: «{reason}»",
  "error.workflow.modelBusy": "Зараз виконується інший запит до моделі. Запусти крок знову трохи згодом.",
  "error.workflow.mediaFailed": "Модель не змогла створити зображення або відео. Запусти крок знову.",
  "error.workflow.mediaNotMade": "Модель не створила зображення або відео. Вона відповіла: {answer}",
  "error.workflow.pictureMissing": "Зображення більше немає на сервері. Надішли його знову.",
  "error.workflow.pictureType": "Використовуй зображення PNG, JPEG або WebP.",
  "error.workflow.assetType":
    "Використовуй зображення PNG, JPEG або WebP, відео MP4 чи MOV або аудіофайл MP3, M4A, WAV, AAC, OGG чи FLAC.",
  "error.workflow.mediaInputMissing": "Зображення з одного з попередніх кроків недоступне. Запусти той крок знову.",
  "error.workflow.mediaEmptyRequest": "Напиши опис або запусти попередні кроки, щоб надійшов текст чи зображення.",
  "error.workflow.mediaInputNotImage": "Цей крок приймає лише зображення, не відео. Видали з’єднання від відео.",
  "error.workflow.mediaInputTooLarge":
    "Зображення для цього кроку завелике. Використовуй зображення до 7 МБ кожне та до 14 МБ разом.",
  "error.workflow.mediaInputType":
    "Ця модель приймає лише зображення PNG, JPEG і WebP. Підключи зображення одного з цих форматів.",
  "error.workflow.creditMediaPictureRequired":
    "Цій моделі потрібне зображення. Підключи крок зображення до цього кроку й запусти знову.",
  "error.workflow.creditMediaPromptRequired":
    "Цій моделі потрібен опис. Напиши його в цьому кроці або підключи до нього текстовий крок.",
  "error.workflow.mediaInputNotClip": "Цей вхід приймає лише відео та аудіофайли. Видали з’єднання від іншого файлу.",
  "error.workflow.stepMissing": "Цього кроку більше не існує.",
  "error.workflow.nodeMissing": "Цього кроку немає в процесі.",
  "error.workflow.runMissing": "Цього запуску більше не існує.",
  "error.workflow.queuedMissing": "Цієї події в черзі більше не існує.",
  "error.workflow.githubItemBusy":
    "Запуск для цього issue або pull request досі триває. Ця подія запуститься після його завершення.",
  "error.workflow.notRetryable": "Повторно запустити можна лише крок, який завершився помилкою або зупинився.",
  "error.workflow.noDecision": "Цей крок не очікує на рішення.",
  "error.workflow.outputPlaceMissing": "Обери місце надсилання повідомлень для цього виводу.",
  "error.workflow.outputChannelMissing": "Обери канал для цього виводу.",
  "error.workflow.outputChannelFailed": "OpenBot не зміг опублікувати результат у каналі. Запусти крок знову.",
  "error.workflow.discordNoMessage":
    "Цей вивід діє на повідомлення Discord, що запустило процес. Запусти процес зі згадки в Discord або обери «Опублікувати в каналі».",
  "error.workflow.slackNoMessage":
    "Цей вивід діє на повідомлення Slack, що запустило процес. Запусти процес зі згадки в Slack або обери «Опублікувати в каналі».",
  "error.workflow.telegramNoMessage":
    "Цей вивід діє на повідомлення Telegram, що запустило процес. Запусти процес зі згадки в Telegram або обери «Опублікувати в чаті».",
  "error.workflow.emailNoMessage":
    "Цей вивід відповідає на лист, що запустив процес. Запусти процес із нового листа в цій скриньці або обери «Новий лист».",
  "error.workflow.emailNoRecipient": "Додай адресу в полі «Кому».",
  "error.workflow.emailNoSubject": "Додай тему листа.",
  "error.workflow.emailMailboxGone": "Поштову скриньку цього виводу видалено. Обери скриньку знову.",
  "error.workflow.emailOff":
    "OpenBot зараз не може підключитися до скриньки. Перевір скриньку в «Пошта» та спробуй ще раз.",
  "error.workflow.emailRefused": "Поштовий сервер відхилив лист. Перевір адреси та розмір листа.",
  "error.workflow.emailUncertain":
    "Лист зупинився в дорозі. Він міг уже надійти. Перевір папку «Надіслані» перед повторною спробою.",
  "error.workflow.emailDisabled":
    "Пошту вимкнено на цьому сервері. Власник або адміністратор може ввімкнути її в налаштуваннях сервера.",
  "error.workflow.outputConnectionOff":
    "Підключення повідомлень для цього виводу вимкнено або видалено. Обери місце знову.",
  "error.workflow.outputNotRunning": "Підключення повідомлень зараз не працює. Спробуй знову, коли воно запуститься.",
  "error.workflow.outputRefused": "Сервіс відхилив публікацію. Переконайся, що OpenBot може туди публікувати.",
  "error.workflow.outputUncertain":
    "Публікація зупинилася в дорозі. Її частина вже може бути там. Перевір перед повторною спробою.",
  "error.workflow.tooLarge":
    "Цей процес завеликий для збереження. Видали частину рисунків або довгих текстів і спробуй ще раз.",
  "error.workflow.tooLargeToSend":
    "Цей процес завеликий для передачі на інший комп’ютер. Відкрий його на комп’ютері, де працює сервер.",
  "error.workflow.webhookMissing": "Цей крок не є тригером вебхука. Збережи процес і спробуй ще раз.",
  "error.workflow.githubActionMissing": "Обери, що цей вивід має робити на GitHub.",
  "error.workflow.githubRepositoryMissing": "Обери репозиторій для цього виводу.",
  "error.workflow.githubItemMissing":
    "Цей вивід не має issue або pull request. Запусти процес із події GitHub або передай номер у вхідні дані.",
  "error.workflow.githubPullRequestOnly": "Ця дія працює лише для pull request.",
  "error.workflow.githubTextMissing": "Цей вивід не має тексту для надсилання. Підключи крок, що його створює.",
  "error.workflow.githubEventText":
    "Цей вивід не може надіслати сиру подію тригера. Додай агента між тригером і цим виводом.",
  "error.workflow.githubChoiceMissing": "Обери мітки або особу для цього виводу.",
  "error.workflow.githubChoseNothing": "Модель не обрала жодної мітки чи особи в цьому репозиторії.",
  "error.workflow.githubNotConnected": "Підключи GitHub на комп’ютері, де працює цей процес.",
  "error.workflow.githubNoAccess":
    "OpenBot GitHub App не бачить цей репозиторій чи елемент. Відкрий GitHub і надай йому доступ.",
  "error.workflow.githubNoWrite":
    "OpenBot GitHub App не може змінювати цей репозиторій. Відкрий GitHub і надай йому доступ.",
  "error.workflow.githubLocked": "Це обговорення заблоковано на GitHub.",
  "error.workflow.githubRefused": "GitHub відхилив зміну: {detail}",
  "error.workflow.githubUnreachable": "OpenBot не зміг зв’язатися з GitHub. Запусти крок знову.",
  "error.workflow.githubUncertain":
    "Зміна зупинилася в дорозі. Вона вже може бути на GitHub. Перевір там, перш ніж запускати крок знову.",
  "error.workflow.githubNoEvent": "На GitHub немає issue або pull request, з якого запускається цей тригер.",
  "error.workflow.sunraSignIn": "Увійди в Sunra у «Програмах», щоб використовувати моделі Sunra.",
  "error.workflow.sunraNoCredits":
    "У твоєму обліковому записі Sunra недостатньо кредитів. Поповни кредити на sunra.ai/pricing і запусти крок знову.",
  "error.workflow.sunraNeedsPlan":
    "Ця модель Sunra потребує тарифу Sunra. Оформи тариф на sunra.ai/pricing або обери іншу модель.",
  "error.workflow.sunraTeamInputs":
    "Sunra використовує вхідні зображення лише з особистим обліковим записом (Personal). Обери свій особистий обліковий запис у Sunra або видали з’єднання із зображеннями.",
  "error.workflow.sunraFailed": "Sunra не змогла створити файл: {reason}",
  "error.workflow.sunraTimeout":
    "Sunra не встигла створити файл. Перевір проєкт OpenBot на sunra.ai, перш ніж запускати крок знову.",
  "error.workflow.higgsfieldSignIn": "Увійди в Higgsfield у «Програмах», щоб використовувати моделі Higgsfield.",
  "error.workflow.higgsfieldNoCredits":
    "У твоєму обліковому записі Higgsfield недостатньо кредитів. Поповни кредити на higgsfield.ai/pricing і запусти крок знову.",
  "error.workflow.higgsfieldNeedsPlan":
    "Ця модель Higgsfield потребує тарифу Higgsfield. Оформи тариф на higgsfield.ai/pricing або обери іншу модель.",
  "error.workflow.higgsfieldBlocked":
    "Higgsfield не створив файл через перевірку контенту. Зміни запит або вхідні зображення й запусти крок знову.",
  "error.workflow.higgsfieldFailed": "Higgsfield не зміг створити файл: {reason}",
  "error.workflow.higgsfieldTimeout":
    "Higgsfield не встиг створити файл. Перевір свою історію на higgsfield.ai, перш ніж запускати крок знову.",
} as const satisfies PartialTranslation<typeof source>;
