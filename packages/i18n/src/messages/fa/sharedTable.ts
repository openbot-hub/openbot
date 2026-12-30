import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/sharedTable";

export const messages = {
  "sharedTable.title": "جدول‌ها",
  "sharedTable.description":
    "داده‌هایی که عامل‌ها بین کارها نگه می‌دارند، همراه با عاملی که هر مجموعه رکورد را ایجاد کرده است",
  "sharedTable.close": "بستن جدول‌ها",
  "sharedTable.loading": "در حال بارگذاری جدول‌ها…",
  "sharedTable.empty":
    "هنوز جدولی وجود ندارد. وقتی کاری بین نوبت‌ها به نگهداری رکورد نیاز داشته باشد، عامل خودش یک جدول می‌سازد و همه عامل‌ها می‌توانند از آن استفاده کنند.",
  "sharedTable.loadFailed": "بارگذاری جدول‌ها ناموفق بود.",
  "sharedTable.deleteFailed": "حذف این مورد ناموفق بود.",
  "sharedTable.madeOutside": "ساخته‌شده خارج از OpenBot · هر عاملی می‌تواند آن را حذف کند",
  "sharedTable.keptBy": "نگهداری‌شده توسط {name}",
  "sharedTable.keptByDeleted": "نگهداری‌شده توسط عاملی که دیگر وجود ندارد",
  "sharedTable.deleteName": "حذف {name}",
  "sharedTable.confirmDelete": "آیا این مورد برای همه عامل‌ها حذف شود؟ رکوردها قابل بازیابی نیستند.",
  "sharedTable.notCounted": "شمارش‌نشده",
  "sharedTable.records": {
    one: "{count} رکورد",
    other: "{count} رکورد",
  },
  "sharedTable.openName": "باز کردن {name}",
  "sharedTable.search": "جستجوی رکوردها",
  "sharedTable.loadingRecords": "در حال بارگذاری رکوردها…",
  "sharedTable.readFailed": "بارگذاری رکوردها ناموفق بود.",
  "sharedTable.noRecords": "این جدول هنوز رکوردی ندارد.",
  "sharedTable.noMatch": "هیچ رکوردی مطابقت ندارد.",
  "sharedTable.record": "رکورد",
  "sharedTable.previousRecord": "رکورد قبلی",
  "sharedTable.nextRecord": "رکورد بعدی",
  "sharedTable.closeRecord": "بستن رکورد",
  "sharedTable.emptyValue": "خالی",
} as const satisfies PartialTranslation<typeof source>;
