import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/sharedTable";

export const messages = {
  "sharedTable.title": "جدول‌ها",
  "sharedTable.description":
    "آنچه را که عوامل بین کارها حفظ می کنند، با عاملی که هر مجموعه از رکوردها را شروع کرده است",
  "sharedTable.close": "جداول را ببندید",
  "sharedTable.loading": "در حال بارگیری جداول…",
  "sharedTable.empty":
    "هنوز جدولی وجود ندارد. زمانی که یک کار به رکوردهای بین نوبت نیاز دارد، یک عامل خودش را می سازد و هر عاملی می تواند از آن استفاده کند.",
  "sharedTable.loadFailed": "جداول بارگیری نشد.",
  "sharedTable.deleteFailed": "نمی توان این را حذف کرد.",
  "sharedTable.madeOutside": "ساخته شده خارج از OpenBot · هر عاملی می تواند آن را حذف کند",
  "sharedTable.keptBy": "نگهداری شده توسط {name}",
  "sharedTable.keptByDeleted": "توسط عامل ای که دیگر وجود ندارد نگهداری می شود",
  "sharedTable.deleteName": "{name} را حذف کنید",
  "sharedTable.confirmDelete": "این برای هر عامل حذف شود؟ سوابق قابل بازیابی نیستند.",
  "sharedTable.notCounted": "حساب نشده",
  "sharedTable.records": { one: "رکورد {count}", other: "رکوردهای {count}" },
} as const satisfies PartialTranslation<typeof source>;
