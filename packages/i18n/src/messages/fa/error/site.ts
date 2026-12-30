import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/site";

export const messages = {
  "error.site.absolutePath": "مسیر مطلق پوشه سایت را انتخاب کنید.",
  "error.site.rootSymlink": "استفاده از پیوندهای نمادین (symlink) در سایت‌های میزبانی‌شده مجاز نیست.",
  "error.site.notDirectory": "منبع سایت باید یک پوشه باشد.",
  "error.site.outsideWorkspace": "سایت باید داخل فضای کار این عامل یا پوشه اشتراکی OpenBot باشد.",
  "error.site.packageJsonInvalid": "فایل package.json سایت نامعتبر است.",
  "error.site.astroServerOutput": "Astro باید از خروجی ایستا (static) استفاده کند.",
  "error.site.astroAdapter": "آداپتورهای سرور Astro و یکپارچه‌سازی React مجاز نیستند.",
  "error.site.astroApiRoutes": "مسیرهای API و اکشن‌های سرور Astro مجاز نیستند.",
  "error.site.astroMiddleware": "میان‌افزار (middleware) و کد منبع سرور Astro مجاز نیستند.",
  "error.site.astroNotBuilt": "ابتدا پروژه Astro را بسازید. وجود پوشه dist/ آن الزامی است.",
  "error.site.astroDistNotDirectory": "dist/ مربوط به Astro باید یک پوشه واقعی باشد.",
  "error.site.astroDistOutside": "dist/ مربوط به Astro باید داخل پوشه پروژه بماند.",
  "error.site.directoryOutsideRoot": "پوشه‌های سایت باید داخل ریشه منبع بمانند.",
  "error.site.siteTooLarge": "حجم سایت از سقف 10 MB بیشتر است.",
  "error.site.missingIndex": "ریشه سایت باید شامل فایل index.html باشد.",
  "error.site.symlink": "پیوندهای نمادین (symlink) مجاز نیستند: {name}",
  "error.site.unsupportedEntry": "مورد پشتیبانی‌نشده در سایت: {name}",
  "error.site.tooManyFiles": "یک سایت می‌تواند حداکثر {limit} فایل داشته باشد.",
  "error.site.hiddenFile": "فایل‌های پنهان مجاز نیستند: {path}",
  "error.site.unsafePath": "این مسیر فایل مجاز نیست: {path}",
  "error.site.secretFile": "اعتبارنامه‌ها، کلیدهای خصوصی و کد منبع سرور مجاز نیستند: {path}",
  "error.site.fileType": "این نوع فایل مجاز نیست: {path}",
  "error.site.fileOutsideRoot": "فایل‌های سایت باید داخل ریشه منبع بمانند: {path}",
  "error.site.fileTooLarge": "حجم یک فایل از سقف 10 MB بیشتر است: {path}",
  "error.site.uploadReleased":
    "OpenBot جایگاه سایت را آزاد کرد. هنگام انتشار دوباره، بارگذاری از ابتدا شروع می‌شود. {reason}",
  "error.site.uploadUnconfirmed":
    "فهرست سایت‌ها را بررسی کنید. اگر سایت وجود ندارد، OpenBot را باز نگه دارید و روی همان رایانه یا سرور با همان فایل‌ها و تنظیمات دوباره تلاش کنید. یک بارگذاری ناتمام می‌تواند تا {minutes} دقیقه بدون نمایش در فهرست یک جایگاه را اشغال کند. {reason}",
  "error.site.hiddenUploadLimit":
    "یک بارگذاری ناتمام تا {minutes} دقیقه یک جایگاه را اشغال می‌کند و در فهرست سایت‌ها نمایش داده نمی‌شود. برای تکمیل آن، همان فایل‌ها را دوباره منتشر کنید. {reason}",
  "error.site.notListedHere":
    "این سرور نمی‌تواند این سایت را پیدا کند. ممکن است متعلق به سرور دیگری یا حساب OpenBot دیگری باشد، منقضی شده باشد یا حذف شده باشد. از یک عامل در سروری که آن را منتشر کرده است کمک بگیرید، یا یک سایت جدید در نشانی جدید منتشر کنید.",
  "error.site.serverLimit": {
    one: "این سرور به سقف {count} سایت فعال رسیده است. برای انتشار سایت دیگر، یک سایت را حذف کنید یا از یک سرور ابری با طرحی که سایت‌های بیشتری دارد استفاده کنید.",
    other:
      "این سرور به سقف {count} سایت فعال رسیده است. برای انتشار سایت دیگر، یک سایت را حذف کنید یا از یک سرور ابری با طرحی که سایت‌های بیشتری دارد استفاده کنید.",
  },
  "error.site.sharedLimit":
    "سرورهای حساب شما که طرح ندارند، سایت‌های فعال خود را به‌صورت مشترک استفاده می‌کنند و همه آن‌ها در حال استفاده‌اند. برای انتشار سایت در اینجا، یک سایت را در یکی از این سرورها حذف کنید، کاربرانی به لایسنس خود اضافه کنید، یا از یک سرور ابری با طرحی که سایت‌های بیشتری دارد استفاده کنید.",
  "error.site.accountLimit":
    "حساب شما در همه سرورهایش به حداکثر تعداد سایت فعال رسیده است: {count}. برای انتشار سایت دیگر، یک سایت را حذف کنید.",
  "error.site.unlinkedLimit": {
    one: "این رایانه سرور نیست و حساب آن به سقف {count} سایت فعال رسیده است. برای انتشار سایت دیگر، یک سایت را حذف کنید یا از یک سرور ابری با طرحی که سایت‌های بیشتری دارد استفاده کنید.",
    other:
      "این رایانه سرور نیست و حساب آن به سقف {count} سایت فعال رسیده است. برای انتشار سایت دیگر، یک سایت را حذف کنید یا از یک سرور ابری با طرحی که سایت‌های بیشتری دارد استفاده کنید.",
  },
} as const satisfies PartialTranslation<typeof source>;
