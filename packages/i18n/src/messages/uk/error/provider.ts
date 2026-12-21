import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/provider";

export const messages = {
  "error.provider.mcpConfig":
    "OpenBot не зміг зареєструвати сервери MCP у конфігурації Codex. Перевір, чи твій файл конфігурації Codex config.toml дійсний і доступний для запису, а потім перезапусти OpenBot.",
  "error.provider.computerUseConfig":
    "OpenBot не зміг зареєструвати Керування комп’ютером у конфігурації Codex. Перевір, чи файл конфігурації Codex config.toml дійсний і доступний для запису, а потім перезапусти OpenBot. Можеш вимкнути Керування комп’ютером у налаштуваннях агента, щоб продовжити без нього.",
  "error.provider.codexUnresponsive": "Codex перестав відповідати, тому OpenBot завершив його процес.",
  "error.provider.acpUnresponsive": "{provider} не відповів вчасно, тому OpenBot завершив його процес.",
  "error.provider.acpSignInLost":
    "{provider} втратив сесію входу, тому OpenBot завершив його процес. Надішли повідомлення знову.",
  "error.provider.acpRefusedUntilRestart":
    "{provider} відхилив повідомлення, тому OpenBot завершив його процес. Надішли повідомлення знову.",
  "error.provider.acpServerLost": "{provider} втратив з’єднання. Надішли повідомлення знову.",
  "error.provider.acpServerLostEnded": "{provider} втратив з’єднання, тому OpenBot завершив його процес.",
  "error.provider.acpSettingsTimedOut": "{provider} не відповів вчасно. Спробуй за мить.",
  "error.provider.acpPlanUsedUp":
    "{provider} повідомляє, що ліміт твого тарифу вичерпано. Обери іншу модель або підвищ тариф {provider}.",
  "error.provider.acpMcpNotLoaded":
    "{provider} не завантажив інструменти OpenBot, тому цей агент не може користуватися ними або звертатися до колег. Локальні сервери MCP може блокувати політика команди {provider}. Попроси адміністратора команди дозволити їх і спробуй ще раз.",
  "error.provider.acpToolsNotLoaded":
    "{provider} виконав це повідомлення без інструментів OpenBot, тому агент не зміг звернутися до колег, використати браузер або прикріпити файли. Спробуй ще раз.",
  "error.provider.acpOwnMcpServerFailed":
    "{provider} не зміг запустити сервер MCP {name}, тому відповідь зупинилася. Цей сервер задано у твоїх власних налаштуваннях {provider}, а не в OpenBot. Видали або полагодь сервер там, а потім почни новий чат.",
  "error.provider.endpointsReadOnly":
    "Збережені кінцеві точки записані новішою версією OpenBot, або файл неможливо прочитати. Онови OpenBot, щоб змінити їх.",
  "error.provider.endpointNoSecureStorage":
    "На цьому комп’ютері немає захищеного сховища, тому API-ключ або заголовок не можна зберегти. Видали їх або використай кінцеву точку без облікових даних.",
  "error.provider.endpointDuplicate":
    "Кінцева точка з таким ідентифікатором провайдера вже збережена. Спочатку видали її або використай інший ідентифікатор.",
  "error.provider.endpointNotSaved": "Цю кінцеву точку не збережено. Онови список і спробуй ще раз.",
  "error.provider.endpointKeyForNewAddress":
    "Адреса має новий хост або порт. Введи API-ключ і заголовки знову, щоб збережені дані не передалися на нову адресу.",
  "error.provider.endpointSecretUnreadable":
    "Цей комп’ютер не може прочитати збережені API-ключ і заголовки. Введи їх знову, щоб жоден параметр не загубився.",
  "error.provider.discoveryTimeout": "{host} не відповів вчасно.",
  "error.provider.discoveryUnreachable": "OpenBot не зміг підключитися до {host}.",
  "error.provider.discoveryRedirect": "{host} повернув перенаправлення. Введи кінцеву адресу сервера.",
  "error.provider.discoveryRefused": "{host} відхилив запит. Перевір API-ключ і заголовки.",
  "error.provider.discoveryHttp": "{host} відповів HTTP {status}.",
  "error.provider.discoveryTooLarge": "Список моделей від {host} завеликий.",
  "error.provider.discoveryInvalid": "{host} не надіслав OpenAI-сумісний список моделей.",
  "error.provider.detectionSettingsReadOnly":
    "Налаштування виявлення записані новішою версією OpenBot, або файл неможливо прочитати. Онови OpenBot, щоб змінити їх.",
  "error.provider.detectionEntryInvalid":
    "Адреса має бути URL http:// або https:// без пароля, а папка — абсолютним шляхом.",
  "error.provider.detectionEntriesTooMany": "Забагато адрес або папок.",
  "error.provider.credentialFileUnreadable": "Файл облікових даних провайдера неможливо прочитати.",
  "error.provider.credentialFileTooLarge": "Файл облікових даних провайдера завеликий.",
  "error.provider.environmentNameInvalid":
    "{name} не є коректною назвою змінної. Використовуй літери, цифри та _ і не починай із цифри.",
  "error.provider.environmentNameReserved": "OpenBot установлює {name} для цього провайдера. Видали цю змінну.",
  "error.provider.environmentNameDuplicate": "{name} зустрічається у списку більше одного разу.",
  "error.provider.environmentValueTooLong": "Значення {name} задовге.",
  "error.provider.environmentTooMany": "Провайдер може мати щонайбільше {limit} змінних.",
  "error.provider.environmentSecretsTooLarge":
    "Конфіденційні значення разом задовгі. Збережи коротші значення або менше змінних.",
  "error.provider.archiveSpecialFile": "Архів середовища виконання містить посилання або спеціальний файл.",
  "error.provider.archiveUnsafePath": "Архів середовища виконання містить небезпечний шлях.",
  "error.provider.runtimeSpecialFile": "Середовище виконання містить посилання або спеціальний файл.",
  "error.provider.codexArchivePath": "Архів Codex має неочікуваний шлях.",
  "error.provider.codexVersionUnexpected": "Неочікувана версія середовища виконання Codex.",
  "error.provider.claudeArchivePath": "Архів Claude має неочікуваний шлях.",
  "error.provider.claudePackageMismatch": "Пакунок Claude не відповідає каталогу середовищ виконання.",
  "error.provider.claudeChecksum": "Невідповідність контрольної суми середовища виконання Claude.",
  "error.provider.claudeLicenseChecksum": "Невідповідність контрольної суми ліцензії Claude.",
  "error.provider.opencodeArchivePath": "Архів OpenCode має неочікуваний шлях.",
  "error.provider.opencodePackageMismatch": "Пакунок OpenCode не відповідає каталогу середовищ виконання.",
  "error.provider.opencodeChecksum": "Невідповідність контрольної суми середовища виконання OpenCode.",
  "error.provider.opencodeLicenseChecksum": "Невідповідність контрольної суми ліцензії OpenCode.",
  "error.provider.grokChecksum": "Невідповідність контрольної суми середовища виконання Grok.",
  "error.provider.grokLicenseChecksum": "Невідповідність контрольної суми ліцензії Grok.",
  "error.provider.grokNoticesChecksum": "Невідповідність контрольної суми приміток Grok.",
  "error.provider.bunArchivePath": "Архів Bun має неочікуваний шлях.",
  "error.provider.bunPackageMismatch": "Пакунок Bun не відповідає каталогу середовищ виконання.",
  "error.provider.bunChecksum": "Невідповідність контрольної суми середовища виконання Bun.",
  "error.provider.bunLicenseChecksum": "Невідповідність контрольної суми ліцензії Bun.",
  "error.provider.bunxDamaged": "Запускач пакетного менеджера Bun відсутній або пошкоджений.",
  "error.provider.releaseSourcesUnreachable":
    "OpenBot не зміг зв’язатися з джерелами релізів провайдерів. Перевір з’єднання та спробуй ще раз.",
  "error.provider.runtimesUnsupported": "Середовища виконання провайдерів недоступні на цій платформі.",
  "error.provider.closing": "OpenBot закривається.",
  "error.provider.removeWhileOn": "Вимкни провайдера перед видаленням його завантаження.",
  "error.provider.removeWhileDownloading": "Зачекай завершення завантаження, а потім видали його.",
  "error.provider.removeIncomplete": "Інша програма використовує деякі файли цього CLI. Закрий її та спробуй ще раз.",
  "error.provider.removeDownloadsFailed": "Не вдалося видалити завантаження CLI для {providers}.",
  "error.provider.cliOverride": "Прибери явне перевизначення шляху CLI перед оновленням в OpenBot.",
  "error.provider.runtimeUpdateIncomplete": "Оновлення середовища виконання не завершилося.",
  "error.provider.downloadHttp": "Завантаження середовища виконання завершилося помилкою HTTP {status}.",
  "error.provider.downloadNoData": "Завантаження середовища виконання не повернуло даних.",
  "error.provider.downloadStalled":
    "Завантаження зупинилося, бо протягом хвилини не надходило жодних даних. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.provider.downloadUnreachable":
    "Файл середовища виконання не завантажився. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.provider.downloadSize": "Завантажене середовище виконання має неочікуваний розмір.",
  "error.provider.downloadIntegrity": "Завантаження середовища виконання не пройшло перевірку цілісності.",
  "error.provider.runtimeReplacing": "Не вдалося встановити середовище виконання, бо інший екземпляр замінює його.",
  "error.provider.runtimeFilesInUse":
    "Не вдалося встановити середовище виконання, бо інша програма відкрила його файли. Закрий її та спробуй ще раз.",
  "error.provider.runtimeInstallFailed":
    "Завантаження завершено, але OpenBot не зміг встановити файли. Їх може блокувати антивірус або інша програма. Спробуй ще раз.",
  "error.provider.runtimeSetupFailed": "OpenBot не зміг завершити налаштування. Спробуй ще раз.",
  "error.provider.metadataHttp": "Завантаження метаданих середовища виконання завершилося помилкою HTTP {status}.",
  "error.provider.metadataIntegrity": "Метадані середовища виконання не пройшли перевірку цілісності.",
  "error.provider.diskSpace": "Недостатньо вільного місця на диску для цього провайдера.",
  "error.provider.unexpectedVersion": "Середовище виконання провайдера повернуло неочікувану версію.",
  "error.provider.metadataNoData": "Завантаження метаданих середовища виконання не повернуло даних.",
  "error.provider.metadataTooLarge": "Метадані середовища виконання завеликі.",
  "error.provider.requestFailed": "OpenBot не зміг завантажити {url}. {reason}",
  "error.provider.installRecordMismatch": "Запис встановлення середовища виконання не збігається.",
  "error.provider.runtimeChecksum": "Невідповідність контрольної суми середовища виконання провайдера.",
  "error.provider.codexReleaseShape": "Реліз Codex має неочікуваний формат.",
  "error.provider.codexReleaseNoDownload": "Реліз Codex не має перевіреного завантаження для цього комп’ютера.",
  "error.provider.claudeReleaseShape": "Реліз Claude має неочікуваний формат.",
  "error.provider.grokReleaseVersion": "Реліз Grok має неочікувану версію.",
  "error.provider.blockedListShape": "Список заблокованих версій має неочікуваний формат.",
  "error.provider.releaseNoDownload": "Реліз {name} не має перевіреного завантаження.",
  "error.provider.releaseSizeUnknown": "Завантаження релізу не має відомого розміру.",
  "error.provider.releaseMetadataNotObject": "Метадані релізу не є JSON-об’єктом.",
  "error.provider.releaseCheckHttp": "Перевірка релізу завершилася помилкою HTTP {status}.",
  "error.provider.releaseMetadataTooLarge": "Метадані релізу завеликі.",
  "error.provider.idInvalid": "Ідентифікатор провайдера має складатися з малих літер, цифр, `-` або `_`.",
  "error.provider.baseUrlInvalid": "Базовий URL не є коректною адресою URL.",
  "error.provider.baseUrlProtocol": "Базовий URL має починатися з http:// або https://.",
  "error.provider.baseUrlCredentials":
    "Базовий URL не повинен містити імені користувача або пароля. Укажи облікові дані в заголовку.",
  "error.provider.modelsRequired": "Потрібна принаймні одна модель.",
  "error.provider.modelsTooMany": "Забагато моделей.",
  "error.provider.modelIdCharacter": "Ідентифікатор моделі містить неприпустимий символ.",
  "error.provider.modelIdDuplicate": "Дві моделі мають однаковий ідентифікатор.",
  "error.provider.contextWindowInvalid": "Контекстне вікно моделі має бути цілим числом токенів від {min} до {max}.",
  "error.provider.maxOutputInvalid": "Максимальний вивід моделі має бути цілим числом токенів від {min} до {max}.",
  "error.provider.maxOutputAboveWindow": "Максимальний вивід моделі має бути меншим за її контекстне вікно.",
  "error.provider.reasoningEffortsInvalid": "Рівні міркування моделі некоректні.",
  "error.provider.inputsInvalid": "Типи вхідних даних моделі некоректні.",
  "error.provider.headersTooMany": "Забагато заголовків.",
  "error.provider.headerNameCharacter": "Назва заголовка містить символ, не дозволений у HTTP.",
  "error.provider.headerNameTooLong": "Назва заголовка задовга.",
  "error.provider.headerNameDuplicate": "Два заголовки мають однакову назву.",
  "error.provider.headerValueInvalid": "Значення заголовка відсутнє або задовге.",
  "error.provider.headerValueMissing": "Заголовок {name} потребує значення.",
  "error.provider.apiKeyTooLong": "API-ключ задовгий.",
  "error.provider.localOnly": "Провайдерів можна змінювати лише на комп’ютері, де працюють агенти.",
  "error.provider.keyRequired": "Потрібен ключ провайдера.",
  "error.provider.keyTooLong": "Ключ провайдера задовгий.",
  "error.provider.keyInvalidCharacters": "Ключ провайдера містить пробіл або неприпустимий символ.",
  "error.provider.noModel": "Обраний провайдер не має доступних моделей.",
  "error.provider.noModelNamed": "У {provider} немає доступних моделей.",
  "error.provider.acpModelsNotLoaded": "{provider} не зміг завантажити свої моделі. Надішли повідомлення знову.",
  "error.provider.acpNoModels":
    "ACP CLI не повідомив жодної моделі ACP. OpenBot не підбиратиме резервну модель навмання.",
  "error.provider.endpointRemoveBusy":
    "Зачекай завершення активного кроку й черги перед видаленням цієї кінцевої точки.",
  "error.provider.codexOutdated": "Codex CLI {version} застарів. OpenBot потребує версії 0.156.0 або новішої.",
  "error.provider.codexNotStarted": "Codex CLI знайдено, але не вдалося запустити.",
  "error.provider.codexNotStartedHint":
    "Codex CLI знайдено, але не вдалося запустити. Виконай `codex --version` у новому терміналі.",
  "error.provider.codexManagedNotStarted":
    "ChatGPT завантажено, але не вдалося запустити. Завантаж його знову в OpenBot.",
  "error.provider.codexMissing": "ChatGPT не завантажено. Завантаж його в OpenBot, щоб продовжити.",
  "error.provider.claudeOutdated": "Claude Code {version} застарів. OpenBot потребує версії 2.1.232 або новішої.",
  "error.provider.claudeNotStarted": "Claude CLI знайдено, але не вдалося запустити.",
  "error.provider.claudeNotStartedHint":
    "Claude CLI знайдено, але не вдалося запустити. Виконай `claude --version` у новому терміналі.",
  "error.provider.claudeManagedNotStarted":
    "Claude завантажено, але не вдалося запустити. Завантаж його знову в OpenBot.",
  "error.provider.claudeMissing": "Claude не завантажено. Завантаж його в OpenBot, щоб продовжити.",
  "error.provider.grokOutdated": "Grok CLI {version} застарів. OpenBot потребує версії 1.0.5 або новішої.",
  "error.provider.grokNotStarted": "Grok CLI знайдено, але не вдалося запустити.",
  "error.provider.grokNotStartedHint":
    "Grok CLI знайдено, але не вдалося запустити. Виконай `grok --version` у новому терміналі.",
  "error.provider.grokMissing": "Grok не завантажено. Завантаж його в OpenBot, щоб продовжити.",
  "error.provider.opencodeNotStarted": "OpenCode не вдалося запустити. Виконай `opencode --version` у терміналі.",
  "error.provider.opencodeMissing": "OpenCode не завантажено. Завантаж його в OpenBot, щоб продовжити.",
  "error.provider.codexVersionUnreadable": "Не вдалося прочитати версію Codex CLI.",
  "error.provider.claudeVersionUnreadable": "Не вдалося прочитати версію Claude CLI.",
  "error.provider.grokVersionUnreadable": "Не вдалося прочитати версію Grok CLI.",
  "error.provider.opencodeVersionUnreadable": "Не вдалося прочитати версію OpenCode CLI.",
  "error.provider.bunVersionUnreadable": "Не вдалося прочитати версію середовища виконання Bun.",
  "error.provider.connectBeforeProfile": "Підключи обраного провайдера перед генерацією профілю.",
  "error.provider.cliNotReady": "{provider} CLI не готовий або не виконано вхід.",
  "error.provider.cliTimedOut": "{provider} не відповів вчасно. Комп’ютер може бути зайнятий. OpenBot спробує знову.",
  "error.provider.cliTimedOutRefresh":
    "{provider} не відповів вчасно. Комп’ютер може бути зайнятий. Онови провайдерів, щоб спробувати ще раз.",
  "error.provider.stoppedBeforeStart":
    "{provider} зупинився до початку обробки цього повідомлення. Надішли повідомлення знову.",
  "error.provider.sessionStartTimedOut":
    "{provider} не відкрив новий чат вчасно, тому це повідомлення не запустилося. На комп’ютері, де працює OpenBot, відкрий «Провайдери», обери {provider} і натисни «Перезапустити», а потім спробуй ще раз.",
  "error.provider.sessionResumeTimedOut":
    "{provider} не відкрив цей чат вчасно, тому це повідомлення не запустилося. На комп’ютері, де працює OpenBot, відкрий «Провайдери», обери {provider} і натисни «Перезапустити», а потім спробуй ще раз.",
  "error.provider.acpSessionOpenTimedOut":
    "{provider} не відкрив цей чат вчасно, тому це повідомлення не запустилося. Надішли повідомлення знову.",
  "error.provider.serviceUnreachable":
    "{provider} не може підключитися до свого сервісу. Перевір інтернет-з’єднання. OpenBot спробує знову.",
  "error.provider.serviceUnreachableRefresh":
    "{provider} не може підключитися до свого сервісу. Перевір інтернет-з’єднання та онови провайдерів.",
  "error.provider.serviceUnreachableTryAgain":
    "{provider} не може підключитися до свого сервісу. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.provider.acpStartTimedOut": "{provider} не завершив запуск за {seconds} с. Комп’ютер може бути зайнятий.",
  "error.provider.acpModelsTimedOut":
    "{provider} не надав список моделей за {seconds} с. Комп’ютер може бути зайнятий.",
  "error.provider.startStopped":
    "{provider} не запустився кілька разів поспіль, тому OpenBot припинив спроби. Онови провайдерів, щоб спробувати ще раз.",
  "error.provider.startPaused":
    "{provider} не запустився кілька разів поспіль. OpenBot спробує знову з наступним повідомленням або автозадачею. Щоб спробувати зараз, онови провайдерів.",
  "error.provider.tempDiskSpace":
    "{provider} потребує принаймні 1 ГБ вільного місця на диску для запуску. Звільни місце й онови провайдерів.",
  "error.provider.noCodeSignIn": "У {provider} не можна ввійти за кодом.",
  "error.provider.codeLoginNoLink": "Провайдер не показав посилання для входу. Спробуй ще раз.",
  "error.provider.hostSignInEnded": "{provider} не завершив вхід. Спробуй ще раз.",
  "error.provider.codeLoginNotWaiting": "Жоден вхід не очікує на код. Почни вхід знову.",
  "error.provider.codeLoginBadCode": "Встав код, який показує сторінка входу.",
  "error.provider.codeLoginRefused": "Провайдер не прийняв код. Почни вхід знову.",
  "error.provider.codeLoginUnsupported":
    "Цей сервер не може ввійти за вставленим кодом. Увійди на комп’ютері сервера в його браузері.",
  "error.provider.claudeLoginNotSaved":
    "Claude не зміг зберегти вхід на Mac. Перезапусти Mac, де працює OpenBot, і підключи Claude знову.",
  "error.provider.cliBusyRetry": "{provider} CLI зараз виконує крок. Зачекай завершення та спробуй ще раз.",
  "error.provider.cliSigningIn": "{provider} CLI виконує вхід. Заверш або скасуй вхід, а потім оновлюй.",
  "error.provider.cliBusyUpdate": "{provider} CLI зараз виконує крок. Зачекай завершення, а потім оновлюй.",
  "error.provider.cliSelectFailed": "OpenBot не зміг обрати встановлений керований CLI.",
  "error.provider.noAuthenticatedAccount": "{provider} не повернув автентифікованого облікового запису.",
  "error.provider.codexModelProvider":
    "Codex на цьому комп’ютері використовує іншого провайдера моделей, який не використовує вхід ChatGPT чи ключ OpenAI API. Агенти ChatGPT зараз можуть використовувати того провайдера. Щоб користуватися своїм обліковим записом ChatGPT, поверни провайдера моделей Codex на OpenAI.",
  "error.provider.signInExpired": "Твій вхід у {provider} завершився. Увійди знову, щоб продовжити.",
  "error.provider.cliActivateFailed": "OpenBot не зміг активувати керований CLI.",
  "error.provider.noMainlandChinaSignIn": "У {provider} немає входу для материкового Китаю.",
  "error.provider.cliNewVersionNotStarted": "Нова версія не запустилася.",
  "error.provider.cliBusyReconnect": "{provider} CLI зараз виконує крок. Зачекай завершення, а потім підключи знову.",
  "error.provider.cliBusySignOut": "{provider} CLI зараз виконує крок. Зачекай завершення, а потім відключи.",
  "error.provider.opencodeCredentialsRejected":
    "Провайдер моделей відхилив API-ключ. Виправ ключ OpenCode у Налаштуваннях або ключ провайдера за допомогою `opencode auth login`. Потім спробуй ще раз або обери іншу модель.\n{detail}",
  "error.provider.opencodeAuthRequired":
    "OpenCode не має входу для провайдера моделей «{provider}». Обери модель із позначкою Free або підключи провайдера: встав ключ OpenCode Go в налаштуваннях OpenCode чи виконай `opencode auth login` у терміналі. Потім спробуй ще раз.",
  "error.provider.opencodeAuthRequiredUnknown":
    "OpenCode не має входу для провайдера цієї моделі. Обери модель із позначкою Free або підключи провайдера: встав ключ OpenCode Go в налаштуваннях OpenCode чи виконай `opencode auth login` у терміналі. Потім спробуй ще раз.",
  "error.provider.opencodeProviderRefused":
    "Провайдер моделей «{provider}» відхилив запит. OpenCode має ключ для цього провайдера, тож причиною може бути мережа: деякі провайдери блокують VPN, проксі або окремі країни. Вимкни VPN або використай іншу мережу та спробуй ще раз. Якщо помилка повторюється, ключ може бути неправильним: виконай `opencode auth login` у терміналі та введи ключ знову.",
  "error.provider.opencodeProviderKeyRefused":
    "Провайдер моделей «{provider}» відхилив API-ключ, який зберігає для нього OpenCode. Виконай `opencode auth login` у терміналі та введи правильний ключ для цього провайдера. Потім спробуй ще раз.",
  "error.provider.opencodeFreeModelRefused":
    "OpenCode відхилив цю безкоштовну модель. Деякі безкоштовні моделі доступні не в усіх країнах. Обери іншу модель із позначкою Free або встав ключ OpenCode Go в налаштуваннях OpenCode й обери модель OpenCode Go.",
  "error.provider.customEndpointKeyRefused":
    "Кінцева точка «{provider}» відхилила свій API-ключ або заголовки. Введи їх знову в розділі «Налаштування сервера → Провайдери» та спробуй ще раз.",
  "error.provider.customEndpointAccessRefused":
    "Кінцева точка «{provider}» відхилила запит. Її API-ключ або заголовки можуть бути неправильними, або обліковий запис не має доступу до цієї моделі. Перевір їх у розділі «Налаштування сервера → Провайдери» або обери іншу модель. Потім спробуй ще раз.",
  "error.provider.customEndpointKeyMissing":
    "Кінцева точка «{provider}» потребує API-ключа. Додай ключ у розділі «Налаштування сервера → Провайдери» та спробуй ще раз.",
  "error.provider.customEndpointEffortRefused":
    "Кінцева точка «{provider}» відхилила рівень міркування цієї моделі. У розділі «Налаштування сервера → Провайдери» відредагуй «{provider}». У розділі «Рівні міркування» залиш лише ті рівні, які підтримує модель, або обери «Без міркування». Потім спробуй ще раз.",
  "error.provider.customEndpointNotFound":
    "OpenBot не може знайти {host} — адресу кінцевої точки «{provider}». Перевір її базовий URL у розділі «Налаштування сервера → Провайдери». Якщо адреса правильна, перевір мережеве з’єднання комп’ютера, де працює OpenBot, і спробуй ще раз.\n{detail}",
  "error.provider.customEndpointRefused":
    "Кінцева точка «{provider}» за адресою {host} не прийняла з’єднання або закрила його. Переконайся, що її сервер працює і його не блокує брандмауер або проксі. Потім спробуй ще раз.\n{detail}",
  "error.provider.customEndpointCertificate":
    "Сертифікат безпеки кінцевої точки «{provider}» за адресою {host} не є довіреним на комп’ютері, де працює OpenBot. У розділі «Налаштування сервера → Провайдери» використай адресу з довіреним сертифікатом або додай сертифікат на той комп’ютер. Потім спробуй ще раз.\n{detail}",
  "error.provider.customEndpointUnreachable":
    "OpenBot не зміг підключитися до кінцевої точки «{provider}» за адресою {host}. Перевір її базовий URL у розділі «Налаштування сервера → Провайдери» та мережеве з’єднання комп’ютера, де працює OpenBot. Потім спробуй ще раз.\n{detail}",
  "error.provider.opencodeKeyExpired":
    "Строк дії твого API-ключа OpenCode минув. Створи новий ключ в OpenCode Console, встав його в налаштування OpenCode та спробуй ще раз.",
  "error.provider.opencodeKeyRefused":
    "OpenCode Go відхилив твій збережений API-ключ. Можливо, строк його дії минув. Створи новий ключ в OpenCode Console, встав його в налаштування OpenCode та спробуй ще раз.",
  "error.provider.opencodeOwnGoKeyRefused":
    "OpenCode використав не збережений тобою в OpenBot ключ, а інший ключ OpenCode Go, який OpenCode зберігає самостійно — і OpenCode Go відхилив той ключ. Щоб видалити його, виконай `opencode auth logout opencode-go` у терміналі на комп’ютері, де працює агент, і обери потрібний ключ. Потім спробуй ще раз.",
  "error.provider.opencodeGoRequestRefused":
    "OpenCode Go відхилив запит. Новий API-ключ не виправить це. Можливо, твій тариф OpenCode Go не активний або OpenCode Go блокує твою мережу (деякі сервіси блокують VPN, проксі чи певні країни). Переконайся, що тариф активний в OpenCode Console, або вимкни VPN і спробуй ще раз. Також можеш обрати іншу модель.",
  "error.provider.opencodeServiceFailure":
    "OpenCode не зміг завершити цей крок через збій локального сервісу. Спробуй ще раз. Якщо помилка повторюється, перепідключи OpenCode у Налаштуваннях.",
  "error.provider.opencodeStorageFailure":
    "OpenCode не зміг зберегти цей крок у власному сховищі, тому крок зупинився. Надішли повідомлення знову. Якщо це трапляється часто, запускай менше агентів OpenCode одночасно та переконайся, що на диску є вільне місце.",
  "error.provider.opencodeEventTooLarge":
    "OpenCode зупинився, бо агент відкрив завеликий для нього файл. Це зупинило роботу всіх агентів OpenCode одночасно. Надішли повідомлення знову. Скажи агентам не відкривати файли розміром понад ~7 МБ.",
  "error.provider.opencodeStillStarting": "OpenCode не встиг завантажитися. OpenBot спробує ще раз.",
  "error.provider.opencodeRateLimited":
    "Провайдер моделей відхилив запит через ліміт частоти запитів. Зачекай кілька хвилин або обери іншу модель і спробуй ще раз.\n{detail}",
  "error.provider.opencodeBilling":
    "Провайдер моделей відхилив запит через стан оплати облікового запису. Очікування не допоможе. Додай спосіб оплати або кошти в обліковому записі провайдера чи обери іншу модель.\n{detail}",
  "error.provider.opencodeInvalidUpload":
    "Провайдер моделей OpenCode повідомив про некоректний запит вивантаження. Обери іншу модель і продовж. Перевір збережені автозадачі, перш ніж створювати їх знову.\n{detail}",
  "error.provider.opencodeUnreadableContent":
    "Ця модель не може читати файл або зображення в цьому чаті. OpenBot почав нову сесію OpenCode з історією чату. Надішли повідомлення знову без файлу або обери модель, яка вміє читати файли. Якщо цю модель додано до власного провайдера, зніми позначку «Зображення» в полі «Приймає» в її налаштуваннях.",
  "error.provider.opencodeOutOfMemory":
    "Серверу моделей забракло пам’яті для цього чату. Почни новий чат або завантаж модель із меншою довжиною контексту та вкажи таке саме вікно в її налаштуваннях провайдера в OpenBot.",
  "error.provider.opencodeContextTooSmall":
    "Цей чат не вміщується в контекстне вікно моделі. В Ollama або LM Studio завантаж модель із більшою довжиною контексту та вкажи таке саме вікно в її налаштуваннях провайдера в OpenBot. Або обери більшу модель.",
  "error.provider.opencodeTokensPerMinuteTooSmall":
    "Тариф провайдера моделей приймає лише {limit} токенів за хвилину. Це повідомлення потребує {requested} токенів, бо також містить інструкції та інструменти агента. Очікування чи коротше повідомлення не допоможуть. Обери іншу модель або більший тариф в обліковому записі провайдера.",
  "error.provider.opencodeFreeLimit":
    "Безкоштовні моделі OpenCode досягли ліміту використання. Усі безкоштовні моделі ділять цей ліміт. Щоб продовжити, встав ключ OpenCode Go в налаштування OpenCode або обери модель іншого провайдера.",
  "error.provider.opencodeProviderFailed":
    "На боці провайдера моделей стався збій. Проблема не у твоєму з’єднанні. Спробуй пізніше або обери іншу модель.\n{detail}",
  "error.provider.opencodeModelUnavailable": "Ця модель тобі недоступна. Обери іншу модель для цього агента.\n{detail}",
  "error.provider.opencodeIncompleteReply":
    "Відповідь моделі обірвалася або виявилася некоректною. Надішли повідомлення знову або обери іншу модель.\n{detail}",
  "error.provider.opencodeOutputLimit":
    "Відповідь моделі тричі перевищила ліміт виводу, тому крок зупинився. Обери нижчий рівень міркування або іншу модель і надішли повідомлення знову.",
  "error.provider.opencodeOutputLimitEndpoint":
    "Відповідь моделі тричі перевищила ліміт виводу, тому крок зупинився. У Налаштуваннях відкрий «Власний провайдер», натисни «Редагувати» для цієї кінцевої точки й встанови більше значення «Макс. вивід» для цієї моделі. Або обери нижчий рівень міркування чи іншу модель.",
  "error.provider.opencodeReasoningOverlap":
    "OpenCode не зміг прочитати міркування цієї моделі на такому рівні. Обери нижчий рівень міркування або іншу модель і надішли повідомлення знову.",
  "error.provider.opencodeModelNotServed":
    "Провайдер моделей зараз не пропонує цю модель для твого облікового запису. Обери іншу модель і надішли повідомлення знову.",
  "error.provider.opencodeSafetyBlocked":
    "Провайдер моделей заблокував це повідомлення через правила безпеки. Надішли запит знову іншими словами. Якщо він блокуватиме й наступні повідомлення, почни новий чат або обери іншу модель.",
  "error.provider.opencodeNetwork":
    "OpenCode не зміг підключитися до провайдера моделей. Перевір мережеве з’єднання комп’ютера, де працює OpenBot, і спробуй ще раз.\n{detail}",
  "error.provider.codexStateBusy":
    "ChatGPT досі готує локальну історію після попереднього запуску. Зачекай кілька хвилин і спробуй ще раз.",
  "error.provider.codexWorkspaceMissing":
    "{provider} не прийняв обраний робочий простір. Увійди знову й обери особистий обліковий запис або інший робочий простір.",
  "error.provider.codexThreadInUse":
    "Цей чат відкрито в іншій програмі Codex, як-от десктопна програма Codex, Codex CLI або розширення IDE. Писати в чат Codex може лише одна програма одночасно. Закрий чат у тій програмі й надішли повідомлення знову.",
  "error.provider.realtimeLimitZero":
    "Linux зупинив провайдера, бо OpenBot має ліміт процесора реального часу 0. Це обмеження твоєї системи. Встанови та запусти rtkit (`rtkit-daemon`), виконай `systemctl --user restart xdg-desktop-portal`, а потім перезапусти OpenBot. Сам лише перезапуск xdg-desktop-portal без rtkit не допоможе.",
  "error.provider.cpuUnsupported":
    "Процесор цього комп’ютера не може запускати цього провайдера. Використай іншого провайдера.",
  "error.provider.largeMemoryPages":
    "Цей провайдер не може працювати на цьому ядрі Linux, бо ядро використовує сторінки пам’яті більші за 4 КіБ (як на Raspberry Pi 5 або Asahi Linux). Використай ядро зі сторінками по 4 КіБ або іншого провайдера.",
  "error.provider.ipv6Missing":
    "Цей провайдер потребує IPv6, а IPv6 на цьому комп’ютері вимкнено. Увімкни IPv6 і спробуй ще раз. У WSL видали ipv6.disable=1 із .wslconfig і виконай wsl --shutdown.",
  "error.provider.windowsBlocked":
    "Параметри безпеки Windows, як-от Smart App Control, заблокували запуск цього провайдера. Використай іншого провайдера.",
  "error.provider.opencodeDatabaseNewer":
    "OpenCode не зміг відкрити свою базу даних, бо її змінила новіша версія OpenCode. Онови OpenCode до версії 2 або новішої та спробуй ще раз.",
  "error.provider.grokDefaultModelNotAllowed":
    "Grok не запустився, бо параметр allowed_models у його конфігурації не містить типової моделі. Додай типову модель до allowed_models або видали allowed_models і спробуй ще раз.",
  "error.provider.opencodeNoAnswer":
    "Модель OpenCode завершила крок без відповіді. Спробуй ще раз або обери іншу модель.",
  "error.provider.opencodeReasoningWithoutAnswer":
    "Модель OpenCode завершила крок після міркування без відповіді. Спробуй ще раз або обери іншу модель.",
  "error.provider.opencodeToolCallsAsText":
    "Модель OpenCode записала свої дії як текст і не виконала їх. Спробуй ще раз або обери іншу модель.",
  "error.provider.acpNoAnswer":
    "{provider} завершив крок без відповіді. Надішли повідомлення знову або почни новий чат.",
  "error.provider.teammateResultsNoAnswer":
    "{provider} отримав результати від колег, але завершив крок без відповіді. Попроси агента продовжити.",
  "error.provider.noAnswerAfterSteps":
    "{provider} виконав кілька кроків, але завершив хід без відповіді. Запитай агента, що він зробив, перш ніж повторювати той самий запит.",
  "error.provider.stepsWithoutAnswer":
    "{provider} виконав кілька кроків, але не відповів. Запитай агента, що він зробив, перш ніж повторювати спробу.",
  "error.provider.acpRefusedNoReason": "{provider} зупинився без відповіді. Надішли повідомлення знову.",
  "error.provider.channelNoAnswer":
    "{provider} завершив крок без відповіді. У каналі натисни «Продовжити», щоб запустити завдання знову, або «Перепризначити», щоб передати його іншому учаснику.",
  "error.provider.acpProcessStopped": "{provider} зупинився до відповіді. Надішли повідомлення знову.",
  "error.provider.acpProcessStoppedWithOutput":
    "Роботу {provider} зупинено до отримання відповіді. Надішли повідомлення ще раз. Подробиці від провайдера — {detail}",
  "error.provider.lowMemoryStopped":
    "{provider} зупинився, коли на цьому сервері бракувало пам’яті. Дозволь одночасно працювати меншій кількості агентів і надішли повідомлення знову.",
  "error.provider.lowMemoryStoppedHosted":
    "{provider} зупинився, коли на цьому сервері бракувало пам’яті. Дозволь одночасно працювати меншій кількості агентів і надішли повідомлення знову. Більший тариф дає серверу більше пам’яті.",
  "error.provider.chatgptPageFailed": "OpenBot не зміг відкрити сторінку підключення ChatGPT.",
  "error.provider.noneReady": "Жоден провайдер агентів не готовий.",
  "error.provider.claudeTurnActive": "Зачекай завершення активного кроку Claude перед оновленням його контексту.",
  "error.provider.codexLoginRequired": "Codex потребує входу з підпискою ChatGPT. Виконай `codex login`.",
  "error.provider.cliUpdateFailed": "OpenBot не зміг оновити {provider} CLI. {reason}",
  "error.provider.tryAgain": "Спробуй ще раз.",
  "error.provider.noAgentProcess": "У {provider} немає запущеного процесу для цього агента.",
  "error.provider.stoppedBeforeAgentProcess": "{provider} зупинився до запуску процесу агента.",
  "error.provider.archiveUnreadable":
    "Архів середовища виконання неможливо прочитати або він має непідтримуваний формат.",
  "error.provider.antigravityMissing": "Gemini не завантажено. Завантаж його в OpenBot, щоб продовжити.",
  "error.provider.antigravityNotStarted": "Сервер Gemini знайдено, але його версію неможливо прочитати.",
  "error.provider.antigravityOverrideInvalid":
    "Сервер Gemini в OPENBOT_ANTIGRAVITY_PATH відсутній або не є виконуваним файлом. Виправ шлях або видали змінну й перезапусти OpenBot.",
  "error.provider.antigravityVersionUnreadable": "Не вдалося прочитати версію сервера Gemini.",
  "error.provider.antigravitySignIn": "Увійди через Google, щоб користуватися Gemini.",
  "error.provider.antigravityModelAtCapacity":
    "У Google зараз немає вільної потужності для цієї моделі Gemini. Квота твого тарифу тут ні до чого. Спробуй за кілька хвилин або обери іншу модель.\n{detail}",
  "error.provider.antigravityRateLimited":
    "Gemini відхилив запит через досягнення ліміту частоти або квоти тарифу. Зачекай кілька хвилин чи обери іншу модель і спробуй ще раз.\n{detail}",
  "error.provider.antigravityQuotaReached":
    "Google повідомляє про досягнення ліміту використання Gemini. Ліміт може стосуватися лише однієї моделі, тому на сторінці використання тарифу може відображатися залишок. Обери іншу модель Gemini або зачекай скидання.\n{detail}",
  "error.provider.antigravityQuotaLocked":
    "Google призупинив групу моделей у твоєму тарифі до скидання ліміту. Інша модель Gemini може мати той самий ліміт. Зачекай скидання або обери модель іншого провайдера.\n{detail}",
  "error.provider.antigravityModelUnavailable":
    "Gemini зараз не може використовувати цю модель. Обери іншу модель і спробуй ще раз.\n{detail}",
  "error.provider.antigravityServiceFailure":
    "Сервіс Google Gemini не завершив запит. Спробуй за кілька хвилин.\n{detail}",
  "error.provider.antigravitySignInRefused":
    "Google не прийняв вхід Gemini для цього запиту. Надішли повідомлення знову. Якщо помилка повторюється, перепідключи Gemini в Налаштуваннях.\n{detail}",
  "error.provider.antigravityToolFormatRefused":
    "Gemini не може прочитати формат вхідних даних інструмента однієї з твоїх програм, тому агент не відповів. У розділі «Маркетплейс, Програми» вимикай програми по одній і надсилай повідомлення знову або обери модель іншого провайдера.",
  "error.provider.antigravityRequestRejected":
    "Gemini відхилив цей запит. Обери іншу модель і надішли повідомлення знову. Якщо помилка повториться, почни новий чат.\n{detail}",
  "error.provider.antigravityNetwork": "Gemini втратив з’єднання з Google. Надішли повідомлення знову. ({cause})",
  "error.provider.antigravitySessionRejected":
    "Gemini відхилив цей запит без зазначення причини. Причиною може бути елемент в історії чату, наприклад зображення, яке відкрив агент. OpenBot почав нову сесію Gemini з історією чату. Спробуй ще раз. Якщо помилка повторюється, обери іншу модель.",
  "error.provider.antigravityHistoryUnreadable":
    "Gemini не зміг прочитати збережену історію цього чату. OpenBot почав нову сесію Gemini з історією чату. Надішли повідомлення знову.",
  "error.provider.acpTurnStuck":
    "{provider} не завершив попередній крок, тому не прийняв це повідомлення. OpenBot почав нову сесію {provider} з історією чату. Надішли повідомлення знову.",
  "error.provider.antigravityLicenseRefused":
    "Google повідомляє, що твій обліковий запис не має ліцензії для використання цієї моделі. Обери іншу модель і надішли повідомлення знову.\n{detail}",
  "error.provider.antigravityLocationUnsupported":
    "Google не дозволяє Gemini працювати з мережевого розташування комп’ютера, де працює цей агент. Використовуй Gemini на іншому комп’ютері або обери іншого провайдера для цього агента.\n{detail}",
  "error.provider.antigravityTurnStopped":
    "Gemini зупинився через помилку. Надішли повідомлення знову. Якщо він зупиниться знову, обери іншу модель або провайдера.",
  "error.provider.antigravityConnectionLost":
    "Gemini втратив з’єднання зі своїм агентом і зупинився. Надішли повідомлення, щоб продовжити.",
  "error.provider.grokServiceFailure":
    "Сервіс Grok перевантажений або має збій. Спробуй за кілька хвилин або обери іншу модель.",
  "error.provider.grokConnectionFailed":
    "Grok не може підключитися до свого сервісу. Перевір інтернет-з’єднання та надішли повідомлення знову.",
  "error.provider.grokRefused":
    "Модель Grok відхилила цей запит. Зміни запит або обери іншу модель для цього агента й спробуй ще раз.\n{detail}",
  "error.provider.antigravityRemoteWindowsSignIn":
    "На хості Windows Gemini відкриває сторінку Google на самому хості. Підключи Gemini на хост-комп’ютері.",
  "error.provider.cursorArchivePath": "Архів Cursor містить неочікуваний файл.",
  "error.provider.cursorChecksum": "Невідповідність контрольної суми середовища виконання Cursor.",
  "error.provider.cursorReleaseShape": "Реліз Cursor має неочікуваний формат.",
  "error.provider.cursorMissing": "Cursor не завантажено. Завантаж його в OpenBot, щоб продовжити.",
  "error.provider.cursorNotStarted": "Агента Cursor знайдено, але його версію неможливо прочитати.",
  "error.provider.cursorVersionUnreadable": "Не вдалося прочитати версію агента Cursor.",
  "error.provider.cursorSignIn": "Увійди в Cursor або встанови CURSOR_API_KEY, щоб користуватися Cursor.",
  "error.provider.cursorSignInUnusable":
    "Cursor не зміг підключитися до свого сервера з твоїм входом. Перевір інтернет-з’єднання та ввійди в Cursor знову.",
  "error.provider.copilotAccountRefused":
    "GitHub не дозволяє цьому обліковому запису використовувати Copilot CLI. Повторний вхід не допоможе. Попроси адміністратора твоєї організації GitHub увімкнути політику Copilot CLI або перевір свій тариф Copilot.",
  "error.provider.cursorNoModels":
    "Cursor не надіслав список моделей. Натисни «Підключити», щоб увійти в Cursor знову. Якщо повідомлення не зникає, перевір, чи твій тариф Cursor включає моделі.",
  "error.provider.geminiNoModels":
    "Gemini не надіслав список моделей. Натисни «Підключити», щоб увійти через Google знову. Якщо повідомлення не зникає, перевір, чи твій обліковий запис Google може користуватися Gemini.",
  "error.provider.clineArchivePath": "Архів Cline має неочікуваний шлях.",
  "error.provider.clinePackageMismatch": "Пакунок Cline не відповідає каталогу середовищ виконання.",
  "error.provider.clineChecksum": "Невідповідність контрольної суми середовища виконання Cline.",
  "error.provider.clineLicenseChecksum": "Невідповідність контрольної суми ліцензії Cline.",
  "error.provider.clineMissing": "Cline не завантажено. Завантаж його в OpenBot, щоб продовжити.",
  "error.provider.clineOutdated": "Cline CLI {version} застарів. OpenBot потребує версії 3.0.68 або новішої.",
  "error.provider.clineNotStarted": "Cline не вдалося запустити. Виконай `cline --version` у терміналі.",
  "error.provider.clineVersionUnreadable": "Не вдалося прочитати версію Cline CLI.",
  "error.provider.clineSignIn": "Увійди в Cline або встанови CLINE_API_KEY, щоб користуватися Cline.",
  "error.provider.kimiArchivePath": "Архів Kimi має неочікуваний шлях.",
  "error.provider.kimiChecksum": "Невідповідність контрольної суми середовища виконання Kimi.",
  "error.provider.kimiLicenseChecksum": "Невідповідність контрольної суми ліцензії Kimi.",
  "error.provider.kimiMissing": "Kimi не завантажено. Завантаж його в OpenBot, щоб продовжити.",
  "error.provider.kimiOutdated": "Kimi CLI {version} застарів. OpenBot потребує версії 1.52.0 або новішої.",
  "error.provider.kimiNotStarted": "Kimi не вдалося запустити. Виконай `kimi --version` у терміналі.",
  "error.provider.kimiVersionUnreadable": "Не вдалося прочитати версію Kimi CLI.",
  "error.provider.kimiSignIn": "Увійди через Kimi Code, щоб користуватися Kimi.",
  "error.provider.kimiAccessDenied":
    "Kimi відмовив у доступі (HTTP 403). Перевір, чи твій тариф охоплює Kimi Code й обрану модель.",
  "error.provider.kimiRejectedRequest":
    "Kimi відхилив запит (HTTP {status}). Перед повторною спробою перевір модель, файли й підключені програми.",
  "error.provider.devinSignIn": "Увійди через Devin, щоб користуватися Devin.",
  "error.provider.copilotSignIn":
    "Увійди через GitHub або встанови COPILOT_GITHUB_TOKEN, щоб користуватися GitHub Copilot.",
  "error.provider.mistralSignIn": "Увійди через Mistral або встанови MISTRAL_API_KEY, щоб користуватися Mistral.",
  "error.provider.hermesMissing": "Hermes Agent не встановлено. Встанови його та спробуй ще раз.",
  "error.provider.hermesNotStarted": "Hermes Agent не вдалося запустити. Виконай `hermes --version` у терміналі.",
  "error.provider.hermesVersionUnreadable": "Не вдалося прочитати версію Hermes Agent.",
  "error.provider.hermesSignIn":
    "Увійди через Nous Portal або виконай `hermes setup` у терміналі, щоб користуватися Hermes.",
  "error.provider.hermesImageRejected":
    "Модель не змогла використати зображення в цьому чаті. Надішли менше зображення або інший файл.",
  "error.provider.hermesRequestInvalid":
    "Модель відхилила формат запиту Hermes. Почни новий чат або обери іншу модель.",
  "error.provider.hermesTurnFailed":
    "Hermes не зміг завершити цей крок. Якщо в його відповіді вказано причину — зроби те, що там зазначено. Якщо ні, можливо, недоступний сервер MCP цього агента: перевір його в розділі «Маркетплейс, Програми» та надішли повідомлення знову.",
  "error.provider.hermesProviderFailed":
    "Hermes не зміг завершити цей крок, бо його провайдер моделей повернув помилку. Виконай дії з повідомлення провайдера нижче або обери іншу модель для цього агента й надішли повідомлення знову.\n{detail}",
  "error.provider.hermesRefused":
    "Hermes відхилив це повідомлення до початку виконання. Надішли його знову. Якщо Hermes відхиляє кожне повідомлення, перезапусти OpenBot на комп’ютері, де працює цей агент.",
  "error.provider.hermesConnectionLost":
    "Hermes втратив з’єднання під час обробки цього повідомлення, тому невідомо, чи завершилася робота. Перевір дії агента, перш ніж надсилати повідомлення знову.",
  "error.provider.hermesModelSwitchFailed":
    "Hermes не зміг перемкнутися на цю модель. Перевір назви моделі й провайдера у своєму повідомленні або обери модель для цього агента в меню моделей.",
  "error.provider.copilotThinkingRejected":
    "GitHub Copilot не зміг використати цю модель: модель не прийняла її параметр міркування. Обери іншу модель для цього агента й надішли повідомлення знову.",
  "error.provider.copilotAnswerIncomplete":
    "Модель зупинилася до завершення відповіді. Надішли повідомлення знову або обери іншу модель для цього агента.",
  "error.provider.usageLimitReached": "Обліковий запис досяг ліміту використання.",
  "error.provider.claudeContextFull":
    "Цей чат став задовгим для Claude. OpenBot почав нову сесію Claude Code з історією чату. Спробуй ще раз.",
  "error.provider.codexContextFull":
    "Цей чат став задовгим для {provider}. OpenBot почав нову сесію {provider} із недавньою історією чату. Надішли повідомлення знову. Якщо це повідомлення повернеться, відкрий налаштування агента та почни новий чат.",
  "error.provider.codexContextRestarted":
    "Цей чат став задовгим для {provider}. OpenBot почав нову сесію {provider} із недавньою історією чату й надіслав твоє повідомлення знову.",
  "error.provider.claudeApiKeyNoCredit":
    "Баланс кредитів API-ключа Anthropic занадто низький. Тариф Claude не оплачує запити через API-ключ. Поповни баланс в Anthropic Console або ввійди в Claude у Налаштуваннях і обери обліковий запис Claude в меню моделей агента.",
  "error.provider.claudeAccountNoCredit":
    "Баланс кредитів твого облікового запису Claude занадто низький. Деякі запити, наприклад у швидкому режимі, списують кредити використання навіть за наявності залишку в тарифі Claude. Додай кредити в обліковому записі Claude або обери іншу модель у меню моделей агента.",
  "error.provider.claudeExternalApiKeyRefused":
    "Claude Code використовує недійсний API-ключ Anthropic замість твого тарифу Claude. Видали ключ із налаштувань Claude Code або змінних середовища й перезапусти OpenBot.",
  "error.provider.claudeCustomEndpointBilling":
    "Claude Code надсилає запити на {host}, а не до Anthropic: цю адресу API задано в налаштуваннях Claude Code або змінних середовища. {host} відхилив запит через баланс облікового запису, а не через твій тариф Claude. Поповни баланс облікового запису {host} або обери іншу модель у меню моделей агента.\n{detail}",
  "error.provider.claudeServiceBlocked":
    "Сервіс Claude заблокував цей запит. Зазвичай це короткочасний збій на боці Claude, а не проблема з твоїм обліковим записом. Надішли повідомлення знову за кілька хвилин.",
  "error.provider.foreignReasoning":
    "{provider} не прийняв попередні міркування в цьому чаті, бо їх отримав інший обліковий запис або API-ключ. OpenBot почав нову сесію {provider} з історією чату. Спробуй ще раз.",
  "error.provider.blankHistoryText":
    "Модель не прийняла цей чат, бо в його збереженій історії є порожнє повідомлення. OpenBot почав нову сесію {provider} з історією чату. Спробуй ще раз.",
  "error.provider.codexHistoryItemMissing":
    "Codex не зміг продовжити цей чат, бо в його збереженій історії відсутній елемент. OpenBot почав нову сесію Codex з історією чату. Спробуй ще раз.",
  "error.provider.codexRequestRefused":
    "{provider} відхилив запит для цього чату без зазначення причини. Таке трапляється в довгому чаті з багатьма зображеннями. OpenBot почав нову сесію {provider} з історією чату. Спробуй ще раз.",
  "error.provider.codexSafetyBlocked":
    "{provider} заблокував це повідомлення через правила безпеки: {reason} Агент зараз не бачить цього повідомлення, тому воно не блокує твої наступні повідомлення. Надішли запит знову іншими словами.",
  "error.provider.codexSafetyBlockedKept":
    "{provider} заблокував це повідомлення через правила безпеки: {reason} Якщо {provider} блокуватиме й наступні повідомлення, почни новий чат.",
  "error.provider.claudeSafetyBlocked":
    "{provider} заблокував це повідомлення через правила безпеки. Агент зараз не бачить цього повідомлення, тому воно не блокує твої наступні повідомлення. Надішли запит знову іншими словами.",
  "error.provider.claudeSafetyBlockedKept":
    "{provider} заблокував це повідомлення через правила безпеки. Якщо {provider} блокуватиме й наступні повідомлення, почни новий чат.",
  "error.provider.codexAudioRefused":
    "Ця модель не може слухати аудіо, тому не прийняла звук у цьому чаті. OpenBot почав нову сесію Codex з історією чату. Щоб продовжити, надішли запит знову й попроси агента працювати без звуку. Щоб перевірити звук, обери модель із підтримкою аудіо в меню моделей агента.",
  "error.provider.codexAudioUnreadable":
    "Модель не змогла прочитати звук у цьому чаті. OpenBot почав нову сесію Codex з історією чату. Спробуй ще раз. Якщо надіслано звуковий файл, надішли інший.",
  "error.provider.codexAccountSettingsUnreadable":
    "Codex не зміг завантажити налаштування твого облікового запису ChatGPT, тому агент зупинився. Спробуй ще раз. Якщо він зупиниться знову, обери «Підключити знову» для ChatGPT у розділі «Налаштування сервера → Провайдери».",
  "error.provider.imageTooSmall":
    "Модель не прийняла зображення в цьому чаті, бо зображення замале. OpenBot почав нову сесію {provider} з історією чату. Спробуй ще раз.",
  "error.provider.imageTooLarge":
    "Модель не прийняла зображення в цьому чаті, бо зображення завелике. OpenBot почав нову сесію {provider} з історією чату. Спробуй ще раз.",
  "error.provider.imageCountLimit":
    "Модель не прийняла цей чат, бо в чаті забагато зображень. OpenBot почав нову сесію {provider} з історією чату. Спробуй ще раз.",
  "error.provider.imageCountLimitRepeated":
    "Модель знову не прийняла цей чат: у ньому забагато зображень. Одне завдання відкриває більше зображень, ніж приймає ця модель, тому нова сесія не допоможе. Обери «Новий чат» і попроси агента відкривати менше зображень на кожному кроці або обери модель, яка приймає більше зображень.",
  "error.provider.imageUnreadable":
    "Модель не змогла прочитати зображення в цьому чаті. OpenBot почав нову сесію {provider} з історією чату. Спробуй ще раз. Якщо надіслано зображення, надішли інше.",
  "error.provider.requestTooLarge":
    "Цей чат став завеликим для надсилання моделі. Часто це спричиняють зображення в чаті. OpenBot почав нову сесію {provider} з історією чату. Спробуй ще раз.",
  "error.provider.opencodeSessionRejected":
    "OpenCode відхилив запит без зазначення причини. Таке трапляється в довгому чаті або після зміни моделі. OpenBot почав нову сесію OpenCode з історією чату. Спробуй ще раз. Якщо помилка повторюється, обери іншу модель або нижчий рівень міркування.",
  "error.provider.opencodeInputRefused":
    "Модель відхилила вміст цього чату без зазначення причини. Причиною може бути файл у чаті, наприклад PDF або зображення. OpenBot почав нову сесію OpenCode з історією чату. Надішли повідомлення знову без файлу або обери іншу модель.",
  "error.provider.opencodeCompactionFailed":
    "Модель не змогла підсумувати цей довгий чат, щоб звільнити місце у своєму контекстному вікні. OpenBot почав нову сесію OpenCode з історією чату. Спробуй ще раз. Якщо помилка повторюється, обери сильнішу модель.",
  "error.provider.museMcpStartupFault":
    "Muse не зміг запустити сервер MCP і заблокував MCP у цій сесії. OpenBot почав нову сесію Muse з історією чату. Спробуй ще раз. Якщо помилка повторюється, вимкни Керування комп’ютером або проблемний сервер MCP для цього агента.",
  "error.provider.claudeSessionMissing":
    "Claude Code не зміг знайти збережену сесію цього чату. OpenBot почав нову сесію Claude Code з історією чату. Спробуй ще раз.",
  "error.provider.claudeMcpHistoryRefused":
    "Модель не змогла прочитати попередній виклик інструмента в цьому чаті. OpenBot почав нову сесію Claude Code з історією чату. Спробуй ще раз. Якщо помилка повторюється, обери іншу модель.",
  "error.provider.opencodeSessionMissing":
    "OpenCode не зміг знайти збережену сесію цього чату. OpenBot почав нову сесію OpenCode з історією чату. Спробуй ще раз.",
  "error.provider.sessionTurnLimit":
    "Сервіс моделей дозволяє лише обмежену кількість кроків в одній сесії, і цей чат досяг її. OpenBot почав нову сесію {provider} з історією чату. Спробуй ще раз.",
  "error.provider.grokSignIn": "Виконай `grok login` або встанови XAI_API_KEY, щоб користуватися Grok.",
  "error.provider.acpSignInNoStart":
    "Провайдер не запустився, тому вхід не зміг розпочатися. Спробуй ще раз або перезапусти OpenBot.",
  "error.provider.acpSignInTimedOut": "Час входу вичерпано.",
  "error.provider.acpSignInStopped": "Вхід зупинився до завершення.",
  "error.provider.geminiNoBrowserUseCode":
    "На цьому комп’ютері немає браузера для входу через Google. Обери «Увійти за кодом», відкрий посилання на будь-якому пристрої та встав код.",
  "error.provider.geminiOtherDeviceUseCode":
    "Gemini може показувати сторінку входу лише на комп’ютері, де він працює. Обери «Увійти за кодом», відкрий посилання на будь-якому пристрої та встав код.",
  "error.provider.geminiOtherDeviceAccount":
    "Gemini може показувати сторінку входу лише на комп’ютері, де він працює. Обери «Додати обліковий запис за кодом», відкрий посилання на будь-якому пристрої та встав код.",
  "error.provider.geminiBrowserUnavailable":
    "Gemini не зміг відкрити сторінку входу. Встанови браузер і xdg-utils, а потім підключися з графічної сесії на цьому хості. Сервер без графічної сесії не може завершити цей вхід.",
  "error.provider.geminiBrowserOpenFailed":
    "Gemini не зміг відкрити сторінку входу у твоєму браузері. Перевір типовий браузер і підключися знову.",
  "error.provider.acpSignInFailed": "Вхід не завершився.",
  "error.provider.acpSignInFailedReason": "Вхід не завершився: {reason}",
  "error.provider.acpSignInNetwork":
    "Під час входу не вдалося зв’язатися із сервером провайдера. Перевір мережеве з’єднання та параметри DNS комп’ютера, де працює OpenBot, і спробуй ще раз.",
  "error.provider.acpSignOutFailed": "Вихід не завершився.",
  "error.provider.acpSignOutFailedReason": "Вихід не завершився: {reason}",
  "error.provider.acpSignInMethodMissing":
    "Цей провайдер не пропонує такий вхід на цьому комп’ютері. Онови провайдера та спробуй ще раз.",
  "error.provider.httpsSignInLinkOnly": "У браузері можна відкривати лише посилання входу HTTPS.",
  "error.provider.geminiKeyRefused":
    "Gemini відхилив збережений API-ключ. Заміни або видали ключ у Налаштуваннях і підключися знову.",
  "error.provider.geminiKeyRateLimited":
    "Gemini відхилив запит, бо твій збережений API-ключ Gemini досяг ліміту частоти або квоти. Ключ використовується замість твого тарифу Google. Зачекай кілька хвилин чи обери іншу модель і спробуй ще раз. Щоб використовувати тариф Google, видали ключ у Налаштуваннях.\n{detail}",
  "error.provider.geminiKeyQuotaZero":
    "Твій збережений API-ключ Gemini не має квоти для цієї моделі. Ключ використовується замість твого тарифу Google. Обери іншу модель або видали ключ у Налаштуваннях, щоб використовувати тариф Google.\n{detail}",
  "error.provider.geminiAccountSettingsUnreadable":
    "Gemini не може відкрити файл налаштувань цього облікового запису, тому не може ввійти. Видали цей обліковий запис і додай його знову.",
  "error.provider.geminiSettingsUnreadable":
    "Gemini не може відкрити свій файл налаштувань на цьому комп’ютері, тому не може ввійти. Закрий інші програми, що використовують Gemini, а потім вийди з OpenBot і відкрий його знову.",
  "error.provider.geminiVerificationRequired":
    "Google має підтвердити твій обліковий запис, перш ніж Gemini зможе відповідати. Підтвердь обліковий запис Google у браузері та надішли повідомлення знову.",
  "error.provider.keyProviderRefused":
    "{provider} відхилив збережений API-ключ. Заміни або видали ключ у Налаштуваннях і спробуй ще раз.",
  "error.provider.keyProviderNoBalance":
    "На обліковому записі {provider} збереженого API-ключа немає коштів. Поповни баланс і спробуй ще раз.",
  "error.provider.keyProviderLowCredit":
    "На обліковому записі {provider} збереженого API-ключа недостатньо кредитів для відповіді цієї моделі. Поповни баланс або обери іншу модель і спробуй ще раз.",
  "error.provider.modelServiceRefused":
    "Сервіс моделей відхилив запит. Обери іншу модель або перевір доступ до цієї моделі на сервісі.",
  "error.provider.modelServiceRefusedReason":
    "Сервіс моделей відхилив запит: {reason}. Обери іншу модель або перевір доступ до цієї моделі на сервісі.",
  "error.provider.messageTooLarge": "OpenBot зупинив {provider}, бо той надіслав повідомлення більше за {limit} МБ.",
  "error.provider.customAgentIdInvalid":
    "Ідентифікатор агента має складатися з малих літер, цифр або `-` і не може збігатися з ідентифікатором вбудованого провайдера.",
  "error.provider.customAgentEnvInvalid":
    "Назва змінної має складатися з літер, цифр або `_` і не починатися з цифри. Кожна назва має бути унікальною, щонайбільше 16 назв.",
  "error.provider.customAgentUsagePromptInvalid":
    "Команда перевірки використання має займати один рядок завдовжки до 256 символів.",
  "error.provider.customAgentCommandInvalid":
    "Команда має бути повним шляхом, шляхом із ~/ або назвою команди без пробілів.",
  "error.provider.customAgentArgsInvalid":
    "Аргумент не може містити переносів рядка. Використовуй щонайбільше 32 аргументи.",
  "error.provider.customAgentWindowsScript":
    "Команда .cmd або .bat може містити в аргументах лише літери, цифри та символи - _ . , : = @ + / \\.",
  "error.provider.customAgentNotFound": "OpenBot не може знайти {command}. Введи повний шлях до команди.",
  "error.provider.customAgentCheckTimedOut": "Агент не відповів за 20 секунд.",
  "error.provider.customAgentCheckStopped": "Агент зупинився до відповіді.",
  "error.provider.customAgentProtocolVersion":
    "Агент використовує ACP версії {version}. OpenBot використовує версію 1.",
  "error.provider.customAgentCheckFailed": "Агент не відповів як агент ACP.",
  "error.provider.customAgentRemoveBusy":
    "Зачекай завершення активного кроку й черги перед видаленням цього власного агента.",
  "error.provider.customAgentNone": "Жодного власного агента не збережено.",
  "error.provider.customAgentsUnavailable":
    "Цей сервер не може змінювати своїх власних агентів. Онови OpenBot на ньому.",
  "error.provider.customAgentMissing": "Цей власний агент зараз не збережений. Обери іншу модель.",
  "error.provider.customAgentSignIn": "Увійди власною командою агента та спробуй ще раз.",
  "error.provider.customAgentsReadOnly":
    "Збережені власні агенти записані новішою версією OpenBot, або файл неможливо прочитати. Онови OpenBot, щоб змінити їх.",
  "error.provider.customAgentNoSecureStorage":
    "На цьому комп’ютері немає захищеного сховища, тому змінні середовища неможливо зберегти. Видали їх і спробуй ще раз.",
  "error.provider.customAgentNotSaved": "Цього власного агента не збережено. Онови список і спробуй ще раз.",
  "error.provider.customAgentWorkspaceOnly":
    "{reason}. Режим «Лише робочий простір» блокує це. Спробуй «Повний доступ».",
  "error.provider.customAgentModelsNotListed": "{agent} не надав список своїх моделей. {reason}",
  "error.provider.customAgentTooMany": "Можна зберегти щонайбільше {count} власних агентів.",
  "error.provider.customAgentEnvValueMissing": "Введи значення для {name}.",
  "error.provider.off": "{provider} вимкнено в OpenBot. Спочатку ввімкни його в налаштуваннях провайдера.",
  "error.provider.inUse": "Агент використовує {provider}. Зміни його модель перед вимкненням цього провайдера.",
  "error.provider.useBusy": "Зачекай завершення перевірки або входу провайдера, а потім спробуй ще раз.",
  "error.provider.useSettingsReadOnly":
    "Збережені налаштування провайдера неможливо прочитати. Онови OpenBot, перш ніж змінювати їх.",
  "error.provider.useChangeFailed": "OpenBot не зміг змінити налаштування провайдера.",
  "error.provider.accountsUnsupported": "{provider} може зберігати лише один обліковий запис.",
  "error.provider.accountPoolUnsupported":
    "{provider} не може ділити агентів між обліковими записами. Обери обліковий запис для кожного агента.",
  "error.provider.accountNeedsConnection": "Підключи {provider}, перш ніж додавати інший обліковий запис.",
  "error.provider.usageResetUnsupported": "{provider} не може скидати ліміти використання.",
  "error.provider.signOutUnsupported": "OpenBot не може відключити вхід у {provider}.",
  "error.provider.usageResetNotConnected":
    "Увійди в цей обліковий запис {provider} знову перед скиданням його використання.",
  "error.provider.accountLimit": "{provider} може зберігати щонайбільше {limit} облікових записів.",
  "error.provider.accountNotFound":
    "Цього облікового запису {provider} немає на цьому комп’ютері. Онови список і спробуй ще раз.",
  "error.provider.accountAlreadyAdded": "Цей обліковий запис {provider} уже підключено.",
  "error.provider.accountAlreadyAddedFromBrowser":
    "Google виконав вхід в обліковий запис {provider}, який уже підключено. Google використовує обліковий запис, у який виконано вхід у браузері. Щоб додати інший обліковий запис, обери «Додати обліковий запис за кодом», а потім вибери обліковий запис на сторінці Google.",
  "error.provider.accountDefault": "Перший обліковий запис {provider} не можна видалити.",
  "error.provider.accountUsesKey":
    "Цей обліковий запис {provider} використовує збережений API-ключ і не має входу. Зміни ключ у розділі «Налаштування сервера → Провайдери».",
  "error.provider.accountNeedsKey":
    "Облікові записи {provider}, додані після першого, використовують API-ключ. Онови OpenBot на цьому пристрої та спробуй ще раз.",
  "error.provider.accountKeyRefused": "{provider} не прийняв цей API-ключ. Перевір ключ і спробуй ще раз.",
  "error.provider.accountKeyUnreachable":
    "OpenBot не зміг зв’язатися з {provider} для перевірки API-ключа. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.provider.accountKeySignedOut":
    "{provider} більше не приймає API-ключ цього облікового запису. Надай обліковому запису новий ключ.",
  "error.provider.accountInUse": "Агент на цьому обліковому записі зараз працює. Спробуй знову, коли агент зупиниться.",
  "error.provider.accountsReadOnly":
    "Збережені облікові записи провайдера неможливо прочитати. Онови OpenBot, перш ніж змінювати їх.",
  "error.provider.accountSignedOut": "Із цього облікового запису {provider} виконано вихід. Увійди знову.",
  "error.provider.sessionSettingUnavailable": "Цей параметр недоступний у поточній сесії провайдера.",
  "error.provider.sessionSettingInvalid": "Це значення недоступне для цього параметра.",
  "error.provider.sessionSettingsBusy": "Зачекай завершення поточного кроку перед зміною параметра сесії.",
  "error.provider.sessionSettingsTimedOut": "Сесія агента не відповіла вчасно. Спробуй ще раз.",
  "error.provider.piOutdated":
    "Pi {version} застарів. Встанови Pi 1.1.0 або новішої версії для нативної підтримки RPC та MCP.",
  "error.provider.nativeMissing": "{provider} CLI не встановлено. Завантаж його в Налаштуваннях.",
  "error.provider.nativeNotStarted":
    "OpenBot знайшов встановлений тобою {provider}, але він не запустився. Онови або перевстанови {provider} і спробуй ще раз.",
  "error.provider.nativeManagedNotStarted":
    "{provider} не запустився на комп’ютері, де працює цей сервер. Перезапусти OpenBot на тому комп’ютері. Якщо проблема не зникне, обери Довідка > Повідомити про проблему.",
  "error.provider.nativeVersionUnreadable": "Не вдалося прочитати версію {provider} CLI.",
  "error.provider.piSessionBusy": "Зачекай завершення поточного кроку Pi.",
  "error.provider.acpSessionBusy": "{provider} усе ще завершує зупинений крок. Спробуй за мить.",
  "error.provider.acpSettingsConflict":
    "{provider} змінив цей чат, поки OpenBot застосовував його налаштування. Спробуй ще раз.",
  "error.provider.acpSessionStale":
    "{provider} не зміг завантажити останню версію цього чату. Надішли повідомлення знову.",
  "error.provider.acpModelNotOffered":
    "{provider} зараз не пропонує {model}. Обери іншу модель для цього агента та спробуй ще раз.",
  "error.provider.piStopped": "Pi не запущено. Підключи Pi та спробуй ще раз.",
  "error.provider.piStartTimeout":
    "{provider} запускався занадто довго. Перезапусти {provider}, щоб спробувати ще раз.",
  "error.provider.piSessionMissing": "Файл сесії Pi недоступний на цьому комп’ютері.",
  "error.provider.piResumeCancelled": "Pi скасував відновлення сесії. Спробуй ще раз.",
  "error.provider.piSessionIdentity": "Pi повернув іншу сесію. Збережену сесію не замінено.",
  "error.provider.piExtensionFailed":
    "Pi зупинився, бо не зміг завантажити розширення. Видали або онови це розширення й спробуй ще раз. {detail}",
  "error.provider.piThreadStopped":
    "Pi несподівано зупинився до завершення цього кроку. Надішли повідомлення, щоб продовжити.",
  "error.provider.piModelInvalid": "Обери модель Pi, що містить свого провайдера.",
  "error.provider.piToolInvalid": "Інструмент повернув некоректний результат.",
  "error.provider.piSignIn": "Виконай /login у Pi на хост-комп’ютері. Закрий Pi після завершення входу.",
  "error.provider.museBusy": "Сесія Muse зайнята.",
  "error.provider.museStopped": "Клієнт Muse не запущено.",
  "error.provider.museUnexpectedProvider": "Muse повернув неочікуваного провайдера моделей.",
  "error.provider.museNoActiveTurn": "У Muse немає активного кроку для скерування.",
  "error.provider.museInvalidProtocol": "Muse повернув некоректну відповідь протоколу.",
  "error.provider.museNotStarted": "Muse не запустився.",
  "error.provider.museNativeWindows": "Muse потребує нативного виконуваного файлу у Windows.",
  "error.provider.museStartTimeout": "Час ініціалізації Muse вичерпано.",
  "error.provider.museStartStopped": "Muse зупинився під час ініціалізації.",
  "error.provider.museProtocolVersion": "Непідтримувана версія протоколу Muse.",
  "error.provider.museHistoryRequired": "Muse має зберігати історію сесії.",
  "error.provider.museRequestUnsupported": "Непідтримуваний запит сервера Muse.",
  "error.provider.museConnectionFailed":
    "З’єднання з Muse не вдалося. Віднови діалог, щоб повернути його збережену історію.",
  "error.provider.museChatStopped": "Muse зупинився під час цієї відповіді. Надішли повідомлення знову.",
  "error.provider.museUnknownSession": "Невідома сесія Muse.",
  "error.provider.museInvalidToolResult": "Некоректний результат інструмента OpenBot.",
  "error.provider.museMcpRequired": "Muse має підтримувати сервери MCP сесії.",
  "error.provider.museSessionMismatch": "Muse повернув іншу сесію.",
  "error.provider.museCompactRejected": "Muse не прийняв стиснення.",
  "error.provider.museTurnMismatch": "Muse повернув інший крок.",
  "error.provider.museHistoryMismatch": "Історія Muse перетнула межі сесій.",
  "error.provider.museRecoveryFailed": "Muse не зміг відновити пропущені події.",
  "error.provider.museHistoryStalled": "Курсор історії Muse не просунувся.",
  "error.provider.museApprovalUnavailable": "Muse не запропонував такої відповіді на схвалення.",
  "error.provider.museHistoryOwner": "Історія Muse належить іншій сесії.",
  "error.provider.museHistoryMissing": "Muse не повернув історію сесії.",
  "error.provider.museEmptyInput": "Muse потребує тексту або зображення.",
  "error.provider.museMethodUnsupported": "Muse не підтримує {method}.",
  "error.provider.museTurnFailed": "Крок Muse завершився з помилкою.",
  "error.provider.museModelUnavailable":
    "Muse не може використовувати цю модель. Можливо, Muse недоступний у країні, де працює цей агент, або цей обліковий запис не має доступу до моделі. Обери іншу модель і спробуй ще раз.\n{detail}",
  "error.provider.museSavedKeyFailed":
    "Muse не зміг виконати цей запит. Muse використовує твій збережений Meta API-ключ, а не твій вхід. Заміни ключ або видали його в Налаштуваннях, щоб використовувати вхід.\n{detail}",
  "error.provider.museProfileUnsupported":
    "Muse не може генерувати профіль без доступу до зовнішніх інструментів. Використай іншого провайдера для генерації профілю, а потім обери Muse для агента.",
  "error.provider.museAuthUnverified":
    "Автентифікацію Muse не підтверджено. Підключи на хост-комп’ютері або встанови Meta API-ключ.",
  "error.provider.museSignIn": "Увійди в Muse на хост-комп’ютері, щоб продовжити.",
  "error.provider.inceptionSignIn": "Додай API-ключ Inception, щоб продовжити.",
  "error.provider.deepseekSignIn": "Додай API-ключ DeepSeek, щоб продовжити.",
  "error.provider.openrouterKeyLimit":
    "Цей запит перевищує ліміт витрат для збереженого API-ключа OpenRouter. Перевір ліміт на сторінці Keys в OpenRouter.",
  "error.provider.openrouterInFlightBudget":
    "Твої активні запити досягли тимчасового ліміту витрат OpenRouter. Зачекай мить і спробуй ще раз.",
  "error.provider.openrouterCreditLimit":
    "OpenRouter відхилив цей запит. В OpenRouter перевір ліміт API-ключа в розділі Keys та баланс у Credits. Також можеш спробувати дешевшу модель.",
  "error.provider.openrouterSignIn": "Додай API-ключ OpenRouter, щоб продовжити.",
  "error.provider.terminalLoginFailed":
    "Термінал для входу не вдалося відкрити. Відкрий CLI провайдера на цьому хості, увійди там, а потім онови провайдерів.",
  "error.provider.nativeArchiveInvalid": "Завантаження провайдера не містить дійсної інсталяції.",
  "error.provider.nativeChecksum": "Інсталяція провайдера не пройшла перевірку цілісності.",
  "error.provider.registryUnavailable": "Реєстр ACP недоступний. Спробуй ще раз.",
  "error.provider.registryInvalid": "Реєстр ACP повернув некоректні дані.",
  "error.provider.registryMissing": "Цього агента немає в реєстрі ACP.",
  "error.provider.registryBusy": "Для цього агента вже триває встановлення.",
  "error.provider.registryCancelled": "Встановлення агента скасовано.",
  "error.provider.registryPrerequisite": "Встанови {tool} на хості перед встановленням цього агента.",
  "error.provider.registryBindingChanged": "Власний агент змінився під час встановлення. Спробуй ще раз.",
  "error.provider.registryInstallFailed": "Встановлення агента не вдалося. Попереднє встановлення залишено без змін.",
  "error.provider.hermesInstallFailed":
    "Hermes Agent не встановився. Спробуй ще раз або скористайся посібником зі встановлення.",
  "error.provider.hermesNeedsGitCurl": "Hermes Agent потребує git і curl. Встанови їх і спробуй ще раз.",
  "error.provider.registryRemoveBusy":
    "Зачекай завершення встановлення агента й активної роботи ACP перед його видаленням.",
} as const satisfies PartialTranslation<typeof source>;
