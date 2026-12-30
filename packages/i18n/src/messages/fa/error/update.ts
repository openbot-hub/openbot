import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/update";

export const messages = {
  "error.update.unsupported": "به‌روزرسانی‌ها فقط در نسخه‌های نصب‌شده دسکتاپ در دسترس هستند.",
  "error.update.notReady": "به‌روزرسانی برای نصب آماده نیست.",
  "error.update.restartFailed": "OpenBot نتوانست برای نصب به‌روزرسانی راه‌اندازی مجدد شود.",
  "error.update.downloadStalled": "دانلود به‌روزرسانی متوقف شد و پاسخی نمی‌دهد. دوباره تلاش کنید.",
  "error.update.downloadStopped": "دانلود به‌روزرسانی متوقف شد. اتصال اینترنت را بررسی کنید و سپس دوباره تلاش کنید.",
  "error.update.installFailed":
    "نصب به‌روزرسانی ممکن نشد. از OpenBot خارج شوید، آن را دوباره باز کنید و سپس دوباره تلاش کنید.",
  "error.update.notInstalled": "راه‌اندازی مجدد قبلی، به‌روزرسانی را نصب نکرد. برای تلاش دوباره راه‌اندازی مجدد کنید.",
  "error.update.notInstalledAgain":
    "به‌روزرسانی دوباره نصب نشد. برای باز شدن صفحه دانلود، راه‌اندازی مجدد کنید و OpenBot را از آن‌جا نصب کنید.",
  "error.update.needsAdministrator":
    "OpenBot نتوانست به‌تنهایی به‌روزرسانی را نصب کند، چون macOS برای جایگزینی OpenBot رمز عبور مدیر می‌خواهد. روی «راه‌اندازی مجدد» در این رایانه کلیک کنید و سپس رمز عبور را وارد کنید.",
  "error.update.downloadFailed": "دانلود به‌روزرسانی ممکن نشد. دوباره تلاش کنید.",
  "error.update.signatureNotConfirmed":
    "OpenBot نتوانست به‌روزرسانی را تأیید کند. دوباره تلاش کنید. اگر این خطا ادامه داشت، OpenBot را از openbot.run/download دانلود کنید.",
  "error.update.macSignatureRejected":
    "macOS نتوانست امضای به‌روزرسانی را تأیید کند. OpenBot را از openbot.run/download دانلود کنید و به‌صورت دستی نصب کنید.",
  "error.update.checkFailed": "بررسی وجود به‌روزرسانی ممکن نشد. دوباره تلاش کنید.",
  "error.update.checkStalled": "بررسی به‌روزرسانی متوقف شد و پاسخی نمی‌دهد. دوباره تلاش کنید.",
  "error.update.checkOffline":
    "دسترسی به سرویس به‌روزرسانی ممکن نشد. اتصال اینترنت خود را بررسی کنید و سپس دوباره تلاش کنید.",
  "error.update.checkUnavailable": "سرویس به‌روزرسانی پاسخ نداد. OpenBot چند دقیقه دیگر به‌طور خودکار دوباره تلاش می‌کند.",
  "error.update.checkNoRelease":
    "هیچ به‌روزرسانی منتشرشده‌ای برای این پلتفرم پیدا نشد. OpenBot چند دقیقه دیگر به‌طور خودکار دوباره تلاش می‌کند.",
  "error.update.managedByNix": "Nix به‌روزرسانی‌های این نسخه از OpenBot را نصب می‌کند. آن را با Nix به‌روزرسانی کنید.",
  "error.update.managedByHost":
    "به‌روزرسانی‌های این Mac توسط میزبان نصب می‌شوند. به‌روزرسانی تا زمان اجرای تعمیر و نگهداری میزبان آماده می‌ماند.",
  "error.update.siblingSession":
    "یک نشست دیگر از OpenBot همچنان از این برنامه در حال اجرا است. ابتدا OpenBot را در تمام حساب‌های کاربری دیگر macOS متوقف کنید و سپس به‌روزرسانی را دوباره نصب کنید.",
  "error.update.siblingSessionSameAccount":
    "یک پردازش دیگر از OpenBot همچنان در این حساب کاربری در حال اجرا است. از آن خارج شوید و سپس به‌روزرسانی را دوباره نصب کنید.",
  "error.update.siblingCheckFailed": "بررسی سایر نشست‌های OpenBot ممکن نشد. پیش از نصب دوباره تلاش کنید.",
  "error.update.readOnlyLocation":
    "OpenBot نمی‌تواند به‌روزرسانی‌ها را از این مکان نصب کند. از OpenBot خارج شوید. در Finder، برنامه OpenBot را به داخل پوشه Applications بکشید (اگر از قبل آن‌جاست، آن را بیرون بکشید و دوباره به داخل بگذارید). سپس OpenBot را باز کنید و به‌روزرسانی را دوباره نصب کنید.",
  "error.update.appImageMissing":
    "OpenBot نمی‌تواند به‌روزرسانی را نصب کند، چون فایل AppImage آن جابه‌جا شده، تغییر نام داده شده یا جایگزین شده است. از OpenBot خارج شوید و سپس فایل AppImage را دوباره باز کنید.",
  "error.update.appImageReadOnly":
    "OpenBot نمی‌تواند به‌روزرسانی‌ها را در پوشه فایل AppImage خود نصب کند. از OpenBot خارج شوید، فایل AppImage را به پوشه‌ای در پوشه home خود منتقل کنید، سپس آن را باز کنید و به‌روزرسانی را دوباره نصب کنید.",
  "error.update.remoteDisabled": "به‌روزرسانی از طرف مدیران سرور در این رایانه غیرفعال شده است.",
  "error.update.restartStarted": "OpenBot از قبل در حال راه‌اندازی مجدد برای نصب به‌روزرسانی است.",
  "error.update.alreadyRestarting": "OpenBot از قبل در حال راه‌اندازی مجدد است.",
} as const satisfies PartialTranslation<typeof source>;
