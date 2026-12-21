import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/site";

export const messages = {
  "error.site.absolutePath": "یک مسیر دایرکتوری سایت مطلق را انتخاب کنید.",
  "error.site.rootSymlink": "پیوندهای نمادین در سایت‌های میزبانی شده مجاز نیستند.",
  "error.site.notDirectory": "منبع سایت باید دایرکتوری باشد.",
  "error.site.outsideWorkspace": "سایت باید در فضای کاری این عامل یا OpenBot Shared باشد.",
  "error.site.packageJsonInvalid": "سایت package.json نامعتبر است.",
  "error.site.astroServerOutput": "Astro باید از خروجی استاتیک استفاده کند.",
  "error.site.astroAdapter": "آداپتورهای سرور Astro و ادغام React مجاز نیستند.",
  "error.site.astroApiRoutes": "مسیرهای Astro API و عملکردهای سرور مجاز نیستند.",
  "error.site.astroMiddleware": "میان افزار Astro و منبع سرور مجاز نیستند.",
  "error.site.astroNotBuilt": "ابتدا پروژه Astro را بسازید. dist/directory موجود آن مورد نیاز است.",
  "error.site.astroDistNotDirectory": "Astro dist/ باید یک دایرکتوری واقعی باشد.",
  "error.site.astroDistOutside": "Astro dist/ باید در دایرکتوری پروژه بماند.",
  "error.site.directoryOutsideRoot": "دایرکتوری‌های سایت باید در داخل ریشه منبع باقی بمانند.",
  "error.site.siteTooLarge": "این سایت بیش از حد مجاز 2 مگابایت است.",
  "error.site.missingIndex": "ریشه سایت باید حاوی index.html باشد.",
  "error.site.symlink": "پیوندهای نمادین مجاز نیستند: {name}",
  "error.site.unsupportedEntry": "ورودی سایت پشتیبانی نشده: {name}",
  "error.site.tooManyFiles": "یک سایت حداکثر می تواند حاوی فایل‌های {limit} باشد.",
  "error.site.hiddenFile": "فایل‌های مخفی مجاز نیستند: {path}",
  "error.site.unsafePath": "این مسیر فایل مجاز نیست: {path}",
  "error.site.secretFile": "اعتبار، کلیدهای خصوصی و منبع سرور مجاز نیستند: {path}",
  "error.site.fileType": "این نوع فایل مجاز نیست: {path}",
  "error.site.fileOutsideRoot": "فایل‌های سایت باید در ریشه منبع باقی بمانند: {path}",
  "error.site.fileTooLarge": "یک فایل از حداکثر 1 مگابایت فراتر می رود: {path}",
  "error.site.serverLimit": {
    one: "این سرور در حد مجاز سایت فعال {count} است. برای انتشار سایت دیگری، یک سایت را حذف کنید یا از یک سرور ابری با طرحی استفاده کنید که سایت‌های بیشتری دارد.",
    other:
      "این سرور در حد مجاز سایت‌های فعال {count} است. برای انتشار سایت دیگری، یک سایت را حذف کنید یا از یک سرور ابری با طرحی استفاده کنید که سایت‌های بیشتری دارد.",
  },
  "error.site.sharedLimit":
    "سرورهای حساب شما بدون برنامه، سایت‌های فعال خود را به اشتراک می گذارند و همه آنها در حال استفاده هستند. برای انتشار یک سایت در اینجا، سایتی را در یکی از این سرورها حذف کنید، کاربران را به مجوز خود اضافه کنید یا از یک سرور ابری با طرحی استفاده کنید که سایت‌های بیشتری دارد.",
  "error.site.accountLimit":
    "حساب شما دارای حداکثر تعداد سایت‌های فعال در همه سرورهایش است: {count}. برای انتشار سایت دیگری، یک سایت را حذف کنید.",
  "error.site.unlinkedLimit": {
    one: "این رایانه سرور نیست و حساب آن در حد مجاز سایت فعال {count} است. برای انتشار سایت دیگری، یک سایت را حذف کنید یا از یک سرور ابری با طرحی استفاده کنید که سایت‌های بیشتری دارد.",
    other:
      "این رایانه یک سرور نیست و حساب آن در حد مجاز سایت‌های فعال {count} است. برای انتشار سایت دیگری، یک سایت را حذف کنید یا از یک سرور ابری با طرحی استفاده کنید که سایت‌های بیشتری دارد.",
  },
} as const satisfies PartialTranslation<typeof source>;
