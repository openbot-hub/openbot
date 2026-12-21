import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/computerUse";

export const messages = {
  "computerUse.permission.screenRecording.title": "ضبط صفحه",
  "computerUse.permission.screenRecording.description": "به OpenBot اجازه می دهد تا پنجره‌های برنامه را ببیند.",
  "computerUse.permission.screenRecording.stillMissing":
    "اگر سوئیچ از قبل روشن است، OpenBot را از صفحه و ضبط صوتی سیستم با - حذف کنید و دوباره آن را اضافه کنید. سپس OpenBot را مجددا راه‌اندازی کنید.",
  "computerUse.permission.screenRecording.pane": "ضبط صدا روی صفحه و سیستم",
  "computerUse.permission.accessibility.title": "دسترس‌پذیری",
  "computerUse.permission.accessibility.description": "اجازه می دهد OpenBot کلیک کرده و تایپ کند.",
  "computerUse.permission.accessibility.stillMissing":
    "اگر سوئیچ از قبل روشن است، OpenBot را از Accessibility با - حذف کرده و دوباره اضافه کنید.",
  "computerUse.permission.accessibility.pane": "دسترس‌پذیری",
  "computerUse.error.check": "OpenBot نتوانست استفاده از رایانه را بررسی کند.",
  "computerUse.error.openSettings": "OpenBot نتوانست تنظیمات سیستم را باز کند.",
  "computerUse.error.startDriver": "OpenBot نتوانست درایور Computer Use را راه‌اندازی کند.",
  "computerUse.checkAgain": "بررسی دوباره",
  "computerUse.checking": "بررسی قابلیت استفاده از رایانه",
  "computerUse.unavailable.title": "استفاده از رایانه هنوز در دسترس نیست",
  "computerUse.permissions.title": "مجوزهای سیستم",
  "computerUse.permissions.description": "مجوزها توسط macOS مدیریت می شوند.",
  "computerUse.browserProfileAccess.title": "از نمایه‌های مرورگر وارد شده استفاده کنید",
  "computerUse.browserProfileAccess.description":
    "همه عوامل دارای استفاده از رایانه در این رایانه می توانند از اشکال زدایی از راه دور برای دسترسی به حساب‌های شما در Chrome و سایر مرورگرهای پشتیبانی شده استفاده کنند. با تغییر این تنظیم استفاده از رایانه مجدداً راه‌اندازی می شود.",
  "computerUse.ready.title": "استفاده از رایانه آماده است",
  "computerUse.ready.description":
    "OpenBot می‌تواند برنامه‌های موجود در این رایانه را ببیند و با آن‌ها تعامل داشته باشد. این سیستم هیچ مجوز اضافی نمی خواهد.",
  "computerUse.limited.title": "استفاده از رایانه در این دسکتاپ محدود است",
  "computerUse.openSettingsFailed.title": "تنظیمات سیستم باز نشد",
  "computerUse.restartRequired.title": "راه‌اندازی دوباره لازم است",
  "computerUse.restartRequired.description":
    "macOS همچنان کلیک‌ها و تایپ را مسدود می کند. اگر بعد از راه‌اندازی مجدد این مورد برگشت، OpenBot را از Accessibility حذف کرده و دوباره اضافه کنید.",
  "computerUse.restartRequired.action": "راه‌اندازی دوبارهٔ OpenBot",
  "computerUse.compact.title": "استفاده از رایانه را فعال کنید",
  "computerUse.compact.description": "اجازه دهید OpenBot برنامه‌های این رایانه را ببیند و با آن‌ها تعامل داشته باشد.",
  "computerUse.granted": "داده شده است",
  "computerUse.opening": "در حال باز کردن…",
  "computerUse.manage": "مدیریت",
  "computerUse.grant": "اعطای مجوز",
  "computerUse.manageLabel": "{permission} را مدیریت کنید",
  "computerUse.grantLabel": "اعطای {permission}",
  "computerUse.help.title": "{permission} را روشن کنید",
  "computerUse.help.enabled": "{permission} روشن است",
  "computerUse.help.enableApp": "سوئیچ کنار {name} را روشن کنید.",
  "computerUse.help.ifMissing": "اگر از دست رفته است، برنامه را به لیست بکشید.",
  "computerUse.help.select": "برای انتخاب یک منطقه، {shortcut} را فشار دهید.",
  "computerUse.help.reopen": "اگر macOS درخواست کرد، خارج شوید و {name} را دوباره باز کنید.",
  "computerUse.help.dragLabel": "{name} را به تنظیمات سیستم بکشید یا برای نمایش آن در Finder فشار دهید",
  "computerUse.help.showInFinder": "نمایش در Finder",
  "computerUse.help.revealFailed": "برنامه در Finder نشان داده نشد.",
  "computerUse.help.dragFailed": "برنامه قابل کشیدن نیست.",
  "computerUse.highlight.working": "OpenBot در {title} کار می کند",
} as const satisfies PartialTranslation<typeof source>;
