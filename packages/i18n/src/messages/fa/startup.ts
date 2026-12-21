import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/startup";

export const messages = {
  "startup.failedTitle": "OpenBot شروع نشد",
  "startup.failedBody":
    "{message} \n \n داده‌های محلی شما بازنشانی یا بازنویسی نشده است. برای مراحل بازیابی به راهنمای عیب یابی مراجعه کنید.",
  "startup.damagedDataBody":
    "داده‌های OpenBot در این رایانه آسیب دیده است و OpenBot نمی‌تواند آن را باز کند. داده‌های محلی شما بازنشانی یا بازنویسی نشده است. \n \n پوشه داده OpenBot را حذف نکنید. قبل از اینکه دوباره امتحان کنید، یک کپی از آن تهیه کنید. اگر OpenBot پس از چندین بار تلاش باز نشود، یک پنجره بازیابی را نشان می دهد. در آنجا می توانید عیب یابی را صادر کنید و فایل را همراه با گزارش خود ارسال کنید.",
  "startup.archiveChangedTitle": "فایل‌های OpenBot تغییر کردند",
  "startup.archiveChangedBody":
    "برنامه دیگری فایل OpenBot را تغییر داد app.asar. OpenBot اکنون اجرا می شود، اما پس از خروج از آن باز نمی‌شود. \n \n برای تعمیر OpenBot، آن را دوباره نصب کنید. داده‌های محلی شما باقی می ماند.",
  "startup.archiveChangedDownload": "دانلود OpenBot",
  "startup.filesDamagedBody":
    "برخی از فایل‌های OpenBot آسیب دیده یا گم شده اند. \n \n برای تعمیر OpenBot، آن را دوباره نصب کنید. داده‌های محلی شما باقی می ماند.",
  "startup.newerDataUpdatingTitle": "به‌روز رسانی OpenBot",
  "startup.newerDataUpdatingBody":
    "نسخه جدیدتر OpenBot داده‌های شما را ذخیره کرد. OpenBot آخرین نسخه را نصب می کند و دوباره باز می شود. \n \n داده‌های محلی شما بازنشانی یا بازنویسی نشده است.",
  "startup.newerDataTitle": "آخرین OpenBot را نصب کنید",
  "startup.newerDataBody":
    "نسخه جدیدتر OpenBot داده‌های شما را ذخیره کرده است و این نسخه ({version}) نمی‌تواند آن را باز کند. برای باز کردن اطلاعات خود، آخرین نسخه را نصب کنید. \n \n داده‌های محلی شما بازنشانی یا بازنویسی نشده است.",
  "startup.newerDataDownload": "دانلود OpenBot",
  "startup.newerDataGuide": "راهنما را باز کنید",
  "startup.newerDataQuit": "خروج",
  "startup.newerDataLoopTitle": "آخرین OpenBot باز نشد",
  "startup.newerDataLoopBody":
    "نسخه جدیدتر OpenBot داده‌های شما را ذخیره کرده است و این نسخه ({version}) نمی‌تواند آن را باز کند. OpenBot {loopVersion} قبل از اینکه چندین بار پشت سر هم باز شود متوقف شد، بنابراین دوباره نصب نمی‌شود. \n \n نسخه جدیدتر از {loopVersion} را در صورت موجود بودن نصب کنید. برای دریافت کمک، راهنما را باز کنید. \n \n داده‌های محلی شما بازنشانی یا بازنویسی نشده است.",
  "startup.newerDataReleases": "نمایش انتشارات",
  "startup.windowBlockedTitle": "OpenBot نتوانست پنجره خود را باز کند",
  "startup.windowBlockedBody":
    "نرم‌افزار امنیتی این کامپیوتر احتمالا پنجره OpenBot را متوقف کرده است. آخرین نسخه OpenBot را نصب کنید، سپس آن را دوباره شروع کنید. اگر OpenBot همچنان باز نمی‌شود، OpenBot .exe را به عنوان یک برنامه قابل اعتماد در نرم‌افزار امنیتی خود اضافه کنید. Smart App Control در Windows Security هیچ تنظیمی برای این کار ندارد. \n \n داده‌های محلی شما بازنشانی یا بازنویسی نشده است.",
  "startup.windowBlockedUpdatingBody":
    "نرم‌افزار امنیتی این کامپیوتر احتمالا پنجره OpenBot را متوقف کرده است. OpenBot آخرین نسخه را نصب می کند و دوباره باز می شود. \n \n داده‌های محلی شما بازنشانی یا بازنویسی نشده است.",
  "startup.recoveryWindowTitle": "بازیابی OpenBot",
  "startup.recoveryTitle": "OpenBot باز نشد",
  "startup.recoveryBody": {
    one: "OpenBot {version} قبل از باز شدن متوقف شد، {count} پشت سر هم. داده‌های محلی شما بازنشانی یا بازنویسی نشده است.",
    other:
      "OpenBot {version} قبل از باز شدن متوقف شد، {count} بارهای متوالی. داده‌های محلی شما بازنشانی یا بازنویسی نشده است.",
  },
  "startup.recoveryHint":
    "دوباره امتحان کنید یا آخرین نسخه باز شده را نصب کنید. برای دریافت راهنمایی، عیب‌یابی را صادر کنید و فایل را همراه با گزارش خود ارسال کنید.",
  "startup.recoveryHintLatest":
    "OpenBot نسخه قبلی را پیدا نکرد که بتواند داده‌های شما را باز کند. دوباره امتحان کنید یا آخرین نسخه را نصب کنید. برای دریافت راهنمایی، عیب‌یابی را صادر کنید و فایل را همراه با گزارش خود ارسال کنید.",
  "startup.recoveryHintDamagedData":
    "داده‌های OpenBot در این رایانه آسیب دیده است. نسخه دیگری از OpenBot نمی‌تواند آن را باز کند. پوشه داده را حذف نکنید: آن را باز کنید و یک کپی بگیرید. سپس عیب یابی را صادر کنید و فایل را همراه با گزارش خود ارسال کنید.",
  "startup.recoveryRetry": "دوباره امتحان کنید",
  "startup.recoveryPreviousVersion": "دانلود نسخه قبلی",
  "startup.recoveryLatestVersion": "آخرین نسخه را دانلود کنید",
  "startup.recoveryExportDiagnostics": "تشخیص صادرات",
  "startup.recoveryOpenDataFolder": "پوشه داده را باز کنید",
  "startup.recoveryQuit": "خروج",
  "startup.recoveryDiagnosticsSaved": "فایل تشخیصی ذخیره شده است.",
  "startup.recoveryActionFailed": "OpenBot نمی‌تواند این عمل را انجام دهد.",
  "startup.databaseCheckTitle": "بررسی پایگاه داده",
  "startup.databaseCheckBody":
    "OpenBot داده‌های شما را قبل از باز شدن بررسی می کند. با یک پایگاه داده بزرگ، این می تواند چند دقیقه طول بکشد.",
} as const satisfies PartialTranslation<typeof source>;
