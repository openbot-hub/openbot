import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/startup";

export const messages = {
  "startup.failedTitle": "OpenBot راه‌اندازی نشد",
  "startup.failedBody":
    "{message}\n\nداده‌های محلی شما بازنشانی یا بازنویسی نشده‌اند. برای مراحل بازیابی، راهنمای عیب‌یابی را ببینید.",
  "startup.damagedDataBody":
    "داده‌های OpenBot روی این رایانه آسیب دیده‌اند و OpenBot نمی‌تواند آن‌ها را باز کند. داده‌های محلی شما بازنشانی یا بازنویسی نشده‌اند.\n\nپوشه داده‌های OpenBot را حذف نکنید. پیش از تلاش دوباره، یک کپی از آن تهیه کنید. اگر OpenBot پس از چند تلاش باز نشد، پنجره بازیابی را نمایش می‌دهد. در آنجا می‌توانید فایل عیب‌یابی را خروجی بگیرید و همراه گزارش خود ارسال کنید.",
  "startup.archiveChangedTitle": "فایل‌های OpenBot تغییر کرده‌اند",
  "startup.archiveChangedBody":
    "برنامه دیگری فایل app.asar مربوط به OpenBot را تغییر داده است. OpenBot اکنون اجرا می‌شود، اما پس از خروج دیگر باز نخواهد شد.\n\nبرای تعمیر OpenBot، آن را دوباره نصب کنید. داده‌های محلی شما باقی می‌مانند.",
  "startup.archiveChangedDownload": "دانلود OpenBot",
  "startup.filesDamagedBody":
    "برخی از فایل‌های OpenBot آسیب دیده‌اند یا وجود ندارند.\n\nبرای تعمیر OpenBot، آن را دوباره نصب کنید. داده‌های محلی شما باقی می‌مانند.",
  "startup.newerDataUpdatingTitle": "در حال به‌روزرسانی OpenBot",
  "startup.newerDataUpdatingBody":
    "نسخه جدیدتری از OpenBot داده‌های شما را ذخیره کرده است. OpenBot جدیدترین نسخه را نصب می‌کند و سپس دوباره باز می‌شود.\n\nداده‌های محلی شما بازنشانی یا بازنویسی نشده‌اند.",
  "startup.newerDataTitle": "جدیدترین نسخه OpenBot را نصب کنید",
  "startup.newerDataBody":
    "نسخه جدیدتری از OpenBot داده‌های شما را ذخیره کرده است و این نسخه ({version}) نمی‌تواند آن‌ها را باز کند. برای باز کردن داده‌های خود، جدیدترین نسخه را نصب کنید.\n\nداده‌های محلی شما بازنشانی یا بازنویسی نشده‌اند.",
  "startup.newerDataDownload": "دانلود OpenBot",
  "startup.newerDataGuide": "باز کردن راهنما",
  "startup.newerDataQuit": "خروج",
  "startup.newerDataLoopTitle": "جدیدترین نسخه OpenBot باز نشد",
  "startup.newerDataLoopBody":
    "نسخه جدیدتری از OpenBot داده‌های شما را ذخیره کرده است و این نسخه ({version}) نمی‌تواند آن‌ها را باز کند. OpenBot {loopVersion} چند بار پیاپی پیش از باز شدن متوقف شد؛ بنابراین دوباره نصب نمی‌شود.\n\nهر زمان نسخه جدیدتر از {loopVersion} در دسترس بود، آن را نصب کنید. برای دریافت کمک، راهنما را باز کنید.\n\nداده‌های محلی شما بازنشانی یا بازنویسی نشده‌اند.",
  "startup.newerDataReleases": "نمایش نسخه‌ها",
  "startup.windowBlockedTitle": "OpenBot نتوانست پنجره خود را باز کند",
  "startup.windowBlockedBody":
    "احتمالاً نرم‌افزار امنیتی روی این رایانه مانع باز شدن پنجره OpenBot شده است. جدیدترین نسخه OpenBot را نصب کنید و دوباره اجرا کنید. اگر OpenBot همچنان باز نشد، OpenBot.exe را به عنوان برنامه مورد اعتماد در نرم‌افزار امنیتی خود اضافه کنید. Smart App Control در Windows Security تنظیماتی برای این مورد ندارد.\n\nداده‌های محلی شما بازنشانی یا بازنویسی نشده‌اند.",
  "startup.windowBlockedUpdatingBody":
    "احتمالاً نرم‌افزار امنیتی روی این رایانه مانع باز شدن پنجره OpenBot شده است. OpenBot جدیدترین نسخه را نصب می‌کند و سپس دوباره باز می‌شود.\n\nداده‌های محلی شما بازنشانی یا بازنویسی نشده‌اند.",
  "startup.recoveryWindowTitle": "بازیابی OpenBot",
  "startup.recoveryTitle": "OpenBot باز نشد",
  "startup.recoveryBody": {
    one: "OpenBot {version} پیش از باز شدن، {count} بار پیاپی متوقف شد. داده‌های محلی شما بازنشانی یا بازنویسی نشده‌اند.",
    other:
      "OpenBot {version} پیش از باز شدن، {count} بار پیاپی متوقف شد. داده‌های محلی شما بازنشانی یا بازنویسی نشده‌اند.",
  },
  "startup.recoveryHint":
    "دوباره تلاش کنید یا آخرین نسخه‌ای را که باز می‌شد نصب کنید. برای دریافت کمک، فایل عیب‌یابی را خروجی بگیرید و همراه گزارش خود ارسال کنید.",
  "startup.recoveryHintLatest":
    "OpenBot نسخه قدیمی‌تری که بتواند داده‌های شما را باز کند پیدا نکرد. دوباره تلاش کنید یا جدیدترین نسخه را نصب کنید. برای دریافت کمک، فایل عیب‌یابی را خروجی بگیرید و همراه گزارش خود ارسال کنید.",
  "startup.recoveryHintDamagedData":
    "داده‌های OpenBot روی این رایانه آسیب دیده‌اند و نسخه دیگری از OpenBot نمی‌تواند آن‌ها را باز کند. پوشه داده‌ها را حذف نکنید: آن را باز کنید و یک کپی تهیه کنید. سپس فایل عیب‌یابی را خروجی بگیرید و همراه گزارش خود ارسال کنید.",
  "startup.recoveryRetry": "تلاش دوباره",
  "startup.recoveryPreviousVersion": "دانلود نسخه قبلی",
  "startup.recoveryLatestVersion": "دانلود جدیدترین نسخه",
  "startup.recoveryExportDiagnostics": "خروجی گرفتن از فایل عیب‌یابی",
  "startup.recoveryOpenDataFolder": "باز کردن پوشه داده‌ها",
  "startup.recoveryQuit": "خروج",
  "startup.recoveryDiagnosticsSaved": "فایل عیب‌یابی ذخیره شد.",
  "startup.recoveryActionFailed": "OpenBot نتوانست این کار را انجام دهد.",
  "startup.databaseCheckTitle": "در حال بررسی پایگاه داده",
  "startup.databaseCheckBody":
    "OpenBot پیش از باز شدن، داده‌های شما را بررسی می‌کند. برای پایگاه داده‌های بزرگ، این کار ممکن است چند دقیقه طول بکشد.",
} as const satisfies PartialTranslation<typeof source>;
