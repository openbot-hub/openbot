import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/computerUse";

export const messages = {
  "computerUse.permission.screenRecording.title": "ضبط صفحه",
  "computerUse.permission.screenRecording.description": "به OpenBot اجازه می‌دهد پنجره‌های برنامه‌ها را ببیند.",
  "computerUse.permission.screenRecording.stillMissing":
    "اگر کلید از قبل روشن است، OpenBot را با دکمه − از «ضبط صفحه و صدای سیستم» بردارید و دوباره اضافه کنید. سپس OpenBot را راه‌اندازی مجدد کنید.",
  "computerUse.permission.screenRecording.pane": "ضبط صفحه و صدای سیستم",
  "computerUse.permission.accessibility.title": "دسترس‌پذیری",
  "computerUse.permission.accessibility.description": "به OpenBot اجازه می‌دهد کلیک کند و تایپ کند.",
  "computerUse.permission.accessibility.stillMissing":
    "اگر کلید از قبل روشن است، OpenBot را با دکمه − از «دسترس‌پذیری» بردارید و دوباره اضافه کنید.",
  "computerUse.permission.accessibility.pane": "دسترس‌پذیری",
  "computerUse.permission.accessibility.newName":
    "در macOS 27، بخش «دسترس‌پذیری» با نام «System & App Protection Override» نمایش داده می‌شود.",
  "computerUse.error.check": "OpenBot نتوانست کنترل رایانه را بررسی کند.",
  "computerUse.error.openSettings": "OpenBot نتوانست تنظیمات سیستم را باز کند.",
  "computerUse.error.startDriver": "OpenBot نتوانست درایور کنترل رایانه را اجرا کند.",
  "computerUse.checkAgain": "بررسی دوباره",
  "computerUse.checking": "در حال بررسی کنترل رایانه",
  "computerUse.unavailable.title": "کنترل رایانه هنوز در دسترس نیست",
  "computerUse.permissions.title": "مجوزهای سیستم",
  "computerUse.permissions.description": "مجوزها توسط macOS مدیریت می‌شوند.",
  "computerUse.browserProfileAccess.title": "استفاده از پروفایل‌های مرورگر واردشده",
  "computerUse.browserProfileAccess.description":
    "همه عامل‌هایی که کنترل رایانه در این رایانه دارند، می‌توانند از اشکال‌زدایی راه دور برای دسترسی به حساب‌های شما در Chrome و سایر مرورگرهای پشتیبانی‌شده استفاده کنند. تغییر این تنظیم، کنترل رایانه را راه‌اندازی مجدد می‌کند.",
  "computerUse.ready.title": "کنترل رایانه آماده است",
  "computerUse.ready.description":
    "OpenBot می‌تواند برنامه‌های این رایانه را ببیند و با آن‌ها کار کند. این سیستم نیازی به مجوز اضافی ندارد.",
  "computerUse.limited.title": "کنترل رایانه در این دسکتاپ محدود است",
  "computerUse.openSettingsFailed.title": "باز کردن تنظیمات سیستم ممکن نشد",
  "computerUse.restartRequired.title": "نیاز به راه‌اندازی مجدد",
  "computerUse.restartRequired.description":
    "macOS همچنان کلیک‌ها و تایپ کردن را مسدود می‌کند. اگر این مشکل پس از راه‌اندازی مجدد برگشت، OpenBot را از «دسترس‌پذیری» بردارید و دوباره اضافه کنید.",
  "computerUse.restartRequired.action": "راه‌اندازی مجدد OpenBot",
  "computerUse.compact.title": "فعال کردن کنترل رایانه",
  "computerUse.compact.description": "به OpenBot اجازه دهید برنامه‌های این رایانه را ببیند و با آن‌ها کار کند.",
  "computerUse.granted": "اعطاشده",
  "computerUse.opening": "در حال باز کردن…",
  "computerUse.manage": "مدیریت",
  "computerUse.grant": "اعطا",
  "computerUse.manageLabel": "مدیریت {permission}",
  "computerUse.grantLabel": "اعطای {permission}",
  "computerUse.help.title": "روشن کردن {permission}",
  "computerUse.help.enabled": "{permission} روشن است",
  "computerUse.help.enableApp": "کلید کنار {name} را روشن کنید.",
  "computerUse.help.ifMissing": "اگر در فهرست نیست، برنامه را به داخل فهرست بکشید.",
  "computerUse.help.select": "برای انتخاب یک ناحیه، {shortcut} را فشار دهید.",
  "computerUse.help.reopen": "اگر macOS درخواست کرد، از {name} خارج شوید و آن را دوباره باز کنید.",
  "computerUse.help.dragLabel": "{name} را به داخل تنظیمات سیستم بکشید، یا برای نمایش آن در Finder فشار دهید",
  "computerUse.help.showInFinder": "نمایش در Finder",
  "computerUse.help.revealFailed": "نمایش برنامه در Finder ممکن نشد.",
  "computerUse.help.dragFailed": "کشیدن برنامه ممکن نشد.",
  "computerUse.highlight.working": "OpenBot در {title} در حال کار است",
} as const satisfies PartialTranslation<typeof source>;
