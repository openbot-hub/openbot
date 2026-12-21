import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/sharedTable";

export const messages = {
  "sharedTable.title": "Таблиці",
  "sharedTable.description":
    "Дані, які агенти зберігають між задачами, із зазначенням агента, що створив набір записів",
  "sharedTable.close": "Закрити таблиці",
  "sharedTable.loading": "Завантаження таблиць…",
  "sharedTable.empty":
    "Таблиць ще немає. Агент створює таблицю сам, коли задачі потрібні записи між кроками, і нею може користуватися кожен агент.",
  "sharedTable.loadFailed": "Не вдалося завантажити таблиці.",
  "sharedTable.deleteFailed": "Не вдалося видалити таблицю.",
  "sharedTable.madeOutside": "Створено поза OpenBot · будь-який агент може видалити",
  "sharedTable.keptBy": "Веде {name}",
  "sharedTable.keptByDeleted": "Створено агентом, якого вже немає",
  "sharedTable.deleteName": "Видалити {name}",
  "sharedTable.confirmDelete": "Видалити для всіх агентів? Відновити записи неможливо.",
  "sharedTable.notCounted": "не підраховано",
  "sharedTable.records": {
    one: "{count} запис",
    few: "{count} записи",
    many: "{count} записів",
    other: "{count} запису",
  },
} as const satisfies PartialTranslation<typeof source>;
