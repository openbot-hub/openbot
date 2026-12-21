import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/attachment";

export const messages = {
  "attachment.openFile": "باز کردن فایل",
  "attachment.preview": "پیش نمایش {name}",
  "attachment.notFound": "فایل پیدا نشد",
  "attachment.download": "دانلود {name}",
  "attachment.downloadProgress": "{received} از {total}",
  "attachment.stopDownload": "توقف دانلود {name} , {percent} %",
  "attachment.downloadFailed": "دانلود انجام نشد",
  "attachment.retryDownload": "دانلود {name} را دوباره امتحان کنید",
  "attachment.open": "باز کردن {name}",
  "attachment.loadMedia": "پخش {name}",
  "attachment.previewUnavailable": "پیش نمایش در دسترس نیست.",
  "attachment.error.preview": "پیش نمایش {name} امکان پذیر نیست. دوباره امتحان کنید.",
  "attachment.error.download": "نمی توان پیوست‌ها را دانلود کرد. دوباره امتحان کنید.",
  "attachment.error.open": "این پیوست باز یا ذخیره نشد. دوباره امتحان کنید.",
  "attachment.error.openFile": "این فایل باز نشد. دوباره امتحان کنید.",
  "attachment.error.fileFallback": "فایل",
  "attachment.error.fileNotFound": '"{name}" در این مسیر یافت نشد. ممکن است منتقل یا حذف شده باشد.',
  "attachment.error.linkBesideOriginal":
    "این پیوند نسبت به فایل اصلی است و یک پیوست پوشه خود را حفظ نمی‌کند. از عامل بخواهید فایل پیوند داده شده را نیز ارسال کند یا فایل اصلی را از پوشه عامل باز کنید.",
  "attachment.error.previewFile": 'پیش نمایش "{name}" امکان پذیر نیست. دوباره امتحان کنید.',
} as const satisfies PartialTranslation<typeof source>;
