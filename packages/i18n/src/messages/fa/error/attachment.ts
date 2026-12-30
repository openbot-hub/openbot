import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/attachment";

export const messages = {
  "error.attachment.notFound": "پیوست پیدا نشد.",
  "error.attachment.fileTooLarge": "حجم یک فایل از سقف 100 MB بیشتر است.",
  "error.attachment.namedFileTooLarge": "حجم {name} از سقف 100 MB بیشتر است.",
  "error.attachment.emptyFile":
    "فایل {name} خالی است یا OpenBot نمی‌تواند آن را بخواند. فایل را دوباره ذخیره و پیوست کنید.",
  "error.attachment.totalTooLarge": "مجموع حجم پیوست‌ها از سقف 250 MB بیشتر است.",
  "error.attachment.unavailable": "این فایل دیگر در دسترس نیست.",
  "error.attachment.noApp":
    "هیچ برنامه‌ای روی این رایانه این فایل را باز نکرد. آن را دانلود کنید و از طریق مدیریت فایل باز کنید.",
  "error.attachment.downloadsUnavailable":
    "OpenBot نمی‌تواند پوشه Downloads شما را پیدا کند یا بسازد. پوشه را بررسی کنید و دوباره تلاش کنید.",
  "error.attachment.tooMany": "حداکثر {limit} فایل انتخاب کنید.",
  "error.attachment.mediaUnsupported":
    "این سرور از پیوست‌های MP3 یا MOV پشتیبانی نمی‌کند. OpenBot را روی میزبان به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.attachment.emlUnsupported":
    "این سرور از پیوست‌های EML پشتیبانی نمی‌کند. OpenBot را روی میزبان به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.attachment.zipUnsupported":
    "این سرور از پیوست‌های ZIP پشتیبانی نمی‌کند. OpenBot را روی میزبان به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.attachment.mp4Unsupported":
    "این سرور از پیوست‌های MP4 پشتیبانی نمی‌کند. OpenBot را روی میزبان به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.attachment.svgUnsupported":
    "این سرور از پیوست‌های SVG پشتیبانی نمی‌کند. OpenBot را روی میزبان به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.attachment.previewTooLarge": "حجم فایل از سقف 100 MB بیشتر است.",
} as const satisfies PartialTranslation<typeof source>;
