import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/backend";

export const messages = {
  "error.backend.eventsUnavailable": "Події недоступні на цьому хості.",
  "error.backend.databaseIntegrity": "База даних OpenBot не пройшла перевірку цілісності.",
  "error.backend.creditsHoldAdminOnly":
    "Лише власник або адміністратор цього сервера може дозволити агентам використовувати кредити.",
  "error.backend.creditsHoldShort": "Поки що недостатньо кредитів.",
  "error.backend.creditsHoldAgentsOff":
    "Агенти на цьому сервері не можуть використовувати кредити. Попроси власника або адміністратора сервера ввімкнути це.",
  "error.backend.webhookRouteLimit": "Хост може мати щонайбільше {limit} вебхук-автозадач.",
  "error.backend.webhookSettingsInvalid": "Перевір налаштування вебхука та спробуй ще раз.",
  "error.backend.webhookSenderSecretInvalid":
    "Встав повний секрет підпису від відправника. Він має від 16 до 1024 символів і не містить пробілів.",
  "error.backend.webhookRouteUnavailable":
    "Публічний маршрут вебхука ще не готовий. Перевір з’єднання хоста та спробуй ще раз.",
  "error.backend.webhookTestUnavailable":
    "Хост зараз не може прийняти тестову подію. Переконайся, що вхід виконано, і спробуй ще раз.",
  "error.backend.webhookTestFailed": "Тестова подія не дійшла до автозадачі. Спробуй ще раз.",
  "error.backend.browserViewRemoteOnly": "Живий перегляд браузера призначений лише для віддаленого хоста.",
  "error.backend.browserViewUnsupported": "Цей віддалений хост не підтримує живий перегляд браузера.",
  "error.backend.browserViewLimit": "На цьому хості відкрито забагато переглядів браузера.",
  "error.backend.browserViewEnded": "Живий перегляд цієї сторінки завершився.",
  "error.backend.browserViewFailed": "Живий перегляд цієї сторінки не вдався.",
  "error.backend.windowTemporarilyUnavailable": "Вікно OpenBot тимчасово недоступне.",
  "error.backend.windowUnavailable": "Вікно OpenBot недоступне.",
  "error.backend.sunshineApiHttp": "Помилка Sunshine API: HTTP {status}.",
  "error.backend.sunshinePortsUnavailable":
    "Не вдалося зарезервувати вільне сімейство портів Sunshine для віддаленого робочого столу.",
  "error.backend.moonlightPortsUnavailable":
    "Не вдалося зарезервувати вільний діапазон портів Moonlight WebRTC для віддаленого робочого столу.",
  "error.backend.iceServerNoPort": "ICE-сервер віддаленого робочого столу не отримав порт.",
  "error.backend.remoteDesktopStoppedWhileStarting":
    "Середовище виконання віддаленого робочого столу зупинилося під час запуску.",
  "error.backend.sunshineNotStarted": "Sunshine не запустився на зарезервованому сімействі портів.",
  "error.backend.moonlightNoHost": "Moonlight не має зв’язаного локального хоста.",
  "error.backend.sunshineNoDesktop": "Sunshine не опублікував програму Desktop.",
  "error.backend.sunshineAmbiguousPairing": "Sunshine повернув неоднозначні локальні запити на створення пари.",
  "error.backend.sunshineNoPairingRequest": "Sunshine не отримав очікуваний локальний запит на створення пари.",
  "error.backend.moonlightPairingHttp": "Помилка створення пари Moonlight: HTTP {status}.",
  "error.backend.moonlightRejectedPairing": "Moonlight відхилив створення пари із Sunshine.",
  "error.backend.moonlightNoPin": "Moonlight не повернув PIN-код для створення пари.",
  "error.backend.moonlightPairingIncomplete": "Створення пари Moonlight не завершилося.",
  "error.backend.moonlightWebNotEmbedded": "Moonlight Web не є вбудованою збіркою OpenBot.",
  "error.backend.moonlightEmptyResponse": "Moonlight повернув порожню відповідь.",
  "error.backend.remoteDesktopTimeout": "Час очікування запиту віддаленого робочого столу вичерпано.",
  "error.backend.moonlightApiHttp": "Помилка Moonlight API: HTTP {status}.",
  "error.backend.sunshineExited": "Sunshine завершився до того, як його HTTPS API на порту {port} став готовим.",
  "error.backend.sunshineNoAnswer": "Sunshine не відповів.",
  "error.backend.sunshineTlsUnexpected": "Sunshine повернув неочікуваний TLS-сертифікат.",
  "error.backend.moonlightWebExited": "Moonlight Web завершився до того, як {url} став готовим.",
  "error.backend.moonlightWebNotReady": "Moonlight Web не став готовим.",
  "error.backend.channelDeleteUnsupported": "Цей сервер не підтримує видалення каналів.",
  "error.backend.browserNavigateUnsupported":
    "Цей віддалений хост не підтримує перехід за адресним рядком у відкритій вкладці.",
  "error.backend.browserUserControlBusy":
    "Ця вкладка браузера очікує на секрет. Спочатку дай відповідь на запит секрету.",
  "error.backend.browserTeachBusy": "Цією вкладкою браузера керує інша людина. Спробуй знову, коли вона завершить.",
  "error.backend.browserTeachUnavailable": "Ця вкладка браузера не має агента, здатного навчитися завдання.",
  "error.backend.browserTeachUnsupported": "Цей віддалений хост не підтримує запис завдання.",
  "error.backend.browserUserControlUnsupported":
    "Цей віддалений хост не підтримує перехоплення керування вкладкою браузера.",
  "error.backend.browserSignInUnsupported": "Цей віддалений хост не може прийняти вхід із цього комп’ютера.",
  "error.backend.browserSignInOpenFailed": "OpenBot не зміг відкрити вікно входу.",
  "error.backend.browserSignInLoadFailed":
    "OpenBot не зміг завантажити сторінку у вікні входу. Перевір інтернет-з’єднання та відкрий вікно входу знову.",
  "error.backend.browserSignInReadFailed": "OpenBot не зміг прочитати дані входу з вікна.",
  "error.backend.browserSignInSitePrompt":
    "Цей сайт запитує власні ім’я користувача та пароль. OpenBot не може передати такий вхід із цього комп’ютера.",
  "error.backend.browserStopUnsupported": "Цей віддалений хост не може зупинити завантаження сторінки.",
  "error.backend.browserLocationFailed": "Не вдалося встановити геолокацію для сторінки.",
  "error.backend.browserPermissionsUnsupported": "Цей віддалений хост не може відповідати на запити геолокації.",
  "error.backend.browserLocationRequired": "Надішли геолокацію пристрою, щоб дозволити запит.",
  "error.backend.browserHttpSignInInactive":
    "Цей сайт більше не запитує вхід. Перезавантаж сторінку, щоб спробувати ще раз.",
  "error.backend.browserHttpSignInUnsupported": "Цей віддалений хост не може прийняти вхід на сайт.",
  "error.backend.browserElementNotesUnavailable": "Нотатки на елементах сторінки недоступні на цій вкладці або хості.",
  "error.backend.sharedDataLocalOnly": "Спільні дані керуються на комп’ютері, де працюють ці агенти.",
  "error.backend.browserUrlProtocol": "Дозволено лише URL браузера з HTTP(S).",
  "error.backend.sunshineNotReady": "Sunshine не став готовим.",
  "error.backend.sunshineNotReadyReason": "Sunshine не став готовим: {reason}",
  "error.backend.channelLeadModelUnavailable": "Модель керівника каналу недоступна.",
  "error.backend.contextCompactionIneffective":
    "Стиснення не зменшує цей чат: після двох стиснень він досі займає {percent}% контекстного вікна моделі, тому OpenBot припиняє стискати його. Більшу частину вікна займають інструменти та інструкції. Вимкни непотрібні сервери MCP або керування комп’ютером для цього агента чи обери модель із більшим вікном, а потім почни новий чат.",
  "error.backend.contextCompactionStopped":
    "Два стиснення цього чату поспіль не вдалися, тому OpenBot припиняє автоматично стискати його. Кожна спроба надсилає весь чат моделі й витрачає ліміт твого тарифу. Натисни «Стиснути зараз», щоб спробувати ще раз, або почни новий чат.",
  "error.backend.contextCompactionRetrying":
    "Провайдер не зміг стиснути цей чат і повторює спробу. Нові повідомлення в цьому чаті чекають завершення стиснення. Якщо воно не завершиться найближчим часом, OpenBot зупинить його й надішле твої повідомлення.",
  "error.backend.contextCompactionFailed":
    "Стиснення цього чату не вдалося. Чат не змінився. Повідомлення з черги зараз передаються агенту.",
  "error.backend.contextCompactionTimedOut":
    "Час стиснення цього чату вичерпано, тому OpenBot зупинив його. Чат не змінився. Повідомлення з черги зараз передаються агенту.",
  "error.backend.providerModelAtCapacity":
    "Модель перевантажена. Провайдер повторить спробу за кілька хвилин. Щоб продовжити зараз, зупини крок і обери іншу модель.",
  "error.backend.providerRetrying":
    "Провайдер не виконав цей запит {attempts} разів і повторює спробу. Якщо агент не продовжить, зупини крок.",
  "error.backend.providerRetryingLargeContext":
    "Провайдер не виконав цей запит {attempts} разів і повторює спробу. Цей чат займає {percent}% контекстного вікна моделі. Якщо агент не продовжить, зупини крок — тоді OpenBot стисне чат перед наступним повідомленням.",
  "error.backend.sharedDataUnavailable": "Спільні дані недоступні.",
  "error.backend.shuttingDown": "OpenBot завершує роботу.",
  "error.backend.channelUnconfirmedStart":
    "У каналі є непідтверджений запуск доручення. Перевір його результат перед видаленням.",
  "error.backend.channelNotFound": "Канал не знайдено.",
  "error.backend.channelMemberUnavailable": "Учасник каналу недоступний.",
  "error.backend.channelInstructionsTooLong": "Скороти інструкції до 2 000 символів. Довші інструкції не зберігаються.",
  "error.backend.channelWaitBeforeNewConversation":
    "Зачекай завершення роботи в цьому каналі, а потім почни новий діалог.",
  "error.backend.channelWaitBeforeCompact": "Зачекай завершення роботи в цьому каналі, а потім стисни його.",
  "error.backend.channelWaitBeforeDeleteHistory":
    "Зачекай завершення роботи в цьому каналі, а потім видали його історію.",
  "error.backend.channelCompactUnavailable":
    "Жоден учасник цього каналу зараз не може стиснути контекст. Учасник має спочатку відповісти в каналі, а його провайдер має підтримувати стиснення.",
  "error.backend.channelCompactNoSession":
    "Учасники цього каналу ще не мають діалогу для стиснення. Стисни його після того, як учасник відповість у каналі.",
  "error.backend.channelCompactNotSupported":
    "Жоден учасник цього каналу не може стискати контекст за запитом. Учасники, що підтримують це, стискають контекст автоматично при майже повному заповненні.",
  "error.backend.channelCompactProviderUnavailable":
    "Провайдер учасників каналу зараз не працює. Онови провайдерів, а потім стисни канал знову.",
  "error.backend.channelArchived": "Віднови цей канал перед надсиланням повідомлень або зміною завдань.",
  "error.backend.channelArchiveRunning": "Зупини поточну роботу в цьому каналі, а потім видали його.",
  "error.backend.channelReferenceUnavailable": "Повідомлення каналу, на яке є посилання, недоступне.",
  "error.backend.channelTaskNotFound": "Завдання каналу не знайдено.",
  "error.backend.channelTaskComplete": "Це завдання вже виконано.",
  "error.backend.channelTaskNotStopped": "Скасувати можна лише зупинене або невдале завдання.",
  "error.backend.channelSelectAgent": "Обери агента.",
  "error.backend.channelLeadRequired": "Обери доступного керівника каналу або признач це завдання учаснику.",
  "error.backend.channelRoutingTooLong":
    "Цей запит перевищує ліміт контексту маршрутизації. Обери учасника або надішли коротший запит.",
  "error.backend.channelTaskMemberRequired": "Обери учасника для цього завдання.",
  "error.backend.channelTaskStopped": "Зупинено. Продовжи або перепризнач це завдання.",
  "error.backend.channelSteerUnconfirmed":
    "Агент не підтвердив отримання твого нового повідомлення. Перевір його останню відповідь, а потім продовжи або перепризнач це завдання.",
  "error.backend.channelRoutingUnreadable": "Керівник не зміг спрямувати це повідомлення. Перепризнач його учаснику.",
  "error.backend.channelRoutingFailed": "Маршрутизація не вдалася. Обери учасника або спробуй ще раз.",
  "error.backend.channelLeadTimedOut": "Керівник каналу не відповів вчасно. Обери учасника або спробуй ще раз.",
  "error.backend.channelLeadFailed":
    "Керівник каналу не зміг спрямувати це повідомлення. Обери учасника або спробуй ще раз.",
  "error.backend.channelLeadBusy": "Модель керівника зараз зайнята. Спробуй за кілька хвилин або обери учасника.",
  "error.backend.channelLeadOffline": "Модель керівника втратила з’єднання. Спробуй ще раз або обери учасника.",
  "error.backend.channelLeadSignIn": "Термін дії входу в провайдера керівника минув. Увійди знову або обери учасника.",
  "error.backend.channelLeadModelGone":
    "Модель керівника недоступна. Обери іншу модель для керівника або обери учасника.",
  "error.backend.channelLeadRefused":
    "Модель керівника відхилила цей запит. Обери учасника або іншу модель для керівника.",
  "error.backend.channelLeadNotPermitted":
    "Провайдер керівника відмовив у доступі для цього облікового запису. Перевір обліковий запис або обери учасника.",
  "error.backend.channelLeadBilling":
    "На обліковому записі керівника немає кредитів або тариф не включає цю модель. Перевір тариф або обери учасника.",
  "error.backend.channelLeadUsageLimit":
    "Модель керівника досягла ліміту використання. Обери учасника або іншу модель для керівника.",
  "error.backend.channelLeadBlocked": "Провайдер керівника заблокував цей запит. Зміни запит або обери учасника.",
  "error.backend.channelLeadNoAnswer": "Модель керівника не надала відповіді. Спробуй ще раз або обери учасника.",
  "error.backend.channelLeadProviderError":
    "Провайдер керівника повернув помилку. Спробуй за кілька хвилин або обери учасника.",
  "error.backend.channelLeadStopped":
    "Модель керівника зупинилася до того, як відповіла. Спробуй ще раз або обери учасника.",
  "error.backend.channelRequestMemberRequired": "Обери учасника для цього запиту.",
  "error.backend.channelDeliveryNotCreated": "Доставку каналу не створено.",
  "error.backend.channelAssignmentStopped": "Це доручення каналу зупинено або замінено.",
  "error.backend.channelAssigneeUnavailable": "Призначений агент недоступний.",
  "error.backend.channelAssigneeRemoved": "Призначеного учасника видалено.",
  "error.backend.channelAssigneeReassign": "Призначений учасник недоступний. Перепризнач це завдання.",
  "error.backend.channelAssignmentChanged": "Це доручення каналу змінилося.",
  "error.backend.channelMemberRequired": "Обери доступного учасника цього каналу.",
  "error.backend.memoryEssentialBudget":
    "Ключові спогади перевищують ліміт запиту. Переведи частину записів у режим пошуку за потреби та спробуй ще раз.",
  "error.backend.memorySelectionConflict": "Спогад змінився. Перезавантаж його та спробуй ще раз.",
  "error.backend.memorySelectionUserControlled": "Цим вибором спогадів керує користувач. Збережи вибір користувача.",
  "error.backend.memorySearchQuery": "Введи одне або кілька слів для пошуку (до 256 символів).",
  "error.backend.memoryOperationFailed": "Операція з пам’яттю не вдалася. Спробуй ще раз.",
  "error.backend.memoryGone": "Цього спогаду більше не існує.",
  "error.backend.routineGone": "Цієї автозадачі більше не існує.",
  "error.backend.routineCheckScriptInvalid": "Скрипт перевірки має бути назвою файлу в папці скриптів агента.",
  "error.backend.routineEndTimeInvalid": "Вкажи коректні дату й час завершення.",
  "error.backend.routineEndTimePassed": "Обери час завершення в майбутньому.",
  "error.backend.routineRunGone": "Цього запуску автозадачі більше не існує.",
  "error.backend.routineProviderFailures":
    "Під час трьох останніх запусків «{name}» за розкладом запити до провайдера завершилися помилкою. Розклад залишається активним. Перевір історію запусків і модель агента.",
  "error.backend.routineRunFailedNoReason":
    "Запуск зупинився з помилкою, але причина не надійшла. Відкрий запуск, щоб переглянути дії агента.",
  "error.backend.turnNotStarted": "Провайдер не запустив цей крок.",
  "error.backend.turnStartUnconfirmed":
    "{provider} не підтвердив вчасно, що запустив це повідомлення. OpenBot не надсилає його повторно, щоб робота не запустилася двічі. OpenBot чекає до 5 хвилин на запуск агента.",
  "error.backend.turnStartAbandoned":
    "Агент не запустив це повідомлення протягом 5 хвилин. Надішли повідомлення знову.",
  "error.backend.routineResultConnectionOff": "Це підключення повідомлень вимкнено або видалено. Обери інше місце.",
  "error.backend.routineResultNoDelivery": "Цей запуск не має відповіді для повторного надсилання.",
  "error.backend.channelMemoryLimit": "Канал може мати щонайбільше {limit} спогадів.",
  "error.backend.channelRoutineLimit": "Канал може мати щонайбільше {limit} автозадач.",
  "error.backend.agentRoutineLimit": "Агент може мати щонайбільше {limit} автозадач.",
  "error.backend.agentMemoryLimit": "Агент може мати щонайбільше {limit} спогадів.",
  "error.backend.agentMemoryLimitReached":
    "Збережено {saved} з {limit} спогадів. Щоб звільнити місце, онови один спогад за memoryId, об’єднавши текст двох пов’язаних спогадів, і забудь інший, або забудь спогад, який більше не актуальний. Потім спробуй ще раз.",
  "error.backend.agentMemoryArchivesLeastUsed":
    "Збережено спогадів — {saved} із {limit}. Після збереження цього спогаду до архіву перейде той, який найдовше не використовували. Інструмент search_memories також знаходить архівні спогади й відновлює їх.",
  "error.backend.agentMemoryArchiveFull":
    "В агента вже {limit} спогадів. Жоден із них не можна перемістити до архіву автоматично. Спершу видали або архівуй один зі спогадів.",
  "error.backend.agentMemoryLimitExceeded":
    "Збережено {saved} спогадів за ліміту {limit}. Ліміт, установлений користувачем, менший за кількість збережених спогадів. Не забувай спогади, щоб звільнити місце. Повідом користувача, що цей спогад не збережено.",
  "error.backend.channelHistoryArriving": "Спільне повідомлення ще надходить. Продовж, коли воно завершиться.",
  "error.backend.channelHistoryLeadRequired": "Обери керівника каналу, щоб підготувати спільну історію.",
  "error.backend.channelHistoryInvalid": "Зведення історії некоректне. Продовж, щоб спробувати ще раз.",
  "error.backend.channelContextTooLong":
    "Це доручення перевищує ліміт спільного контексту. Надішли коротший запит або перепризнач його.",
  "error.backend.draftAttachmentLimit": "Зберігай щонайбільше {limit} чернеток вкладень.",
  "error.backend.recipientRequired": "Потрібен принаймні один отримувач.",
  "error.backend.recipientLimit": "Повідомлення може мати щонайбільше {limit} отримувачів.",
  "error.backend.attachmentDraftGone": "Прикріплений файл більше недоступний. Видали його та прикріпи знову.",
  "error.backend.attachmentInQueueEdit": "Вкладення належить редагуванню черги.",
  "error.backend.messageEmpty": "Повідомлення не може бути порожнім.",
  "error.backend.attachLimit": "Прикріпи щонайбільше {limit} файлів.",
  "error.backend.queuedMessageNotFound": "Повідомлення в черзі не знайдено.",
  "error.backend.cancelQueuedOnly": "Скасувати можна лише повідомлення в черзі.",
  "error.backend.messageBeingEdited": "Це повідомлення зараз редагується. Спочатку збережи або скасуй редагування.",
  "error.backend.queuedMessageUnavailable": "Це повідомлення в черзі більше недоступне.",
  "error.backend.editedOnOtherDevice": "Це повідомлення редагується на іншому пристрої.",
  "error.backend.editUnavailable": "Це редагування більше недоступне.",
  "error.backend.attachmentInOtherEdit": "Вкладення належить іншому редагуванню.",
  "error.backend.messageBeingSaved": "Це повідомлення зараз зберігається. Спробуй знову після завершення.",
  "error.backend.editQueuedOnly": "Редагувати можна лише повідомлення в черзі.",
  "error.backend.attachmentNotInMessage": "Вкладення не належить повідомленню в черзі.",
  "error.backend.queueOrderStale": "Порядок черги застарів. Онови чергу та спробуй ще раз.",
  "error.backend.fileGone": "Файл не існує або вже видалений.",
  "error.backend.managedAttachmentChanged": "Кероване вкладення відсутнє або змінилося: {name}",
  "error.backend.mailboxStateCorrupt":
    "Стан поштової скриньки пошкоджено або створено новішою версією OpenBot; перезапис відхилено.",
  "error.backend.recipientDeleting": "Отримувач зараз видаляється. Спробуй ще раз після завершення видалення.",
  "error.backend.recipientHidden": "Цей агент прихований. Віднови його, щоб надсилати повідомлення.",
  "error.backend.agentIdUnknown":
    "Немає агента з ідентифікатором {id}. Отримай ідентифікатори з openbot.list_agents і спробуй ще раз.",
  "error.backend.agentIdNear":
    "Немає агента з ідентифікатором {id}. Агент {name} має майже такий самий ідентифікатор {nearId}. Якщо мається на увазі цей агент, повтори спробу з його ідентифікатором.",
  "error.backend.replyReferenceUnknown":
    "replyToMessageId {id} не вказує на жодне повідомлення. Використай Message ID повідомлення, на яке відповідаєш, або не вказуй replyToMessageId.",
  "error.backend.replyReferenceRequests": "Повідомлення від цих отримувачів у цьому кроці: {ids}.",
  "error.backend.attachBetween": "Прикріпи від 1 до {limit} файлів.",
  "error.backend.attachmentNotFile": "Вкладення не є файлом: {path}",
  "error.backend.generatedImageTooLarge": "Згенероване зображення перевищує ліміт у 100 МБ.",
  "error.backend.generatedVideoTooLarge": "Згенероване відео перевищує ліміт у 100 МБ.",
  "error.backend.videoGenerationFailed": "Генерація відео не вдалася.",
  "error.backend.videoGenerationNoVideo": "Генерація відео не повернула відео.",
  "error.backend.videoGenerationInterrupted": "Генерацію відео перервано.",
  "error.backend.grokVideoNoQuota":
    "Твій обліковий запис Grok не може створювати відео. Натомість згенеруй відео за кредити.",
  "error.backend.attachmentNotRegularFile": "Прикріпити можна лише звичайні файли: {name}",
  "error.backend.attachmentCopyFailed": "OpenBot не зміг скопіювати {name}.",
  "error.backend.routineNameRequired": "Потрібна назва автозадачі.",
  "error.backend.routineNameTooLong": "Назва автозадачі задовга.",
  "error.backend.routineInstructionRequired": "Потрібна інструкція автозадачі.",
  "error.backend.routineInstructionTooLong": "Інструкція автозадачі задовга.",
  "error.backend.routineScheduleInvalid": "Розклад автозадачі некоректний.",
  "error.backend.routineIntervalTooShort":
    "Інтервал автозадачі має становити принаймні {minutes} хв. Використай {minutes} хв чи більше або щоденний, щотижневий чи cron-розклад.",
  "error.backend.routineIntervalTooShortFixed":
    "Інтервал автозадачі має становити принаймні {minutes} хв. Використай {minutes} хв чи більше або фіксований час.",
  "error.backend.routineCronTooOften": "Власний розклад не може запускатися частіше, ніж кожні {minutes} хв.",
  "error.backend.routineAnchorInvalid": "Опорний час інтервалу автозадачі некоректний.",
  "error.backend.routineNoOccurrence": "Розклад не має жодного запуску в межах наступних п’яти років.",
  "error.backend.routineOncePassed": "Час цієї одноразової автозадачі вже в минулому. Обери пізнішу дату або час.",
  "error.backend.routineTimezoneInvalid": "Часовий пояс автозадачі некоректний.",
  "error.backend.routineCronFields": "Власний розклад має містити п’ять полів cron.",
  "error.backend.routineCronValueInvalid": "Значення cron для поля {field} некоректне.",
  "error.backend.routineCronFieldEmpty": "Поле cron {field} порожнє.",
  "error.backend.routineDeletionBusy": "Для цього агента вже триває видалення іншої автозадачі.",
  "error.backend.routineWaitForAgent": "Зачекай завершення операції агента перед запуском автозадачі.",
  "error.backend.routineRunStarting": "Цей запуск автозадачі ще стартує. Спробуй знову після початку кроку.",
  "error.backend.routineRunNoSession":
    "OpenBot не може перервати активний запуск автозадачі, бо сесія її провайдера недоступна.",
  "error.backend.interruptSelf": "Агент не може перервати самого себе.",
  "error.backend.interruptOtherWork":
    "Цей агент виконує завдання, яке не починало твоє повідомлення. Зупинити його може лише користувач або відправник того завдання.",
  "error.backend.interruptSharedWork":
    "Цей крок агента обробляє твоє повідомлення разом із повідомленням користувача чи іншого агента. Зупинити його може лише користувач кнопкою «Зупинити агента» в чаті цього агента.",
  "error.backend.interruptStarting": "Цей агент усе ще запускає крок. Спробуй знову після початку кроку.",
  "error.backend.interruptNoSession": "OpenBot не може перервати цього агента, бо сесія його провайдера недоступна.",
  "error.backend.memoryTextRequired": "Потрібен текст спогаду.",
  "error.backend.memoryTextTooLong": "Текст спогаду задовгий.",
  "error.backend.mcpServerGone": "Цього сервера MCP більше не існує.",
  "error.backend.routineFlowLinkGone": "Цього з’єднання більше не існує.",
  "error.backend.routineFlowSameAgent": "Агент не може передавати роботу сам собі.",
  "error.backend.routineFlowIntoOwner":
    "Автозадача починається з власного агента, тому цей агент не може приймати роботу від іншого.",
  "error.backend.routineFlowNotOnPath": "Цей агент ще не входить до автозадачі. Спочатку підключи його до автозадачі.",
  "error.backend.routineFlowDuplicate": "Ці агенти вже з’єднані в цій автозадачі.",
  "error.backend.routineFlowCycle": "Це з’єднання утворило б цикл.",
  "error.backend.routineFlowLinkLimit": "Автозадача може мати щонайбільше {limit} з’єднань.",
  "error.backend.agentWaitLimit":
    "Цей агент уже має {count} відкритих очікувань. Закрий одне очікування через openbot.close_wait, перш ніж відкривати нове.",
  "error.backend.agentWaitGone": "Це очікування не відкрите. Агент закрив його або хтось його скасував.",
  "error.backend.agentWaitNoRequest": "Очікуванню потрібне повідомлення для продовження. Цей крок не має повідомлення.",
  "error.backend.agentWaitOwnChatOnly":
    "Відкривай очікування у власному чаті або в бічній гілці. Канал або діалог месенджера не може очікувати.",
  "error.backend.agentWaitNoteRequired": "Додай коротку нотатку про те, чого стосується очікування.",
  "error.backend.agentWaitRoutineGone": "Цей агент не має автозадачі з таким ідентифікатором.",
  "error.backend.agentWaitNoRoutine":
    "Очікування пробуджує лише запуск однієї з твоїх автозадач, а в тебе немає автозадач. Створи її через openbot.create_routine, а потім відкрий очікування.",
  "error.backend.markUnreadRemoteUnsupported":
    "Позначення повідомлення як непрочитаного доступне лише для агентів на цьому комп’ютері.",
  "error.backend.messageDeleteUnsupported": "Цей сервер не підтримує видалення повідомлень.",
  "error.backend.messageDeleteNotFound": "Цього повідомлення немає в чаті.",
  "error.backend.messageDeleteBusy": "Це повідомлення є частиною активного кроку. Видали його після завершення кроку.",
  "error.backend.messageDeleteForbidden": "Можна видаляти лише власні надіслані повідомлення.",
  "error.backend.messagePinNotFound": "Повідомлення для закріплення немає в цьому чаті.",
  "error.backend.messagePinLimit":
    "У цьому чаті вже 50 закріплених повідомлень. Відкріпи одне, перш ніж закріплювати інше.",
  "error.backend.routineFlowHandoffFailed": "Автозадача не змогла передати роботу цьому агенту.",
  "error.backend.mcpServerLimit": "OpenBot зберігає щонайбільше {limit} серверів MCP.",
  "error.backend.mcpServerNameTaken": "Сервер MCP із назвою {name} уже існує.",
  "error.backend.mcpServerInvalid": "OpenBot не може зберегти цю конфігурацію сервера MCP.",
  "error.backend.mcpHeaderNameInvalid":
    "Назви заголовків не можуть містити пробілів або символів на кшталт : ( ) /. Використай назву, як-от Authorization, і вкажи ключ або токен у полі «Значення».",
  "error.backend.mcpServerNoAnswer": "Сервер не відповів за {seconds} с.",
  "error.backend.mcpServerNoAnswerWithOutput": "Сервер не відповів за {seconds} с. Вивід: {detail}",
  "error.backend.mcpSignInNotAccepted": "Сервер не прийняв цей вхід.",
  "error.backend.mcpSignInGrantRefused":
    "Сервер не прийняв вхід. Увійди знову. Якщо проблема повторюється, переконайся, що твій обліковий запис належить до того самого сайту чи регіону, що й ця програма.",
  "error.backend.mcpSignInAccountRefused":
    "Сервер відхилив обліковий запис, через який виконано вхід. Перевір, чи цей обліковий запис може користуватися сервісом. Щоб використати інший обліковий запис, вийди та ввійди знову.",
  "error.backend.mcpSignInClientRefused":
    "Сервер входу не прийняв OpenBot після завершення входу. Увійди знову: OpenBot зареєструється на сервері повторно.",
  "error.backend.googleSignInNeedsAccount":
    "Спочатку ввійди у свій обліковий запис OpenBot. Це потрібно OpenBot для завершення входу через Google.",
  "error.backend.googleSignInUnavailable": "OpenBot не зміг завершити вхід через Google. Спробуй пізніше.",
  "error.backend.googleMcpDailyLimit":
    "{service} досяг денного ліміту OpenBot для цього облікового запису Google. Він знову запрацює завтра.",
  "error.backend.googleMcpLimited": "Google тимчасово обмежив використання {service}. Спробуй пізніше.",
  "error.backend.googleAppsLimitReached":
    "{service} зупинено: цей сервер вичерпав місячний ліміт кредитів для програм Google. Власник або адміністратор може змінити ліміт у розділі «Налаштування сервера > Програми Google».",
  "error.backend.googleAppsNoCredits":
    "{service} зупинено: на цьому сервері недостатньо кредитів для нових викликів програм Google. Власник або адміністратор може придбати кредити у розділі «Налаштування сервера > Програми Google».",
  "error.backend.googleAppsCreditsUnavailable":
    "OpenBot зараз не може отримати кредити для викликів {service}. Спробуй пізніше.",
  "error.backend.googleAppsMonthlyLimit":
    "На цьому сервері цього місяця не залишилося платних викликів програм Google. Поповни кредити та спробуй ще раз.",
  "error.backend.mcpSignInAppRefused":
    "Сервер входу не прийняв програму для входу цього сервера. Перевір client ID та client secret програми для входу й увійди знову.",
  "error.backend.mcpSignInAppSecretMissing":
    "Сервер входу потребує client secret. Введи client secret у програмі для входу цього сервера й увійди знову.",
  "error.backend.mcpCommandNotFound": "Команду не знайдено: {command}",
  "error.backend.mcpProviderLimit":
    "Цей агент може використовувати лише обмежену кількість серверів MCP. Щоб увімкнути цей сервер, вимкни сервер MCP, який агенту не потрібен.",
  "error.backend.mcpRegistrationRefused":
    "Сервер входу ще не приймає OpenBot як програму. Твій обліковий запис тут ні до чого. Використай інший спосіб підключення, наприклад локальний сервер MCP.",
  "error.backend.mcpRegistrationUnavailable":
    "Сервер входу не може зареєструвати OpenBot як програму. Твій обліковий запис тут ні до чого. Щоб підключитися, збережи цей сервер у розділі «Маркетплейс, Програми», а потім додай до нього програму для входу.",
  "error.backend.mcpSignInAppNeeded":
    "Сервер входу не може зареєструвати OpenBot як програму. Твій обліковий запис тут ні до чого. Щоб підключитися, відкрий цей сервер у розділі «Маркетплейс, Програми», натисни «Перевірити з’єднання», а потім додай програму для входу.",
  "error.backend.mcpSignInAbandonedGeneric": "Вхід перервано.",
  "error.backend.mcpSignInForgotten": "Вхід MCP було забуто під час виконання.",
  "error.backend.mcpSignInAbandoned": "Вхід MCP перервано.",
  "error.backend.mcpSignInNoBrowser": "Цей вхід MCP не може відкрити браузер.",
  "error.backend.mcpSignInNotWebPage": "Адреса входу не є вебсторінкою.",
  "error.backend.mcpSignInRequired": "Цей сервер вимагає входу. Обери «Увійти», щоб продовжити в браузері.",
  "error.backend.mcpSignInOnHost": "Цей сервер вимагає входу. Увійди в нього в OpenBot на хост-комп’ютері.",
  "error.backend.mcpSignInNeedsHttps":
    "Цей сервер вимагає входу, а OpenBot виконує вхід лише через HTTPS. Зміни URL на {url}.",
  "error.backend.mcpSignInOtherAddress":
    "Цей сервер виконує вхід лише за адресою {url}. Зміни URL на цю адресу й увійди знову.",
  "error.backend.mcpSignInCancelled": "Вхід скасовано.",
  "error.backend.mcpSignInTimedOut": "Вхід не завершено в браузері.",
  "error.backend.mcpSignInRefused": "Сторінка входу відмовила в доступі. Увійди знову.",
  "error.backend.mcpSignInResponseTimedOut": "Відповідь на вхід не надійшла вчасно.",
  "error.backend.mcpSignInMetadataUnreadable":
    "OpenBot не зміг прочитати дані входу цього сервера. Перевір адресу сервера та спробуй ще раз.",
  "error.backend.mcpSignInAnswerUnreadable":
    "Сервер входу надіслав відповідь, яку OpenBot не може прочитати. Якщо сервіс надає API-ключ або токен, додай його в налаштування цього сервера та перевір з’єднання знову.",
  "error.backend.mcpServerExited":
    "Сервер зупинився до відповіді. Запусти команду в терміналі, щоб побачити її помилку.",
  "error.backend.mcpServerExitedWithOutput": "Сервер зупинився до відповіді. Вивід: {detail}",
  "error.backend.mcpServerDownloadFailed":
    "Сервер не запустився, бо його завантаження не вдалося. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.backend.mcpServerFailedToStart": "Сервер не запустився: {reason}",
  "error.backend.mcpServerProgramMissing":
    "OpenBot не зміг запустити сервер MCP {name}, бо його програма не встановлена на комп’ютері, де працює OpenBot. Встанови програму, що надає {name}, на тому комп’ютері або вимкни {name} у розділі «Маркетплейс, Програми».",
  "error.backend.mcpServerToolNameUnsupported":
    "Провайдер {provider} не приймає назву інструмента {tool}, тому не може використовувати MCP-сервер {name}. Інші провайдери й надалі можуть використовувати {name}.",
  "error.backend.mcpServerToolSchemaUnsupported":
    "{provider} не може використовувати сервер MCP {name}, бо його інструмент {tool} має формат вхідних даних, який {provider} не підтримує. Агенти {provider} працюють без {name}. Агенти інших провайдерів можуть користуватися ним і далі.",
  "error.backend.mcpServerToolCheckPending":
    "Агенти {provider} не використовують сервер MCP {name} у цьому чаті, бо {name} не надіслав список інструментів вчасно. Наступний чат зможе використовувати {name}, коли OpenBot перевірить його інструменти.",
  "error.backend.mcpServerStartAbandoned":
    "{provider} припинив очікування до запуску сервера, тому його агенти не отримали інструменти цього сервера.",
  "error.backend.mcpServerStoppedDuringCall": "Сервер MCP зупинився до відповіді на цей виклик.",
  "error.backend.mcpToolSchemaRefused":
    "Його інструмент {tool} має формат вхідних даних, який цей провайдер не може прочитати. Агенти інших провайдерів отримують цей сервер і далі.",
  "error.backend.mcpServerSignInForProvider":
    "{provider} не зміг використати сервер MCP {name}, бо сервер вимагає входу. Відкрий {name} у розділі «Маркетплейс, Програми» та обери «Увійти».",
  "error.backend.mcpServerKeyForProvider":
    "{provider} не зміг використати сервер MCP {name}, бо сервер вимагає ключа. Відкрий {name} у розділі «Маркетплейс, Програми», натисни «Редагувати» та введи правильний ключ у розділі «Заголовки».",
  "error.backend.mcpServerFailedForProvider":
    "{provider} не зміг запустити сервер MCP {name}. Відкрий {name} у розділі «Маркетплейс, Програми» та натисни «Перевірити з’єднання», щоб дізнатися причину.",
  "error.backend.mcpServerFailedInProvider":
    "{provider} не зміг запустити сервер MCP {name}. Його інструменти недоступні для {provider}. {provider} запускає сервер самостійно, тому перевірка з’єднання в OpenBot може проходити успішно. Почни новий чат, щоб спробувати ще раз.",
  "error.backend.mcpServerTimedOutInProvider":
    "{provider} не зміг запустити сервер MCP {name}, бо сервер не відповів вчасно. Почни новий чат, щоб спробувати ще раз.",
  "error.backend.mcpServerUnavailableInProvider":
    "{provider} не зміг запустити сервер MCP {name}, бо сервер зараз недоступний. Зачекай кілька хвилин і почни новий чат, щоб спробувати ще раз.",
  "error.backend.mcpServerUnreachableInProvider":
    "{provider} не зміг зв’язатися із сервером MCP {name}. Відкрий {name} у розділі «Маркетплейс, Програми» та переконайся, що адреса правильна й сервер працює. Потім почни новий чат, щоб спробувати ще раз.",
  "error.backend.githubToolsNotStarted":
    "{provider} не зміг отримати інструменти GitHub, бо GitHub не відповів. Відкрий GitHub у розділі «Маркетплейс, Програми» та підключи його знову, якщо буде запит. Потім почни новий чат, щоб спробувати ще раз.",
  "error.backend.computerUseNotStarted":
    "{provider} не зміг запустити Керування комп’ютером, тому агенти зараз не можуть користуватися іншими програмами. Почни новий чат, щоб спробувати ще раз. Якщо помилка повториться, перезапусти OpenBot і перевір налаштування в розділі «Налаштування, Керування комп’ютером».",
  "error.backend.mcpAppReconnect":
    "{name} у ChatGPT просить увійти знову. Перепідключи {name} у ChatGPT, а потім звернися до агента знову.",
  "error.backend.mcpAppAutoReview":
    "Ця програма ChatGPT не працює, коли агент має режим «Спочатку запитувати» або «Повний доступ». Програма потребує автоматичної перевірки схвалення Codex, яку OpenBot ще не підтримує. Можеш спробувати режим «Лише робочий простір» для доступу в налаштуваннях агента, а потім знову звернутися до агента.",
  "error.backend.mcpServerSignInPage":
    "Сервер MCP {name} попросив увійти на вебсторінці. OpenBot не відкриває цю сторінку для сервера, тому відхилив запит. Відкрий {name} у розділі «Маркетплейс, Програми» та ввійди, а потім знову звернися до агента.",
  "error.backend.mcpServerRequestDeclined":
    "Сервер MCP {name} запитав дію, яку OpenBot не може показати, тому OpenBot відхилив її.",
  "error.backend.mcpRequestDeclined": "Сервер MCP запитав дію, яку OpenBot не може показати, тому OpenBot відхилив її.",
  "error.backend.mcpOAuthProxyUnavailable":
    "OpenBot не зміг запустити локальне з’єднання для входу на цей сервер. Перезапусти OpenBot і спробуй ще раз.",
  "error.backend.mcpOAuthSignInNeeded":
    "Сесія входу на цей сервер MCP завершилася. Користувач має ввійти в нього знову в OpenBot.",
  "error.backend.mcpOAuthRequestRefused":
    "Сервер MCP відхилив цей запит, хоча вхід на нього досі активний. Можливо, обліковий запис не має доступу до цього інструмента або під час входу не надано всі потрібні дозволи. Користувач може перевірити тариф і доступи облікового запису на сервісі або ввійти на сервер знову в OpenBot і надати всі запитані дозволи.",
  "error.backend.mcpOAuthScopeNeeded":
    "Для цього запиту сервер MCP потребує більше прав, ніж надав поточний вхід. Вхід збережено для інших інструментів. Користувач має ввійти на сервер знову в OpenBot і надати запитані права.",
  "error.backend.mcpApprovalDeclined":
    "Користувач не схвалив цю дію в OpenBot, тому програма не виконала її. Не повторюй її, доки користувач не попросить.",
  "error.backend.mcpApprovalClosed":
    "Запит на схвалення цієї дії закрився до відповіді користувача, тому програма не виконала її. Запитай користувача перед повторною спробою.",
  "error.backend.mcpApprovalNobodyAnswers":
    "Ця програма вимагає схвалення користувача для цієї дії, але в цьому діалозі ніхто не може відповісти на схвалення (наприклад, у діалозі месенджера або коли OpenBot не може визначити, який чат зробив виклик). Програма не виконала дію. Попроси користувача зробити це в чаті OpenBot або в самій програмі.",
  "error.backend.mcpApprovalUnavailable":
    "Ця програма вимагає схвалення користувача для цієї дії, але цей агент ще не може показувати схвалення. Нічого не змінено. Користувач може виконати цю дію безпосередньо в програмі, наприклад на її вебсторінці.",
  "error.backend.mcpServerUnreachable": "OpenBot не зміг зв’язатися із сервером. Перевір URL та мережу.",
  "error.backend.mcpServerCertificateUntrusted":
    "OpenBot не довіряє сертифікату безпеки цього сервера. Переконайся, що комп’ютер, де працює OpenBot, довіряє йому. Якщо сертифікат додано до довірених після запуску OpenBot, вийди з OpenBot на тому комп’ютері та відкрий його знову.",
  "error.backend.mcpLocalServerOff":
    "За адресою {address} на цьому комп’ютері жоден сервер не відповідає. Запусти сервер або ввімкни його в програмі, яка ним керує, і спробуй ще раз.",
  "error.backend.mcpServerBlocked":
    "Цей комп’ютер заблокував з’єднання із сервером. Перевір брандмауер або захисне ПЗ та спробуй ще раз.",
  "error.backend.mcpServerIncompatible":
    "За цією адресою щось відповіло, але не як сервер MCP через Streamable HTTP. Перевір URL і онови програму, що запускає сервер.",
  "error.backend.mcpServerKeyNotAccepted": "Сервер не прийняв API-ключ. Перевір ключ і спробуй ще раз.",
  "error.backend.mcpRemoteBridge":
    "{reason} Ця команда запускає міст mcp-remote. Натомість обери Streamable HTTP з адресою {url}, і OpenBot виконає вхід.",
  "error.backend.oauthNotHttps": "Кінцева точка OAuth {origin} не використовує HTTPS, тому облікові дані не надіслано.",
  "error.backend.oauthTooManyRedirects": "Кінцева точка OAuth виконала забагато перенаправлень.",
  "error.backend.oauthRedirectOrigin": "Кінцева точка OAuth перенаправила на {origin}, тому облікові дані не передано.",
  "error.backend.oauthTimedOut": "Кінцева точка OAuth {origin} не відповіла вчасно.",
  "error.backend.oauthResponseTooLarge": "Кінцева точка OAuth {origin} надіслала завелику відповідь.",
  "error.backend.oauthResponseUnreadable": "Відповідь кінцевої точки OAuth {origin} неможливо прочитати.",
  "error.backend.mcpOAuthPrivateEndpoint":
    "Кінцева точка OAuth {origin} розташована у приватній мережі, а сервер MCP публічний, тому облікові дані не надіслано.",
  "error.backend.sidebarSectionLimit": "Сервер може мати щонайбільше {limit} розділів бічної панелі.",
  "error.backend.sectionNameRequired": "Потрібна назва розділу.",
  "error.backend.sectionNameTooLong": "Назва розділу задовга.",
  "error.backend.sidebarFolderTooDeep": "Папки можуть мати глибину не більше трьох рівнів.",
  "error.backend.sidebarFolderMoveInvalid": "Цю папку не можна перемістити туди.",
  "error.backend.libraryFolderName": "Назва папки має містити від 1 до {limit} символів.",
  "error.backend.libraryFolderLimit": "Сервер може мати щонайбільше {limit} папок бібліотеки.",
  "error.backend.libraryFolderFileLimit": "У папках бібліотеки забагато файлів.",
  "error.backend.libraryFolderTooDeep": "Папки бібліотеки можуть мати глибину не більше {limit} рівнів.",
  "error.backend.libraryFolderGone": "Папка не існує або вже видалена.",
  "error.backend.libraryFolderOtherAgent": "Файл можна перемістити лише в папку його агента.",
  "error.backend.libraryFolderMoveInvalid": "Цю папку не можна перемістити туди.",
  "error.backend.dashboardCardLimit": "Панель керування може містити щонайбільше {limit} карток.",
  "error.backend.dashboardCardGone": "Картка не існує або вже видалена.",
  "error.backend.customWidgetLimit": "Цей сервер може містити щонайбільше {limit} віджетів головного екрана.",
  "error.backend.customWidgetGone": "Віджет не існує або вже видалений.",
  "error.backend.customWidgetPictureGone": "Зображення віджета не існує або вже замінене.",
  "error.backend.dashboardCardSize": "Картка не може мати такий розмір.",
  "error.backend.dashboardChart": "Графік на картці некоректний.",
  "error.backend.dashboardContent": "Заголовок або вміст картки порожній чи задовгий.",
  "error.backend.dashboardRefresh": "Автоматичне оновлення потребує команди й інтервалу від 10 секунд до 1 дня.",
  "error.backend.dashboardPageLimit": "Панель керування може містити щонайбільше {limit} сторінок.",
  "error.backend.dashboardPageGone": "Сторінка не існує або вже видалена.",
  "error.backend.dashboardPagePublishUnavailable": "Увійди в OpenBot, щоб опублікувати сторінку.",
  "error.backend.dashboardPageContent":
    "Заголовок або текст сторінки порожній чи задовгий, або її джерела чи автозадача некоректні.",
  "error.backend.dashboardPageMasked":
    "OpenBot приховує секрети під час показу сторінки. Частина тексту поля {field} у рядку {line} на позиції {column} стане прихованою. Там слово чи код кольору може містити збережений пароль, PIN-код або ключ. Можливо, поле має назву для секретних даних, наприклад key. Зміни цей фрагмент і запиши сторінку знову.",
  "error.backend.workflowFolderLimit": "Сервер може мати щонайбільше {limit} папок процесів.",
  "error.backend.workflowFolderPlacementLimit": "Забагато процесів у папках.",
  "error.backend.sectionNameDuplicate": "Назви розділів мають бути унікальними.",
  "error.backend.directMessageRequired": "Спочатку напиши повідомлення.",
  "error.backend.directMessageTooLong": "Особисте повідомлення може містити щонайбільше {limit} символів.",
  "error.backend.directMessageSelf": "Ти не можеш надіслати особисте повідомлення собі.",
  "error.backend.readBoundaryUnavailable": "Межа читання більше недоступна.",
  "error.backend.sharedFileOutside": "Спільний файл має бути всередині спільного каталогу.",
  "error.backend.sharedPathIsFolder": "Спільний шлях веде до папки, а не до файлу.",
  "error.backend.pathIsFolder":
    "Це посилання вказує на папку, а не на файл. Попроси агента надати посилання на файл у папці.",
  "error.backend.spreadsheetTooLarge": "Ця книга завелика для редагування тут. Відкрий її в іншій програмі.",
  "error.backend.spreadsheetSheetMissing": "Цього аркуша вже немає в книзі. Відкрий файл знову.",
  "error.backend.spreadsheetEditFailed": "OpenBot не зміг змінити цю книгу.",
  "error.backend.sharedPathNotFile": "Спільний шлях не є файлом.",
  "error.backend.workspaceFileOutside": "Файл робочого простору має бути всередині робочого простору агента.",
  "error.backend.workspacePathNotFile": "Шлях робочого простору не є файлом.",
  "error.backend.workspacePathNotDirectory": "Шлях робочого простору не є папкою.",
  "error.backend.workspacePathMissing": "За шляхом {path} у робочому просторі агента {root} нічого немає.",
  "error.backend.workspacePathMissingForMember": "За шляхом {path} у робочому просторі агента нічого немає.",
  "error.backend.useChannelTaskControls": "Використовуй елементи керування завданнями каналу для цього доручення.",
  "error.backend.editFinished": "Це редагування вже завершено.",
  "error.backend.editCancelled": "Це редагування скасовано, тому повідомлення зберігає початковий текст.",
  "error.backend.editSaved": "Це редагування вже збережено.",
  "error.backend.editSavedDifferent": "Це редагування вже збережено з іншим вмістом. Твої зміни не збережено.",
  "error.backend.useChannelTaskControlsWork": "Використовуй елементи керування завданнями каналу для роботи в каналі.",
  "error.backend.steerTurnChanged": "Активний крок змінився до того, як це повідомлення вдалося скерувати.",
  "error.backend.steerUnsupported":
    "Цей провайдер не може скерувати активний крок. Твоє повідомлення залишається в черзі.",
  "error.backend.steerRoutineRun":
    "Зараз виконується автозадача. Твоє повідомлення залишається в черзі й запуститься після автозадачі.",
  "error.backend.steerQueuedOnly": "Скерувати можна лише повідомлення в черзі.",
  "error.backend.promptInactive": "Цей запит більше не активний.",
  "error.backend.promptAnswerMismatch": "Відповідь на запит не відповідає жодному активному питанню.",
  "error.backend.uiBlockAnswerInvalid": "Ця відповідь не підходить до блоку агента.",
  "error.backend.uiBlockActionNotAllowed": "Лише власник або адміністратор сервера може обрати цю дію.",
  "error.backend.approvalInactive": "Це схвалення більше не активне.",
  "error.backend.approvalOwnerOnly": "Лише власник сервера може схвалити цю дію.",
  "error.backend.feedbackNeedsPhone":
    "Лише мобільна програма OpenBot може надіслати цей звіт, оскільки вона додає версію програми та журнал підтримки. Відкрий цей чат на телефоні. Якщо бачиш це повідомлення там — онови мобільну програму.",
  "error.backend.takeoverInactive": "Це перехоплення керування браузером більше не активне.",
  "error.backend.authSubmitting": "Надсилання даних автентифікації вже триває.",
  "error.backend.apiKeyListFailed": "OpenBot не зміг прочитати збережені API-ключі.",
  "error.backend.apiKeySaveFailed": "OpenBot не зміг зберегти API-ключ. Спробуй ще раз.",
  "error.backend.apiKeySaving": "API-ключ уже зберігається.",
  "error.backend.apiKeyAnswerUnreadable":
    "OpenBot не зміг прочитати API-ключ. Введи ключ завдовжки до 8 000 символів і вибери, хто може його використовувати.",
  "error.backend.vaultItemSaving": "Елемент Сейфа уже зберігається.",
  "error.backend.authRequestInactive": "Цей запит захищеної автентифікації більше не активний.",
  "error.backend.secureAuthUnavailable": "Захищена автентифікація недоступна.",
  "error.backend.browserUrlRequired": "Потрібен URL браузера.",
  "error.backend.browserUrlTooLong": "URL браузера задовгий.",
  "error.backend.browserTabLimit": "Браузер може мати щонайбільше {limit} відкритих вкладок.",
  "error.backend.browserProfileMissing":
    "Профіль браузера цього агента більше не існує. Обери інший профіль у налаштуваннях агента.",
  "error.backend.browserProfileNotFound": "Цього профілю браузера більше не існує.",
  "error.backend.browserProfileNameTaken": "Профіль браузера з такою назвою вже існує.",
  "error.backend.browserSessionInUse": "Вкладка досі використовує цю сесію браузера. Спробуй ще раз.",
  "error.backend.browserProfileLimit": "Можна мати щонайбільше {limit} профілів браузера.",
  "error.backend.browserProxyNotFound": "Цього проксі більше не існує.",
  "error.backend.browserProxyAddressInvalid":
    "Введи адресу проксі, наприклад socks5://host:1080 або http://user:password@host:3128.",
  "error.backend.browserProxyLimit": "Можна мати щонайбільше {limit} проксі.",
  "error.backend.browserProxyTaken": "Проксі з такою адресою вже існує.",
  "error.backend.browserProxyChanged": "Цей проксі змінився після відкриття. Переглянь його ще раз і повтори спробу.",
  "error.backend.browserProxyUnreachable": "Проксі {name} не відповідає, тому сторінка не відкрилася.",
  "error.backend.browserProxySignInRefused": "Проксі {name} відхилив вхід, тому сторінка не відкрилася.",
  "error.backend.browserSystemProxyFailed":
    "Проксі в налаштуваннях комп’ютера, де працює OpenBot, не відповідає або відхилив з’єднання, тому сторінка не відкрилася. Перевір налаштування проксі цього комп’ютера.",
  "error.backend.browserSystemProxyOrSiteClosed":
    "Сайт або проксі в налаштуваннях комп’ютера, де працює OpenBot, закрив з’єднання без відповіді, тому сторінка не відкрилася. Якщо не відкривається жоден сайт, перевір налаштування проксі цього комп’ютера.",
  "error.backend.browserProfileProxyOrSiteClosed":
    "Сайт або проксі цього профілю браузера закрив з’єднання без відповіді, тому сторінка не відкрилася. Якщо не відкривається жоден сайт, перевір проксі профілю.",
  "error.backend.browserProxyComputerUnreachable":
    "Комп’ютер, який використовує цей профіль, не відповідає, тому сторінка не відкрилася.",
  "error.backend.browserProxyMemberComputerOffline":
    "Комп’ютер {name} офлайн, тому сторінка не відкрилася. Відкрий OpenBot на тому комп’ютері. Власник або адміністратор також може змінити проксі цього профілю браузера на «Автоматично».",
  "error.backend.browserProxyComputerOffline":
    "Комп’ютер, який використовує цей профіль, офлайн, тому сторінка не відкрилася. Відкрий OpenBot на тому комп’ютері. Власник або адміністратор також може змінити проксі цього профілю браузера на «Автоматично».",
  "error.backend.browserProxyComputerSiteNotFound":
    "Комп’ютер, який використовує цей профіль, не може знайти цей сайт, тому сторінка не відкрилася. Перевір адресу. Якщо не відкривається жоден сайт, перевір інтернет-з’єднання того комп’ютера.",
  "error.backend.browserProxyComputerSiteNoAnswer":
    "Цей сайт не відповідає комп’ютеру, який використовує цей профіль, тому сторінка не відкрилася. Спробуй пізніше. Якщо не відкривається жоден сайт, перевір інтернет-з’єднання того комп’ютера.",
  "error.backend.browserProxyComputerLocalAddress":
    "Комп’ютер, який використовує цей профіль, відкриває лише публічні сайти. Він не відкриває адреси в локальній мережі, тому сторінка не відкрилася.",
  "error.backend.browserCertificateUntrusted":
    "Сертифікат безпеки цього сайту не є довіреним, тому сторінка не відкрилася.",
  "error.backend.browserLowMemory":
    "На цьому сервері бракує пам’яті, тому браузер не може відкрити ще одну вкладку. Закрий вкладку або зачекай завершення роботи інших агентів.",
  "error.backend.browserNoMemory":
    "На цьому сервері майже закінчилася пам’ять, тому браузер зараз не може відкрити вкладку. Зачекай завершення роботи інших агентів і спробуй ще раз.",
  "error.backend.browserOpenFailed": "Не вдалося відкрити {url}: {reason}",
  "error.backend.popupSecureInput":
    "Спливні вікна заблоковано під час захищеного введення. Заверш або скасуй захищене введення та повтори зі сторінки.",
  "error.backend.popupUnsupportedType":
    "Цей тип спливного вікна не підтримується. Використай звичайне посилання або кнопку входу на сторінці.",
  "error.backend.popupUnsupportedAddress":
    "Це спливне вікно використовує непідтримувану адресу. Використай вхід через HTTP або HTTPS на сторінці.",
  "error.backend.popupTabLimit": "Досягнуто ліміту вкладок браузера. Закрий вкладку та повтори зі сторінки.",
  "error.backend.popupLoadFailed": "Спливне вікно не завантажилося. Повтори вхід із початкової сторінки.",
  "error.backend.browserTabNotFound": "Вкладку браузера не знайдено.",
  "error.backend.authActive": "Автентифікація вже триває.",
  "error.backend.authWebPageRequired": "Захищена автентифікація потребує HTTP або HTTPS.",
  "error.backend.authDigitsRange": "Коди автентифікації містять від 4 до 12 цифр.",
  "error.backend.authExpired": "Строк дії запиту автентифікації минув.",
  "error.backend.authDigitsRequired": "Введи потрібну кількість цифр.",
  "error.backend.browserViewProtected": "Подання браузера захищено під час автентифікації.",
  "error.backend.browserPreviewPageChanged":
    "Сторінка браузера змінилася під час попереднього перегляду. Спробуй ще раз.",
  "error.backend.browserInputProtected": "Введення у браузері захищено під час автентифікації.",
  "error.backend.browserClickMoved":
    "Нічого не натиснуто. Сторінка змістила цільовий елемент при наведенні вказівника, і натискання припало на {element}. Зроби новий знімок.",
  "error.backend.browserTypingFocusMoved":
    "Сторінка перемістила фокус із цільового поля перед введенням. Нічого не введено. Зроби новий знімок.",
  "error.backend.browserTypingFocusMovedWhileTyping":
    "Сторінка перемістила фокус до завершення введення тексту. У полі лише перша частина тексту. Зроби новий знімок і перевір поле, перш ніж вводити знову.",
  "error.backend.browserTypingSubmitSkipped":
    "Текст у полі, але сторінка перемістила фокус, тому Enter не надіслано. Не вводь текст повторно. Зроби новий знімок.",
  "error.backend.mcpServerHttpCredentials": "Сервер відповів {status}. Перевір API-ключ або інші облікові дані.",
  "error.backend.mcpServerHttpUrl":
    "Сервер відповів {status}. Перевір URL. Посилання може бути неправильним, простроченим або видаленим.",
  "error.backend.mcpServerTemporaryFailure": "У {host} зараз виникла проблема. Спробуй за кілька хвилин.",
  "error.backend.mcpServerBlocksNetwork":
    "{host} блокує підключення з мережі комп’ютера, де працює OpenBot. Повторний вхід не допоможе. Спробуй пізніше або використай іншу мережу.",
  "error.backend.mcpServerBearerKey":
    "Цей сервер приймає API-ключ, а не вхід. У розділі «Заголовки» вкажи ключ Authorization і значення Bearer, пробіл та свій API-ключ.",
  "error.backend.mcpSignInAppUrl": "Програма для входу потребує коректного URL сервера.",
  "error.backend.mcpSignInAppClientId": "Введи client ID програми для входу.",
  "error.backend.mcpSignInAppIssuerChanged":
    "Сервер входу цього сервера MCP змінився, тому OpenBot не надіслав йому програму для входу. Якщо зміна правильна, видали програму для входу та додай її знову.",
  "error.backend.mcpSignInAppNoServer": "Збережи цей сервер MCP як URL-сервер перед додаванням програми для входу.",
  "error.backend.mcpSignInAppUnavailable": "Цей комп’ютер не може зберігати програму для входу.",
  "error.backend.taskMoveRefused":
    "Лише повідомлення, надіслане тобою одному цьому агенту, може запускатися як завдання.",
  "error.backend.taskNotFound": "Це завдання недоступне.",
  "error.backend.taskClosed": "Це завдання закрите. Відкрий його знову, щоб надіслати повідомлення.",
  "error.backend.taskStillRunning": "Це завдання досі виконується. Зачекай його зупинки, а потім закрий.",
  "error.backend.threadNotFound": "Ця гілка недоступна.",
  "error.backend.threadStillRunning": "Ця гілка досі виконується. Зупини її та спробуй ще раз.",
  "error.backend.threadArchived": "Цю гілку архівовано. Віднови її, щоб надіслати повідомлення.",
  "error.backend.threadTitleRequired": "Дай гілці коротку назву.",
  "error.backend.threadOpenLimitReached":
    "Цей агент має {count} відкритих гілок. Архівація однієї з них дозволить відкрити або відновити іншу.",
  "error.backend.threadRemoteUnsupported": "Гілки доступні лише для агентів на цьому комп’ютері.",
  "error.backend.branchSourceBusy": "Зупини поточний крок, перш ніж відгалузити цей чат.",
  "error.backend.branchMessageNotFound": "Відгалузити можна лише від завершеної відповіді агента.",
  "error.backend.branchRemoteUnsupported": "Відгалуження доступні лише для агентів на цьому комп’ютері.",
  "error.backend.feedbackWithdrawRemoteUnsupported": "Щоб видалити цей звіт, попроси агента видалити його.",
  "error.backend.threadMoveRefused":
    "Лише повідомлення, надіслане тобою одному цьому агенту, може запускатися в новій гілці.",
  "error.backend.taskTitleRequired": "Дай завданню коротку назву.",
  "error.backend.taskToolInvalid": "Дай завданню назву до 120 символів і короткий опис того, що потрібно зробити.",
  "error.backend.taskControlInvalid":
    "Передай taskId запущеного тобою завдання. Для повідомлення також потрібен текст.",
  "error.backend.taskOwnChatOnly":
    "Запускай завдання лише зі свого власного чату. Канал, діалог месенджера або інше завдання не можуть запустити його.",
  "error.backend.taskUnfinishedLimit":
    "Цей агент уже має {count} незавершених завдань. Запусти інше завдання після завершення одного з них.",
  "error.backend.taskOpenLimitReached":
    "Цей агент має {count} відкритих завдань. Закрий одне завдання, щоб запустити або відкрити інше.",
  "error.backend.taskRemoteUnsupported": "Завдання доступні лише для агентів на цьому комп’ютері.",
  "error.backend.taskMessageFailed": "OpenBot не зміг надіслати повідомлення до завдання. Спробуй пізніше.",
  "error.backend.taskStartFailed": "OpenBot не зміг запустити завдання. Натомість виконай роботу в цьому кроці.",
  "error.backend.uiBlockActionRunning": "OpenBot усе ще виконує цю дію. Зачекай завершення.",
  "error.backend.gmailDraftChanged":
    "Чернетка змінилася після того, як OpenBot її показав, тому її не надіслано. Попроси агента показати її знову.",
  "error.backend.gmailSendFailed": "Gmail не надіслав чернетку: {reason}",
  "error.backend.outlookSendFailed": "Outlook не надіслав чернетку. Причина — {reason}",
  "error.backend.memorySourceSignedOut":
    "{name} не авторизовано для цього агента. Попроси користувача знову ввійти у твоїх налаштуваннях.",
  "error.backend.memorySourceUnavailable":
    "У цього агента немає доступу до {name}. Попроси користувача відновити підключення у твоїх налаштуваннях.",
  "error.backend.webhookDomainInvalid": "Введи доменне ім’я, наприклад hooks.example.com.",
  "error.backend.webhookDomainUnreachable":
    "OpenBot не зміг зв’язатися з https://{domain}. Перевір DNS-запис і TLS-сертифікат та спробуй ще раз.",
  "error.backend.webhookDomainNotForwarded":
    "{domain} не пересилає запити вебхуків без змін на hooks.openbot.run. Перевір проксі та спробуй ще раз.",
  "error.backend.dashboardPageChanged": "Сторінка панелі керування змінилася. Переглянь її та спробуй ще раз.",
} as const satisfies PartialTranslation<typeof source>;
