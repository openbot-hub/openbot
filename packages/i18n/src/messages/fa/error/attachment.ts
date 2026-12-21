import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/attachment";

export const messages = {
  "error.attachment.notFound": "پیوست یافت نشد.",
  "error.attachment.fileTooLarge": "یک فایل از حداکثر 100 مگابایت بیشتر است.",
  "error.attachment.namedFileTooLarge": "{name} بزرگتر از حد مجاز 100 مگابایت است.",
  "error.attachment.emptyFile":
    "{name} خالی است یا OpenBot نمی‌تواند آن را بخواند. فایل را دوباره ذخیره کنید، سپس دوباره آن را پیوست کنید.",
  "error.attachment.totalTooLarge": "ضمیمه‌ها از حداکثر 250 مگابایت بیشتر است.",
  "error.attachment.unavailable": "این فایل دیگر در دسترس نیست.",
  "error.attachment.noApp":
    "هیچ برنامه‌ای در این رایانه این فایل را باز نکرده است. آن را دانلود کنید، سپس آن را از مدیر فایل خود باز کنید.",
  "error.attachment.tooMany": "حداکثر فایل‌های {limit} را انتخاب کنید.",
  "error.attachment.mediaUnsupported":
    "این سرور از پیوست‌های MP3 یا MOV پشتیبانی نمی‌کند. OpenBot را در هاست به‌روز کنید و دوباره امتحان کنید.",
  "error.attachment.emlUnsupported":
    "این سرور از پیوست‌های EML پشتیبانی نمی‌کند. OpenBot را در هاست به‌روز کنید و دوباره امتحان کنید.",
  "error.attachment.zipUnsupported":
    "این سرور از پیوست‌های ZIP پشتیبانی نمی‌کند. OpenBot را در هاست به‌روز کنید و دوباره امتحان کنید.",
  "error.attachment.mp4Unsupported":
    "این سرور از پیوست‌های MP4 پشتیبانی نمی‌کند. OpenBot را در هاست به‌روز کنید و دوباره امتحان کنید.",
  "error.attachment.svgUnsupported":
    "این سرور از پیوست‌های SVG پشتیبانی نمی‌کند. OpenBot را در هاست به‌روز کنید و دوباره امتحان کنید.",
  "error.attachment.previewTooLarge": "حجم فایل از 100 مگابایت بیشتر است.",
} as const satisfies PartialTranslation<typeof source>;
