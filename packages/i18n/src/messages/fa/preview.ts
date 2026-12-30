import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/preview";

export const messages = {
  "preview.panel.label": "پیش‌نمایش فایل",
  "preview.panel.resize": "تغییر اندازه پیش‌نمایش فایل",
  "preview.panel.copy": "کپی متن فایل",
  "preview.panel.openExternally": "باز کردن فایل در برنامه خارجی",
  "preview.panel.download": "دانلود فایل",
  "preview.panel.reveal": "نمایش فایل در پوشه",
  "preview.panel.transfer.title": "در حال دانلود از سرور",
  "preview.panel.transfer.speed": "{size}/s",
  "preview.panel.transfer.timeLeft": "{time} باقی مانده",
  "preview.panel.close": "بستن پیش‌نمایش فایل",
  "preview.panel.back": "بازگشت",
  "preview.panel.rawMarkdown": "نمایش منبع Markdown",
  "preview.panel.rawHtml": "نمایش منبع HTML",
  "preview.panel.wrapLines": "شکستن خطوط طولانی",
  "preview.folder.empty": "این پوشه خالی است.",
  "preview.folder.truncated": "فقط {limit} مورد اول نمایش داده می‌شود.",
  "preview.truncated": "پیش‌نمایش پس از {limit} نویسه کوتاه شد.",
  "preview.unavailable": "پیش‌نمایش در دسترس نیست.",
  "preview.unsupported.title": "پیش‌نمایش در دسترس نیست",
  "preview.unsupported.description": "این نوع فایل را می‌توانید در برنامه پیش‌فرض آن باز کنید.",
  "preview.unsupported.openExternally": "باز کردن در برنامه خارجی",
  "preview.tooLarge.title": "حجم فایل برای پیش‌نمایش بیش از حد زیاد است",
  "preview.tooLarge.description":
    "پیش‌نمایش تا سقف 100 MB پشتیبانی می‌شود. می‌توانید این فایل را در برنامه پیش‌فرض آن باز کنید.",
  "preview.spreadsheet.readFailed": "خواندن این صفحه‌گسترده انجام نشد.",
  "preview.spreadsheet.tooLarge":
    "این صفحه‌گسترده برای پیش‌نمایش بیش از حد بزرگ است. برای مشاهده کامل آن، فایل را باز یا دانلود کنید.",
  "preview.spreadsheet.truncated": "پیش‌نمایش به {rows} ردیف و {columns} ستون اول محدود شده است.",
  "preview.spreadsheet.editCell": "ویرایش سلول {cell}",
  "preview.spreadsheet.readCellFailed": "خواندن این سلول انجام نشد.",
  "preview.spreadsheet.saveCellFailed": "ذخیره این سلول انجام نشد.",
  "preview.document.readFailed": "خواندن این سند انجام نشد.",
  "preview.document.empty": "این سند متنی برای نمایش ندارد.",
  "preview.document.truncated": "پیش‌نمایش به بخش اول سند محدود شده است.",
} as const satisfies PartialTranslation<typeof source>;
