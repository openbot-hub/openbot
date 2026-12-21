import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/update";

export const messages = {
  "error.update.unsupported": "به‌روزرسانی‌ها در ساخت‌های دسک‌تاپ نصب‌شده در دسترس هستند.",
  "error.update.notReady": "به‌روز رسانی آماده نصب نیست.",
  "error.update.restartFailed": "OpenBot نمی‌تواند برای نصب به‌روز رسانی راه‌اندازی مجدد شود.",
  "error.update.downloadStalled": "بارگیری به‌روزرسانی دیگر پاسخ نمی‌دهد. دوباره امتحان کنید.",
  "error.update.downloadStopped": "دانلود آپدیت متوقف شد. اتصال اینترنت را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.update.installFailed": "آپدیت نصب نشد خارج شوید و OpenBot را دوباره باز کنید، سپس دوباره امتحان کنید.",
  "error.update.notInstalled": "آخرین راه‌اندازی مجدد به‌روز رسانی را نصب نکرد. برای امتحان دوباره راه‌اندازی مجدد کنید.",
  "error.update.notInstalledAgain":
    "آپدیت دوباره نصب نشد. راه‌اندازی مجدد کنید تا صفحه دانلود باز شود و OpenBot را از آنجا نصب کنید.",
  "error.update.needsAdministrator":
    "OpenBot نمی‌تواند به تنهایی به‌روز رسانی را نصب کند، زیرا macOS برای جایگزینی OpenBot یک رمز عبور مدیر می خواهد. در این رایانه روی Restart کلیک کنید، سپس رمز عبور را وارد کنید.",
  "error.update.downloadFailed": "آپدیت دانلود نشد دوباره امتحان کنید.",
  "error.update.signatureNotConfirmed":
    "OpenBot نتوانست به‌روزرسانی را تأیید کند. دوباره امتحان کنید. اگر این خطا ادامه داشت، OpenBot را از openbot.run/download دانلود کنید.",
  "error.update.checkFailed": "نمی‌توان به‌روزرسانی‌ها را بررسی کرد. دوباره امتحان کنید.",
  "error.update.checkStalled": "بررسی به‌روزرسانی دیگر پاسخ نمی‌دهد. دوباره امتحان کنید.",
  "error.update.checkOffline":
    "دسترسی به سرویس به‌روز رسانی امکان پذیر نیست. اتصال اینترنت خود را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.update.checkUnavailable": "سرویس آپدیت جواب نداد. OpenBot بعد از چند دقیقه دوباره به تنهایی تلاش می کند.",
  "error.update.checkNoRelease":
    "هیچ به‌روز رسانی منتشر شده ای برای این پلتفرم یافت نشد. OpenBot بعد از چند دقیقه دوباره به تنهایی تلاش می کند.",
  "error.update.managedByNix": "Nix به‌روزرسانی‌هایی را برای این نسخه از OpenBot نصب می‌کند. آن را با Nix به‌روز کنید.",
  "error.update.managedByHost":
    "به‌روز رسانی در این مک توسط میزبان نصب می شود. به‌روزرسانی تا زمانی که تعمیرات میزبان اجرا شود، آماده می‌ماند.",
  "error.update.siblingSession":
    "یک جلسه دیگر OpenBot هنوز از این برنامه در حال اجرا است. ابتدا OpenBot را در هر حساب کاربری دیگر macOS متوقف کنید، سپس دوباره آپدیت را نصب کنید.",
  "error.update.siblingSessionSameAccount":
    "یکی دیگر از فرآیندهای OpenBot هنوز در این حساب کاربری در حال اجرا است. آن را ترک کنید، سپس آپدیت را دوباره نصب کنید.",
  "error.update.siblingCheckFailed": "دیگر جلسات OpenBot تأیید نشد. قبل از نصب دوباره امتحان کنید.",
  "error.update.readOnlyLocation":
    "OpenBot نمی‌تواند به‌روزرسانی‌ها را از این مکان نصب کند. OpenBot را ترک کنید. در Finder، OpenBot را به پوشه Applications بکشید (اگر قبلاً آنجاست، آن را به بیرون بکشید و دوباره داخل کنید). سپس OpenBot را باز کرده و دوباره آپدیت را نصب کنید.",
  "error.update.appImageMissing":
    "OpenBot نمی‌تواند به‌روز رسانی را نصب کند زیرا فایل AppImage آن جابجا شده، نام آن تغییر کرده یا جایگزین شده است. از OpenBot خارج شوید، سپس فایل AppImage را دوباره باز کنید.",
  "error.update.appImageReadOnly":
    "OpenBot نمی‌تواند به‌روز رسانی‌ها را در پوشه فایل AppImage خود نصب کند. از OpenBot خارج شوید، فایل AppImage را به پوشه ای در پوشه اصلی خود منتقل کنید، سپس آن را باز کنید و دوباره به‌روز رسانی را نصب کنید.",
  "error.update.remoteDisabled": "به‌روزرسانی‌های مدیران سرور در این رایانه غیرفعال هستند.",
  "error.update.restartStarted": "OpenBot در حال راه‌اندازی مجدد برای نصب به‌روز رسانی است.",
  "error.update.alreadyRestarting": "OpenBot در حال راه‌اندازی مجدد است.",
} as const satisfies PartialTranslation<typeof source>;
