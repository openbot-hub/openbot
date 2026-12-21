import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/marketplace";

export const messages = {
  "error.marketplace.timezoneInvalid": "Локальний часовий пояс некоректний.",
  "error.marketplace.installedAgentMissing": "Встановленого агента більше немає.",
  "error.marketplace.differentListing": "Цього локального агента встановлено з іншого запису маркетплейсу.",
  "error.marketplace.marketplaceAvatarInvalid": "Аватар агента в маркетплейсі некоректний.",
  "error.marketplace.shareCardInvalid": "Картка поширення некоректна.",
  "error.marketplace.cannotPublish": "Цього агента не можна опублікувати.",
  "error.marketplace.templateName": {
    one: "Дай цьому агенту назву завдовжки від 1 до {count} символу.",
    few: "Дай цьому агенту назву завдовжки від 1 до {count} символів.",
    many: "Дай цьому агенту назву завдовжки від 1 до {count} символів.",
    other: "Дай цьому агенту назву завдовжки від 1 до {count} символів.",
  },
  "error.marketplace.templateRole": {
    one: "Опис ролі довший за {count} символ. Скороти його.",
    few: "Опис ролі довший за {count} символи. Скороти його.",
    many: "Опис ролі довший за {count} символів. Скороти його.",
    other: "Опис ролі довший за {count} символів. Скороти його.",
  },
  "error.marketplace.templateNoInstructions": "Додай інструкції цьому агенту перед публікацією.",
  "error.marketplace.templateInstructions": {
    one: "Інструкції довші за {count} символ. Скороти їх.",
    few: "Інструкції довші за {count} символи. Скороти їх.",
    many: "Інструкції довші за {count} символів. Скороти їх.",
    other: "Інструкції довші за {count} символів. Скороти їх.",
  },
  "error.marketplace.templateAvatar": "Аватар цього агента некоректний. Обери його знову в налаштуваннях агента.",
  "error.marketplace.templateSkills": {
    one: "Агент може опублікувати щонайбільше {count} навичку. Видали зайві.",
    few: "Агент може опублікувати щонайбільше {count} навички. Видали зайві.",
    many: "Агент може опублікувати щонайбільше {count} навичок. Видали зайві.",
    other: "Агент може опублікувати щонайбільше {count} навичок. Видали зайві.",
  },
  "error.marketplace.templateLocalSkills": {
    one: "Агент може опублікувати щонайбільше {count} локальну навичку. Видали зайві.",
    few: "Агент може опублікувати щонайбільше {count} локальні навички. Видали зайві.",
    many: "Агент може опублікувати щонайбільше {count} локальних навичок. Видали зайві.",
    other: "Агент може опублікувати щонайбільше {count} локальних навичок. Видали зайві.",
  },
  "error.marketplace.templateSkill": "Навичку «{name}» не можна опублікувати. Перевір її назву та файл SKILL.md.",
  "error.marketplace.templateRoutines": {
    one: "Агент може опублікувати щонайбільше {count} автозадачу. Видали зайві.",
    few: "Агент може опублікувати щонайбільше {count} автозадачі. Видали зайві.",
    many: "Агент може опублікувати щонайбільше {count} автозадач. Видали зайві.",
    other: "Агент може опублікувати щонайбільше {count} автозадач. Видали зайві.",
  },
  "error.marketplace.templateRoutine": {
    one: "Автозадачі «{name}» потрібна назва до {count} символу та інструкція.",
    few: "Автозадачі «{name}» потрібна назва до {count} символів та інструкція.",
    many: "Автозадачі «{name}» потрібна назва до {count} символів та інструкція.",
    other: "Автозадачі «{name}» потрібна назва до {count} символів та інструкція.",
  },
  "error.marketplace.templateRoutineNoName": "без назви",
  "error.marketplace.templateTooLarge":
    "Цей агент завеликий для публікації. Скороти його інструкції, навички або автозадачі.",
  "error.marketplace.linkInvalid": "Посилання на агента некоректне.",
  "error.marketplace.changedSinceOpened":
    "Цей агент змінився після відкриття. Відкрий посилання знову, щоб переглянути нову версію.",
  "error.marketplace.avatarInvalid": "Аватар агента некоректний.",
  "error.marketplace.secretInName": "Прибери секрет або електронну адресу з назви перед публікацією.",
  "error.marketplace.secretInTitle": "Прибери секрет або електронну адресу із заголовка перед публікацією.",
  "error.marketplace.secretInInstructions": "Прибери секрет або електронну адресу з інструкцій перед публікацією.",
  "error.marketplace.secretInRoutine": "Прибери секрет або електронну адресу з автозадачі «{name}» перед публікацією.",
  "error.marketplace.secretInSkill": "Прибери секрет або електронну адресу з навички «{name}» перед публікацією.",
  "error.marketplace.savedSecretInName":
    "Слово в назві є паролем чи іншим секретом, який зберігає OpenBot, або містить його. Зміни це слово чи секрет і опублікуй знову.",
  "error.marketplace.savedSecretInTitle":
    "Слово в заголовку є паролем чи іншим секретом, який зберігає OpenBot, або містить його. Зміни це слово чи секрет і опублікуй знову.",
  "error.marketplace.savedSecretInInstructions":
    "Слово в інструкціях є паролем чи іншим секретом, який зберігає OpenBot, або містить його. Зміни це слово чи секрет і опублікуй знову.",
  "error.marketplace.savedSecretInRoutine":
    "Слово в автозадачі «{name}» є паролем чи іншим секретом, який зберігає OpenBot, або містить його. Зміни це слово чи секрет і опублікуй знову.",
  "error.marketplace.savedSecretInSkill":
    "Слово в навичці «{name}» є паролем чи іншим секретом, який зберігає OpenBot, або містить його. Зміни це слово чи секрет і опублікуй знову.",
  "error.marketplace.catalogLoadFailed": "Не вдалося завантажити маркетплейс. Спробуй ще раз.",
  "error.marketplace.templateUnreadable": "Не вдалося прочитати цього спільного агента. Можливо, власник видалив його.",
} as const satisfies PartialTranslation<typeof source>;
