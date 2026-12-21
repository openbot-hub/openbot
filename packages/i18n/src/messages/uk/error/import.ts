import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/import";

export const messages = {
  "error.import.manifestNotJson": "{manifest} не є коректним JSON.",
  "error.import.notAgentExport": "{manifest} не є експортом агента OpenBot.",
  "error.import.newerExportSkill": "Цей експорт створено новішою навичкою експорту. Онови OpenBot і спробуй ще раз.",
  "error.import.noAgents": "Експорт не містить агентів.",
  "error.import.tooManyAgents": "Експорт містить понад {limit} агентів.",
  "error.import.tooManyChannels": "Експорт містить понад {limit} каналів.",
  "error.import.channelSkipped": "{name}: канал пропущено, бо жоден із його агентів не входить до експорту.",
  "error.import.membersLeftOut": "{name}: учасників, які не є агентами в цьому експорті, пропущено.",
  "error.import.leadNotMember": "{name}: керівник не є учасником, тому канал не має керівника.",
  "error.import.routineLimit": "{name}: імпортовано лише перші {limit} автозадач.",
  "error.import.routineInvalid": "{name}: автозадачу «{routine}» пропущено, бо її назва, текст або розклад некоректні.",
  "error.import.memoriesSkipped":
    "{name}: {skipped} спогадів пропущено, бо вони порожні або довші за {limit} символів.",
  "error.import.memoryLimit": "{name}: імпортовано лише перші {limit} спогадів.",
  "error.import.manifestMissing": "Експорт має містити {manifest}.",
  "error.import.skillFolderMissing": "{name}: папка навички {skill} не містить SKILL.md.",
  "error.import.avatarSkipped": "{name}: аватар пропущено, бо це не PNG, JPEG або WebP розміром до 512 КБ.",
  "error.import.exportClosed": "Експорт більше не відкритий. Обери його знову.",
  "error.import.agentNotInExport": "У виборі вказано агента, якого немає в експорті.",
  "error.import.channelNotInExport": "У виборі вказано канал, якого немає в експорті.",
  "error.import.serverAgentLimit": "На сервері може бути щонайбільше {limit} агентів.",
  "error.import.exportChanged": "Експорт змінився після перевірки. Обери його знову.",
  "error.import.noMembersImported": "Жодного з його агентів не імпортовано.",
  "error.import.leadNotImported": "{name}: його керівника не імпортовано, тому він без керівника.",
  "error.import.routineSkipped": "{name}: автозадачу «{routine}» пропущено. {reason}",
  "error.import.fileRenamed": "{name}: файл {file} уже існує, тому цю копію збережено як {saved}.",
  "error.import.fileSkipped": "{name}: файл {file} пропущено. {reason}",
  "error.import.chooseZip": "Обери файл .zip.",
  "error.import.unsafeFile": "Експорт містить небезпечний файл: {name}",
  "error.import.tooManyFiles": "Експорт має містити не більше ніж {limit} файлів.",
  "error.import.diskSpace":
    "{name}: його файли потребують {size} ГБ вільного місця на диску, а доступно {free} ГБ. Звільни місце й імпортуй агента знову.",
  "error.import.remoteExpandedTooLarge": "Після розпакування експорт має бути меншим за 500 МБ і {limit} файлів.",
  "error.import.zipInvalid":
    "Обраний файл не є коректним .zip. Якщо Grok Bot досі його зберігає, зачекай і обери його знову.",
  "error.import.entryDamaged": "Файл в експорті пошкоджено.",
  "error.import.foldersSkipped":
    "{number} файлів у папках .git та node_modules пропущено. Інструмент може створити їх знову.",
  "error.import.empty": "Експорт порожній.",
  "error.import.remoteZipTooLarge": "Для імпорту на підключений сервер експорт має бути файлом .zip до 100 МБ.",
  "error.import.hostBusy": "Сервер зараз читає інші експорти. Спробуй за кілька хвилин.",
  "error.import.uploadDiskSpace":
    "Експорт потребує {size} ГБ вільного місця на сервері, а доступно {free} ГБ. Звільни місце на сервері та обери експорт знову.",
  "error.import.remoteZipTooLargeOldHost":
    "Цей сервер приймає експорт до 100 МБ. Онови OpenBot на сервері, щоб імпортувати більший експорт.",
  "error.import.skillKept":
    "{name}: сервер уже має навичку «{skill}», тому агент використовує її. Попроси адміністратора оновити її.",
  "error.import.skillRenamed":
    "{name}: назва навички «{skill}» занадто схожа на назву іншої навички, тому її збережено як «{renamed}».",
  "error.import.hermesNoProfiles":
    "У цій папці немає профілів Hermes. Обери папку Hermes, що містить config.yaml або SOUL.md.",
  "error.import.hermesClosed": "Профілі Hermes більше не відкриті. Прочитай їх знову.",
  "error.import.hermesProfileMissing": "У виборі вказано профіль Hermes, який не було прочитано.",
  "error.import.hermesSoulLong":
    "{name}: файл SOUL.md довший за {limit} символів, тому інструкції зберігають лише його початок. Повний файл міститься в imported/hermes/SOUL.md.",
  "error.import.hermesSkillSkipped": "{name}: навичку «{skill}» пропущено. {reason}",
  "error.import.hermesSkillCodeAdded":
    "Вона містить код, якого не було під час читання профілів. Прочитай їх знову, щоб дозволити її.",
  "error.import.hermesLinkNotSaved":
    "{name}: OpenBot не зміг зберегти, з якого профілю походить цей агент, тому наступний імпорт додасть його як нового агента.",
  "error.import.transferRemoteTooLarge":
    "Файл перенесення для підключеного сервера має бути меншим за 100 МБ. Вимкни файли робочого простору або експортуй менше агентів.",
  "error.import.transferNotFile": "Цей файл не є файлом перенесення OpenBot.",
  "error.import.transferNewer": "Цей файл створено новішою версією OpenBot. Онови OpenBot і спробуй ще раз.",
  "error.import.transferEmpty": "Файл не містить ні агентів, ні налаштувань.",
  "error.import.transferTooLarge":
    "Файл перенесення має бути меншим за 2 ГБ і 50 000 файлів. Вимкни файли робочого простору або експортуй менше агентів.",
  "error.import.transferOverLimit":
    "Файл перенесення має бути меншим за 64 ГБ і 500 000 файлів. Вимкни файли робочого простору або експортуй менше агентів.",
  "error.import.transferHostUpdate":
    "Цей сервер приймає файли перенесення до 2 ГБ і 50 000 файлів. Онови сервер, щоб надіслати більший файл.",
  "error.import.transferAgentInvalid": "Агент {number} у файлі некоректний, тому його пропущено.",
  "error.import.transferSettingsInvalid": "Налаштування програми у файлі некоректні, тому їх не імпортовано.",
  "error.import.transferModelMissing":
    "{name}: модель «{model}» тут ще недоступна, тому агент використовує типову модель. Обери модель знову, коли її провайдер буде готовий.",
  "error.import.transferAgentSettingSkipped": "{name}: параметр агента не застосовано. {reason}",
  "error.import.transferChannelInstructionsCut":
    "{name}: у файлі лише перші {limit} символів інструкцій каналу, бо новий канал може містити {limit}.",
  "error.import.transferSettingSkipped": "{name} не імпортовано. {reason}",
  "error.import.transferRunsSkipped": "{name}: історію запусків автозадачі «{routine}» не імпортовано.",
  "error.import.transferSharedSkillsSkipped": "Спільні навички не вдалося прочитати, тому їх немає у файлі.",
  "error.import.transferSharedSkillsNotAdded": "Спільні навички з файлу не вдалося додати на цей сервер.",
  "error.import.transferMemberPreferencesSkipped": {
    one: "Не вдалося зберегти вибір {count} учасника.",
    few: "Не вдалося зберегти вибір {count} учасників.",
    many: "Не вдалося зберегти вибір {count} учасників.",
    other: "Не вдалося зберегти вибір {count} учасників.",
  },
  "error.import.transferSharedSkillExists": "Спільна навичка з такою назвою та іншими файлами вже є на цьому сервері.",
  "error.import.transferServerPreferencesSkipped": {
    one: "{count} параметр сервера у файлі недійсний тут, тому його не імпортовано.",
    few: "{count} параметри сервера у файлі недійсні тут, тому їх не імпортовано.",
    many: "{count} параметрів сервера у файлі недійсні тут, тому їх не імпортовано.",
    other: "{count} параметрів сервера у файлі недійсні тут, тому їх не імпортовано.",
  },
  "error.import.transferRoutineFlowSkipped": "Під час імпорту пропущено потік автозадачі. {reason}",
  "error.import.transferCustomAgentCommand":
    "{name}: власних агентів не імпортовано, бо вони запускають команду. Перевір команду «{command}» і додай агента знову в Налаштуваннях.",
  "error.import.transferSkillLimit":
    "{name}: у файлі лише перші {limit} із {total} його навичок, бо агент може мати {limit} навичок.",
  "error.import.transferFilesGone": "{number} файлів було видалено під час експорту, тому їх немає у файлі.",
  "error.import.transferProviderKey": "{name}: введи його API-ключ знову в Налаштуваннях.",
  "error.import.transferAgentEnv": "{name}: введи значення {names} знову в Налаштуваннях.",
  "error.import.transferMcpValues":
    "{name}: сервер MCP додано вимкненим. Перевір його команду, введи його значення та повну адресу знову й увімкни в розділі «Маркетплейс, Програми».",
  "error.import.transferMcpSignIn":
    "{name}: програму додано вимкненою. Підключи її знову та ввімкни в розділі «Маркетплейс, Програми».",
  "error.import.transferValuesCleared":
    "{name}: значення, що можуть містити секрет, видалено з його аргументів або адреси. Введи їх знову в Налаштуваннях.",
  "error.import.transferSharedKept": "{number} файлів у спільній папці Shared уже є тут, тому їх залишено без змін.",
  "error.import.transferPartSkipped":
    "Деякі частини файлу не вдалося імпортувати. Інші частини вже на цьому сервері, тому не імпортуй файл знову.",
  "error.import.transferChannelInvalid": "Канал {number} у файлі некоректний, тому його пропущено.",
  "error.import.transferChannelLimit": "У файлі лише перші {limit} каналів.",
  "error.import.transferWorkflowInvalid": "Процес (workflow) у файлі некоректний, тому його пропущено.",
  "error.import.transferRoutineWebhook":
    "{name}: автозадача «{routine}» має нову адресу вебхука. Відкрий її, створи новий секрет і передай обидва відправнику.",
  "error.import.transferWorkflowWebhook":
    "{name}: процес потребує нової адреси вебхука. Відкрий його, створи адресу знову та передай її відправнику.",
  "error.import.transferWorkflowConnection":
    "{name}: обери підключення Slack, Discord або Telegram для процесу знову після підключення тут.",
  "error.import.transferWorkflowNewer":
    "{name}: деякі кроки потребують новішої версії OpenBot. Їх збережено як заблоковані нотатки.",
  "error.import.transferWorkflowNewerSettings":
    "{name}: деякі налаштування потребують новішої версії OpenBot. Відкрий процес і перевір його кроки.",
  "error.import.transferWorkflowPaused": "Імпортовані процеси призупинено. Перевір кожен процес, а потім віднови його.",
  "error.import.transferHistorySkipped": "{name}: історія чату у файлі некоректна, тому її не імпортовано.",
  "error.import.transferChatsSkipped": {
    one: "{name}: {count} чат не імпортовано.",
    few: "{name}: {count} чати не імпортовано.",
    many: "{name}: {count} чатів не імпортовано.",
    other: "{name}: {count} чатів не імпортовано.",
  },
  "error.import.transferLocalScripts":
    "{name}: для цього агента було ввімкнено «Локальні скрипти». Увімкни їх знову в його налаштуваннях, якщо довіряєш файлу.",
  "error.import.transferAgentNewChats":
    "{name}: для цього агента було ввімкнено «Агент починає нові чати». Увімкни це знову в його налаштуваннях, якщо довіряєш файлу.",
  "error.import.transferAlwaysAllow":
    "{name}: на іншому комп’ютері цьому агенту було надано постійний дозвіл. Тут він запитуватиме дозвіл спочатку, доки ти не дозволиш знову.",
  "error.import.transferFolders":
    "{name}: він використовував {number} папок поза своїм робочим простором. Додай їх знову в його налаштуваннях, у розділі «Папки».",
  "error.import.transferPartsClosed": "Передачу із сервером зупинено. Спробуй ще раз.",
  "error.import.transferPartInvalid": "Частина файлу перенесення надійшла некоректно. Спробуй ще раз.",
  "error.import.transferStepFailed": "Цей сервер не зберіг це.",
  "error.import.transferNoSpace": "На сервері недостатньо вільного місця на диску для цього файлу перенесення.",
} as const satisfies PartialTranslation<typeof source>;
