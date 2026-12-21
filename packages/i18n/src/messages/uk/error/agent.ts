import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/agent";

export const messages = {
  "error.agent.followUpsChange": "Не вдалося змінити Проактивність. Перевір доступ і спробуй ще раз.",
  "error.agent.followUpsStale": "Проактивність змінилася на іншому пристрої. Завантаж її знову.",
  "error.agent.followUpsRead": "Не вдалося завантажити Проактивність.",
  "error.agent.historyUnavailable":
    "Історія недоступна для цього запиту. Прочитай нещодавню історію знову або використай channel_history для роботи з каналом.",
  "error.agent.historyArgumentsInvalid":
    "Некоректні аргументи історії: {detail} Виправ аргументи та спробуй ще раз. Схему надає openbot.tool_describe.",
  "error.agent.toolRequestInvalid":
    "Некоректні аргументи пошуку інструментів. Використовуй оголошену схему та оригінальну кваліфіковану назву інструмента.",
  "error.agent.toolCallArgumentsNotObject":
    "Інструмент не запустився. У tool_call параметр arguments має бути JSON-об’єктом, а не текстом. Надішли виклик знову, передавши arguments як об’єкт.",
  "error.agent.toolCallDiscoveryTool":
    "Інструмент не запустився. tool_call не може запускати openbot.tool_search або openbot.tool_describe. Викликай їх напряму з тими самими аргументами.",
  "error.agent.toolCallEnvelopeKeys":
    "Інструмент не запустився. tool_call приймає лише поля name та arguments. Передай аргументи інструмента в arguments як об’єкт і надішли виклик знову.",
  "error.agent.toolCallMissingName":
    "Інструмент не запустився. У tool_call відсутнє поле name. Укажи в name кваліфіковану назву з tool_search, наприклад openbot.history_read, і надішли виклик знову.",
  "error.agent.toolCallUnknownTool":
    "Інструмент не запустився. tool_call не знайшов інструмента з такою назвою. Використовуй точну кваліфіковану назву з tool_search, наприклад openbot_browser.snapshot.",
  "error.agent.toolCallUnknownToolSuggest":
    "Інструмент не запустився. tool_call не знайшов інструмента з такою назвою. Можливо, потрібна кваліфікована назва {name}. Якщо так, надішли виклик знову із цією назвою.",
  "error.agent.toolCallNullValue":
    "Інструмент не запустився. {name} очікує об’єкт або список у {paths}, але кожен із цих елементів списку надійшов як null. Надішли виклик знову й передай кожен елемент як рядок із його JSON.",
  "error.agent.toolDescribeUnknownNames":
    "tool_describe не знайшов інструмента OpenBot із назвою {names}. Він описує лише інструменти OpenBot і браузера зі списку openbot.tool_search, але не інструменти MCP.",
  "error.agent.toolDescribeDiscoveryNames": "Викликай {names} напряму. tool_describe не описує інструменти пошуку.",
  "error.agent.routineScheduleArgumentsInvalid":
    "Розклад автозадачі некоректний: {detail} Виправ розклад і спробуй ще раз. Схему надає openbot.tool_describe.",
  "error.agent.approvalWhileDeleting": "Не можна надати схвалення, доки агент видаляється.",
  "error.agent.accessLocalOnly": "Доступ агента можна змінити лише на комп’ютері, де працює агент.",
  "error.agent.duplicateCleanupFailed": "Дублювання агента не вдалося, і неповну копію не вдалося видалити.",
  "error.agent.commitEffectsFailed": "Транзакцію зафіксовано, але її збережені побічні дії не виконалися.",
  "error.agent.settingsLocalOnly": "Налаштування агента можна змінити лише на комп’ютері, де працює агент.",
  "error.agent.skillsLocalOnly": "Навички можна змінити лише на комп’ютері, де працює агент.",
  "error.agent.addLocalOnly": "Агентів можна додавати лише на комп’ютері, де вони працюють.",
  "error.agent.joinedServerUpdate": "Агента на підключеному сервері не можна оновити звідси.",
  "error.agent.searchQueryRequired": "Потрібен пошуковий запит.",
  "error.agent.searchTimedOut": "Пошук тривав занадто довго. Уточни слова запиту та спробуй ще раз.",
  "error.agent.searchBusy": "Зараз виконується забагато пошуків. Спробуй за мить.",
  "error.agent.messageTooLong": "Повідомлення задовге.",
  "error.agent.messageOrAttachmentRequired": "Потрібне повідомлення або вкладення.",
  "error.agent.promptAnswersTooLong": "Відповіді на запит задовгі.",
  "error.agent.gone": "Цього агента більше немає.",
  "error.agent.instructionsTooLarge":
    "Файл інструкцій завеликий для відкриття тут. Скороти його в текстовому редакторі.",
  "error.agent.instructionsOutside":
    "Файл інструкцій посилається на розташування за межами робочого простору агента, тому OpenBot не відкриває його.",
  "error.agent.instructionsReadFailed": "Не вдалося прочитати файл інструкцій.",
  "error.agent.instructionsSaveFailed": "Не вдалося зберегти файл інструкцій.",
  "error.agent.profileGenerationBusy": "Генерація профілю зараз зайнята. Спробуй за мить.",
  "error.agent.instructionsHiddenSecrets":
    "Інструкції містять секрети, невидимі для скриптів. Зміни їх у налаштуваннях агента в OpenBot.",
  "error.agent.instructionsChanged": "Агент змінив файл інструкцій. Твою останню зміну не збережено. Внеси її ще раз.",
  "error.agent.initialMessageRequired": "Потрібне початкове повідомлення.",
  "error.agent.initialMessageTooLong": "Початкове повідомлення задовге.",
  "error.agent.setupCleanupFailed": "Налаштування агента не вдалося, і неповного агента не вдалося видалити.",
  "error.agent.modelUnavailable": "Обрана модель агента недоступна.",
  "error.agent.modelProviderNotConnected":
    "Обрана модель агента «{model}» недоступна: провайдер {provider} не підключений.",
  "error.agent.modelProviderFailed": "Обрана модель агента «{model}» недоступна. Помилка {provider}: {detail}",
  "error.agent.modelProviderFailedCheck":
    "Обрана модель агента «{model}» недоступна. Перевір {provider} у Налаштуваннях сервера > Провайдери та спробуй ще раз. Остання помилка: {detail}",
  "error.agent.modelProviderSignInRequired":
    "Обрана модель агента «{model}» недоступна: потрібен вхід у {provider}. Увійди в {provider} і спробуй ще раз.",
  "error.agent.modelProviderNotInstalled": "Обрана модель агента «{model}» недоступна: {provider} не встановлено.",
  "error.agent.modelProviderOutdated": "Обрана модель агента «{model}» недоступна: {provider} потребує оновлення.",
  "error.agent.modelListEmpty":
    "Обрана модель агента «{model}» недоступна: {provider} повернув порожній список моделей. Остання помилка: {detail}",
  "error.agent.modelListEmptyNoError":
    "Обрана модель агента «{model}» недоступна: {provider} повернув порожній список моделей.",
  "error.agent.modelNotInProviderList": "Обрана модель агента «{model}» недоступна: її немає у списку {provider}.",
  "error.agent.modelVariantNotListed":
    "Обрана модель агента «{model}» недоступна: її немає у списку {provider}. Використай одне зі значень, які {provider} надає для цієї моделі: {models}.",
  "error.agent.modelProviderMismatch": "Обрана модель не належить цьому провайдеру.",
  "error.agent.modelNotListed": "Модель «{model}» недоступна. Доступні моделі: {models}.",
  "error.agent.providerNotListed":
    "Зараз немає доступної моделі {provider}. Виклич list_models, щоб побачити доступні моделі.",
  "error.agent.providerNotReady": "{provider} зараз не може працювати: {reason} Користувач виправляє це в {settings}.",
  "error.agent.providerOff": "{provider} вимкнено. Користувач вмикає його в {settings}.",
  "error.agent.creatorModelNotListed":
    "Твоєї моделі «{model}» зараз немає у списку моделей, тому новий агент не може запуститися на ній. Спробуй ще раз за кілька секунд або вкажи провайдера й модель зі списку list_models.",
  "error.agent.reasoningEffortUnsupported":
    "Модель «{model}» не підтримує рівень міркування «{effort}». Підтримувані рівні: {efforts}.",
  "error.agent.reasoningEffortNotConfigurable":
    "Модель «{model}» не має параметра рівня міркування, тому його не можна змінити.",
  "error.agent.noStartingModelInSettings":
    "У {provider} немає доступної моделі, і жоден інший підключений провайдер її не має. Увійди в провайдера або зміни типового провайдера в Налаштуваннях сервера → Провайдери.",
  "error.agent.noStartingModel":
    "У {provider} немає доступної моделі, і жоден інший підключений провайдер її не має. Увійди в провайдера або зміни типового провайдера в розділі «Провайдери та дозволи».",
  "error.agent.waitBeforeProviderChange": "Зачекай завершення активного кроку й черги перед зміною провайдера.",
  "error.agent.waitForTasksBeforeProviderChange":
    "Завдання цього агента ще виконуються. Зачекай їх завершення або зупини їх перед зміною провайдера.",
  "error.agent.waitBeforeClearContext": "Зачекай завершення активного кроку й черги перед початком нового чату.",
  "error.agent.waitBeforeCompactContext": "Зачекай завершення активного кроку й черги перед стисненням контексту.",
  "error.agent.waitBeforeDeleteHistory": "Зачекай завершення активного кроку й черги перед видаленням історії.",
  "error.agent.compactContextUnavailable": "Цей агент зараз не може стиснути свій контекст.",
  "error.agent.unknown": "Невідомий агент: {id}",
  "error.agent.onlyUserWidensSettings":
    "Лише користувач може надати агенту Повний доступ або ввімкнути Керування комп’ютером. Попроси користувача змінити це в налаштуваннях агента.",
  "error.agent.queuedMessageCreateFailed": "Не вдалося створити повідомлення в черзі.",
  "error.agent.messageUnavailable": "Повідомлення більше недоступне.",
  "error.agent.hostLimit": "На хості може бути щонайбільше {limit} агентів.",
  "error.agent.changedWhileDuplicating": "Агент змінився під час дублювання. Спробуй ще раз.",
  "error.agent.duplicatedAgentGone": "Продубльованого агента більше немає.",
  "error.agent.stateCorrupt": "Стан агента пошкоджено або створено новішою версією OpenBot; перезапис відхилено.",
  "error.agent.oldRoleField":
    "Збережені профілі агентів використовують старе поле ролі; онови дані перед запуском OpenBot.",
  "error.agent.duplicateIds": "Стан агента містить дублікати ідентифікаторів; перезапис відхилено.",
  "error.agent.copyNameFailed": "OpenBot не зміг створити унікальну назву копії агента.",
  "error.agent.endpointRemoved": "Кінцеву точку, яку використовував цей агент, видалено. Обери для нього іншу модель.",
  "error.agent.turnStalled":
    "{provider} перестав відповідати, тому OpenBot завершив цей крок. Надішли повідомлення знову або обери іншу модель.",
  "error.agent.stepStalled":
    "Крок «{detail}» тривалий час не показував прогресу, тому OpenBot завершив цей хід. Надішли повідомлення знову.",
  "error.agent.promptCancelled": "{provider} скасував це повідомлення до початку виконання. Надішли його знову.",
  "error.agent.toolLoopStopped":
    "{provider} багато разів повторив невдалий крок, тому OpenBot зупинив цей хід. Надішли повідомлення знову або обери іншу модель.",
  "error.agent.repeatedStepStopped":
    "{provider} багато разів повторив той самий крок, тому OpenBot зупинив цей хід. Надішли повідомлення знову або обери іншу модель.",
  "error.agent.answerCutOff":
    "Агент зупинився до завершення відповіді, тому відповідь неповна. Надішли повідомлення знову.",
  "error.agent.compactionConnectionLost":
    "З’єднання перервалося, поки агент стискав контекст, тому завдання зупинилося. Перевір інтернет-з’єднання та надішли повідомлення, щоб продовжити.",
  "error.agent.compactionConnectionLostAddress":
    "З’єднання перервалося, поки агент стискав контекст, тому завдання зупинилося. Перевір інтернет-з’єднання. Також переконайся, що {variable} у розділі «Змінні» налаштувань {provider} є API-адресою твого сервісу моделей (часто закінчується на /v1). Потім надішли повідомлення.",
  "error.agent.compactionLoopStopped":
    "{provider} знову й знову стискав контекст, але він щоразу залишався заповненим для продовження, тому OpenBot зупинив цей крок. Обери модель із більшим контекстним вікном. Якщо ти або агент змінювали поріг стиснення {provider}, скасуй цю зміну.",
  "error.agent.compactionLoopFreshSession":
    "{provider} знову й знову стискав контекст, але він щоразу залишався заповненим для продовження, тому OpenBot зупинив цей крок. Наступне повідомлення почне нову сесію {provider} у цьому чаті. Агент може забути частину деталей попередньої роботи, тому повтори важливе.",
  "error.agent.compactionRepeatStopped":
    "{provider} був змушений багаторазово скорочувати цей чат за один крок, оскільки файл або результат інструмента не вміщується в контекстне вікно моделі. OpenBot зупинив цей крок. Попроси агента прочитати меншу частину файлу або обери модель із більшим контекстним вікном.",
  "error.agent.selectedGone": "Обраного агента більше немає.",
  "error.agent.profileEndpointsChanged": "Власні кінцеві точки змінилися під час генерації. Спробуй ще раз.",
  "error.agent.profileInvalid": "Провайдер повернув некоректний профіль. Спробуй уточнити запит.",
  "error.agent.profileSectionUnavailable": "Згенерований розділ недоступний. Спробуй ще раз або обери розділ вручну.",
  "error.agent.profileTimedOut": "Час генерації профілю вичерпано. Спробуй ще раз.",
  "error.agent.profileDisconnected": "Провайдер відключився під час генерації профілю.",
  "error.agent.profileToolUse": "Провайдер спробував викликати інструмент. Спробуй уточнити запит.",
  "error.agent.profileFailed": "Провайдер не зміг згенерувати профіль. Спробуй ще раз.",
  "error.agent.profileTooLarge": "Згенерований профіль завеликий. Спробуй коротший запит.",
  "error.agent.profileNotStarted": "Провайдер не зміг запустити генерацію профілю.",
  "error.agent.deletionBusy": "Видалення агента вже триває.",
  "error.agent.stopBeforeDelete": "Зупини агента та скасуй повідомлення в черзі перед видаленням.",
  "error.agent.deleteIncomplete": "Дані агента не вдалося видалити повністю. Повтори видалення агента.",
  "error.agent.deleteFolderInUse":
    "Робота іншого агента досі використовує папку цього агента. Видали цього агента знову після завершення тієї роботи або після перезапуску OpenBot.",
  "error.agent.deleteFolderLocked":
    "Інша програма досі використовує папку цього агента, наприклад програма, яку запустив агент. Закрий ту програму або перезапусти комп’ютер, на якому працює агент, і видали агента знову.",
  "error.agent.deleteFolderNoPermission":
    "OpenBot не має дозволу на видалення деяких файлів у папці цього агента. Попроси адміністратора комп’ютера, де працює агент, видалити їх, а потім повтори видалення агента.",
  "error.agent.deleteWhenFolderFree":
    "Робота іншого агента досі використовує папку цього агента. OpenBot видалить цього агента, щойно та робота завершиться.",
  "error.agent.duplicationBusy": "Цей агент уже дублюється.",
  "error.agent.waitBeforeDuplicate": "Зачекай, доки агент завершить роботу та очистить чергу, перед дублюванням.",
  "error.agent.saveOtherAgent": "Це збереження належить іншому агенту.",
  "error.agent.savedGone": "Збереженого агента більше немає.",
  "error.agent.storedProfileUnreadable":
    "Збережений профіль агента має нечитабельне значення поля «{field}»; онови дані перед запуском OpenBot.",
  "error.agent.storedProfileUnreadableId":
    "Збережений профіль агента {id} має нечитабельне значення поля «{field}»; онови дані перед запуском OpenBot.",
  "error.agent.queueEditRejected": "Редагування черги відхилено: {reason}",
  "error.agent.computerUseLocalOnly": "Керування комп’ютером можна змінити лише на комп’ютері, де працює агент.",
  "error.agent.automationLocalOnly": "Локальні скрипти можна дозволити лише на комп’ютері, де працює агент.",
  "error.agent.newChatLocalOnly": "Лише комп’ютер, де працює агент, може дозволяти йому починати нові чати.",
  "error.agent.quickAcknowledgementLocalOnly": "Лише комп’ютер, де працює агент, може змінити цей параметр.",
  "error.agent.sideQuestionBusy": "Зараз виконується забагато побічних запитань. Спробуй за мить.",
  "error.agent.sideQuestionFailed": "Агент не зміг відповісти на побічне запитання. Спробуй ще раз.",
  "error.agent.webSearchSignIn": "Вебпошук потребує входу в Codex через обліковий запис ChatGPT.",
  "error.agent.webSearchBusy": "Зараз виконується забагато пошуків і побічних запитань. Спробуй за мить.",
  "error.agent.webSearchFailed": "Вебпошук не завершився. Спробуй ще раз.",
  "error.agent.busyMessageModeLocalOnly":
    "Поведінку повідомлень під час роботи агента можна налаштувати лише на комп’ютері, де працює агент.",
  "error.agent.backupModelsLocalOnly": "Резервні моделі можна налаштувати лише на комп’ютері, де працює агент.",
  "error.agent.backupModelsAtLimit":
    "Жодна резервна модель зараз не може підхопити роботу: кожна досягла ліміту використання або нещодавно дала збій. Моделі одного облікового запису можуть мати спільний ліміт. Щоб продовжити зараз, додай резервну модель від іншого провайдера чи іншого облікового запису або зачекай скидання ліміту.",
  "error.agent.backupModelsWorkspaceOnly":
    "Жодна резервна модель зараз не може підхопити роботу: у Windows і Linux резервні моделі цього агента не працюють у режимі «Лише робочий простір». Щоб продовжити зараз, зміни Дозволи на «Повний доступ» у налаштуваннях агента, додай резервну модель Claude чи ChatGPT або зачекай скидання ліміту.",
  "error.agent.taskLimitLocalOnly": "Ліміт завдань можна налаштувати лише на комп’ютері, де працює агент.",
  "error.agent.localScriptsOff": "Цей агент не дозволяє локальні скрипти.",
  "error.agent.localScriptsRateLimited":
    "Локальні скрипти надіслали цьому агенту {limit} запитів на повідомлення чи автозадачі за останню годину. Спробуй пізніше.",
  "error.agent.automationOff": "Цей агент не дозволяє локальним скриптам запускати його автозадачі.",
  "error.agent.automationPayloadTooLong": "Корисне навантаження перевищує {limit} символів.",
  "error.agent.automationRateLimited":
    "Локальні скрипти запускали автозадачі цього агента {limit} разів за останню годину. Спробуй пізніше.",
  "error.agent.workspaceOnlyMacOnly":
    "Режим «Лише робочий простір» для цього провайдера доступний лише на macOS. Обери «Повний доступ» у налаштуваннях агента.",
  "error.agent.lowMemory":
    "На цьому сервері бракує пам’яті. Твоє повідомлення чекає в черзі й запуститься, щойно звільниться пам’ять. Більший тариф дає серверу більше пам’яті.",
  "error.agent.lowMemoryServer":
    "На цьому сервері бракує пам’яті. Твоє повідомлення чекає в черзі й запуститься, щойно звільниться пам’ять.",
  "error.agent.workspaceOnlyToolMissing":
    "Режим «Лише робочий простір» потребує {tool}, якого OpenBot не знайшов. Встанови його або обери «Повний доступ» у налаштуваннях агента.",
  "error.agent.codexSandboxUnavailable":
    "Режим «Лише робочий простір» потребує пісочниці Codex, яку Codex не може запустити на цьому комп’ютері, тому команди агента не виконуються. Обери «Спочатку запитувати» або «Повний доступ» у налаштуваннях агента.",
  "error.agent.codexSandboxLinkRefused":
    "Режим «Лише робочий простір» не може використовувати одну з папок цього агента, бо шлях до неї проходить через посилання, яке агент у цьому режимі може змінити. Видали це посилання або обери «Спочатку запитувати» чи «Повний доступ» у налаштуваннях агента.",
  "error.agent.claudeSandboxUnavailable":
    "Режим «Лише робочий простір» потребує пісочниці Claude, яку Claude не може запустити на цьому комп’ютері: {reason}. Обери «Повний доступ» або іншого провайдера в налаштуваннях агента.",
  "error.agent.claudeNoSandbox":
    "Claude не може використовувати пісочницю на цьому комп’ютері, тому режим «Лише робочий простір» для нього не працює. Обери «Повний доступ» або іншого провайдера в налаштуваннях агента.",
  "error.agent.claudeSandboxBlocked":
    "Режим «Лише робочий простір» потребує пісочниці Claude, яку Claude не може запустити на цьому комп’ютері, тому команди агента не виконуються. Обери «Повний доступ» або іншого провайдера в налаштуваннях агента.",
  "error.agent.screenCaptureOff":
    "Захоплення екрана вимкнено для цього агента. Користувач може ввімкнути Керування комп’ютером у налаштуваннях агента.",
  "error.agent.screenCaptureUnavailable": "Захоплення екрана недоступне на цьому комп’ютері.",
  "error.agent.screenCaptureShared":
    "Захоплення екрана не працює в діалогах Slack, Discord або Telegram, оскільки інші люди отримують його файли.",
  "error.agent.screenCaptureDeclined": "Користувач не дозволив це захоплення екрана. Нічого не знято.",
  "error.agent.creditMediaDeclined": "Користувач не дозволив цю генерацію. Кредити не списано.",
  "error.agent.creditMediaNotSaved": "Файл створено, але OpenBot не зміг зберегти його в чаті.",
  "error.agent.mcpServerDeclined": "Користувач не дозволив цю зміну сервера MCP. Нічого не змінено.",
  "error.agent.mcpToolDeclined": "Користувач не дозволив цей виклик інструмента MCP. Інструмент не запустився.",
  "error.agent.mcpServerNotSaved": "Сервер MCP не відповів, тому його не збережено. {error}",
  "error.agent.mcpServerKeysMove":
    "Сервер MCP {name} зберігає ключі для свого поточного сервера. Попроси користувача змінити його адресу, команду, аргументи або транспорт у розділі Маркетплейс, Програми, {name}.",
  "error.agent.mcpServerHeadersNeedHttp":
    "Сервер MCP {name} запускає локальну команду, тому не приймає заголовки. Попроси користувача ввести його ключі в розділі Маркетплейс, Програми, {name}.",
  "error.agent.mcpServerHeadersNeedPerson":
    "Лише користувач цього OpenBot у чаті з тобою може надати ключі сервера MCP {name}. Попроси користувача ввести їх у розділі Маркетплейс, Програми, {name}.",
  "error.agent.mcpServerBuiltIn":
    "{name} є частиною OpenBot, тому інструменти MCP не можуть перевіряти, вмикати, вимикати чи видаляти його. Ним керує користувач на комп’ютері, де працює OpenBot: підключенням GitHub — у розділі Маркетплейс, Програми, GitHub, а Керуванням комп’ютером — у Налаштуваннях, Керування комп’ютером.",
  "error.agent.mcpServerUnknown":
    "Немає сервера MCP із назвою {name}. Виклич list_mcp_servers, щоб отримати список назв.",
  "error.agent.screenCaptureWindowMissing":
    "Це вікно зараз не відкрите. Виклич list_capture_sources, щоб отримати актуальні ідентифікатори вікон.",
  "error.agent.screenCaptureDisplayMissing":
    "Цей дисплей зараз не підключений. Виклич list_capture_sources, щоб отримати актуальні ідентифікатори дисплеїв.",
  "error.agent.screenCaptureRegionOutside":
    "Область не міститься в межах одного дисплея. Використовуй координати робочого столу в межах одного дисплея з list_capture_sources.",
  "error.agent.screenCapturePermissionMissing":
    "OpenBot не має дозволу на запис екрана. Попроси користувача відкрити Системні параметри > Приватність і безпека > Запис екрана й системного аудіо, увімкнути OpenBot, а потім вийти з OpenBot і відкрити його знову.",
  "error.agent.screenCaptureListPermission":
    "OpenBot ще не має дозволу на запис екрана, тому не може отримати список вікон. Щоб захопити дисплей, виклич capture_screen із ціллю screen. Спочатку користувач схвалить захоплення, а потім macOS зможе запитати дозвіл.",
  "error.agent.screenCaptureEmptyWindows":
    "Windows повернула порожнє зображення. Попроси користувача розблокувати комп’ютер і закрити захищений контент. Політика організації також може блокувати захоплення екрана.",
  "error.agent.screenCaptureFailed": "Захоплення екрана не вдалося. Спробуй ще раз.",
  "error.agent.screenCaptureDenied":
    "Твій робочий стіл не дозволив OpenBot зробити знімок екрана. Дозволь знімки екрана для OpenBot у параметрах приватності робочого столу та спробуй ще раз.",
  "error.agent.terminalNoAgent": "Папки цього агента немає на цьому комп’ютері.",
  "error.agent.terminalFailed": "Не вдалося запустити термінал.",
  "error.agent.retryUnavailable": "Цей крок зараз не можна повторити.",
  "error.agent.retryModelUnavailable": "Ця модель зараз недоступна для цього агента.",
  "error.agent.memorySourceAccount": "Спочатку ввійди в програму пам’яті для цього агента.",
} as const satisfies PartialTranslation<typeof source>;
