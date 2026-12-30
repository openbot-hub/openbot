import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/attachment";

export const messages = {
  "attachment.openFile": "باز کردن فایل",
  "attachment.preview": "پیش‌نمایش {name}",
  "attachment.notFound": "فایل پیدا نشد",
  "attachment.download": "دانلود {name}",
  "attachment.downloadProgress": "{received} از {total}",
  "attachment.stopDownload": "توقف دانلود {name}، {percent}%",
  "attachment.downloadFailed": "دانلود ناموفق بود",
  "attachment.retryDownload": "تلاش دوباره برای دانلود {name}",
  "attachment.open": "باز کردن {name}",
  "attachment.loadMedia": "پخش {name}",
  "attachment.previewUnavailable": "پیش‌نمایش در دسترس نیست.",
  "attachment.error.preview": "پیش‌نمایش {name} ناموفق بود. دوباره تلاش کنید.",
  "attachment.error.download": "دانلود پیوست‌ها ناموفق بود. دوباره تلاش کنید.",
  "attachment.error.open": "باز کردن یا ذخیره این پیوست ناموفق بود. دوباره تلاش کنید.",
  "attachment.error.openFile": "باز کردن این فایل ناموفق بود. دوباره تلاش کنید.",
  "attachment.error.fileFallback": "فایل",
  "attachment.error.fileNotFound": "«{name}» در این مسیر پیدا نشد. ممکن است جابه‌جا یا حذف شده باشد.",
  "attachment.error.linkBesideOriginal":
    "این لینک نسبت به فایل اصلی است و پیوست پوشه آن را نگه نمی‌دارد. از عامل بخواهید فایل لینک‌شده را هم ارسال کند، یا فایل اصلی را از پوشه عامل باز کنید.",
  "attachment.error.previewFile": "پیش‌نمایش «{name}» ناموفق بود. دوباره تلاش کنید.",
} as const satisfies PartialTranslation<typeof source>;
