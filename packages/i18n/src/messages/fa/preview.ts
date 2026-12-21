import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/preview";

export const messages = {
  "preview.panel.label": "پیش نمایش فایل",
  "preview.panel.resize": "تغییر اندازه پیش نمایش فایل",
  "preview.panel.copy": "متن فایل را کپی کنید",
  "preview.panel.openExternally": "فایل را به صورت خارجی باز کنید",
  "preview.panel.download": "دانلود فایل",
  "preview.panel.reveal": "نمایش فایل در Finder",
  "preview.panel.transfer.title": "دانلود از سرور",
  "preview.panel.transfer.speed": "{size} /s",
  "preview.panel.transfer.timeLeft": "{time} سمت چپ",
  "preview.panel.close": "بستن پیش نمایش فایل",
  "preview.panel.back": "بازگشت",
  "preview.panel.rawMarkdown": "نشان دادن منبع Markdown",
  "preview.panel.rawHtml": "نمایش منبع HTML",
  "preview.panel.wrapLines": "شکستن خط‌های بلند",
  "preview.folder.empty": "این پوشه خالی است",
  "preview.folder.truncated": "فقط اولین موارد {limit} نشان داده شده است.",
  "preview.truncated": "پیش‌نمایش پس از نویسه‌های {limit} کوتاه شده است.",
  "preview.unavailable": "پیش نمایش در دسترس نیست.",
  "preview.unsupported.title": "پیش نمایش در دسترس نیست",
  "preview.unsupported.description": "این نوع فایل را می توان در برنامه پیش‌فرض آن باز کرد.",
  "preview.unsupported.openExternally": "به صورت خارجی باز کنید",
  "preview.tooLarge.title": "فایل برای پیش نمایش خیلی بزرگ است",
  "preview.tooLarge.description":
    "پیش نمایش‌ها در 100 مگابایت متوقف می شوند. می توانید این فایل را در برنامه پیش‌فرض آن باز کنید.",
  "preview.spreadsheet.readFailed": "نمی توان این صفحه گسترده را خواند.",
  "preview.spreadsheet.tooLarge":
    "این صفحه گسترده برای پیش نمایش بیش از حد بزرگ است. فایل را باز یا دانلود کنید تا همه آن را ببینید.",
  "preview.spreadsheet.truncated": "پیش‌نمایش محدود به اولین ردیف‌های {rows} و ستون‌های {columns} است.",
  "preview.spreadsheet.editCell": "سلول {cell} را ویرایش کنید",
  "preview.spreadsheet.readCellFailed": "نمی توان این سلول را خواند.",
  "preview.spreadsheet.saveCellFailed": "این سلول ذخیره نشد.",
  "preview.document.readFailed": "نمی توان این سند را خواند.",
  "preview.document.empty": "این سند متنی برای نمایش ندارد.",
  "preview.document.truncated": "پیش نمایش محدود به قسمت اول سند است.",
} as const satisfies PartialTranslation<typeof source>;
