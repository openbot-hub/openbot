import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/appLock";

export const messages = {
  "mobile.appLock.title": "قفل برنامه",
  "mobile.appLock.method.pin": "کد PIN",
  "mobile.appLock.method.faceId": "Face ID",
  "mobile.appLock.method.touchId": "Touch ID",
  "mobile.appLock.method.phone": "قفل‌گشایی تلفن",
  "mobile.appLock.methods.title": "قفل‌گشایی با",
  "mobile.appLock.methods.footer":
    "کد PIN، {method} یا هر دو را فعال کنید. با این کار، وقتی از OpenBot خارج می‌شوید قفل می‌شود و هنگام بازگشت یکی از آن‌ها را می‌پرسد.",
  "mobile.appLock.methods.footerPinOnly":
    "کد PIN را فعال کنید. با این کار، وقتی از OpenBot خارج می‌شوید قفل می‌شود و هنگام بازگشت کد PIN را می‌پرسد.",
  "mobile.appLock.changePin": "تغییر کد PIN",
  "mobile.appLock.lockAfter.title": "قفل کردن OpenBot",
  "mobile.appLock.lockAfter.immediately": "بلافاصله",
  "mobile.appLock.lockAfter.minutes": { one: "پس از {count} دقیقه", other: "پس از {count} دقیقه" },
  "mobile.appLock.lockAfter.hours": { one: "پس از {count} ساعت", other: "پس از {count} ساعت" },
  "mobile.appLock.lockWithPhone": "هنگام قفل شدن تلفن",
  "mobile.appLock.lockAfter.footer":
    "زمان‌بندی از لحظه‌ای که از OpenBot خارج می‌شوید آغاز می‌شود. OpenBot هنگام راه‌اندازی دوباره همیشه قفل است.",
  "mobile.appLock.device.turnOnPrompt": "فعال کردن {method} برای OpenBot",
  "mobile.appLock.device.failed": "{method} تأیید نشد. دوباره تلاش کنید.",
  "mobile.appLock.device.unavailable": "ابتدا برای تلفن خود یک رمز عبور تنظیم کنید.",
  "mobile.appLock.pinSetup.title": "کد PIN",
  "mobile.appLock.pinSetup.enter": "یک کد PIN جدید 4 رقمی وارد کنید",
  "mobile.appLock.pinSetup.confirm": "کد PIN را دوباره وارد کنید",
  "mobile.appLock.pinSetup.mismatch": "کدهای PIN یکسان نیستند. دوباره تلاش کنید.",
  "mobile.appLock.pinSetup.saveFailed": "ذخیره کد PIN ناموفق بود. دوباره تلاش کنید.",
  "mobile.appLock.lock.title": "OpenBot قفل است",
  "mobile.appLock.lock.confirmTitle": "هویت خود را تأیید کنید",
  "mobile.appLock.lock.enterPin": "کد PIN خود را وارد کنید",
  "mobile.appLock.lock.unlockPrompt": "قفل‌گشایی OpenBot",
  "mobile.appLock.lock.useDevice": "استفاده از {method}",
  "mobile.appLock.lock.unlock": "قفل‌گشایی",
  "mobile.appLock.lock.wrongPin": "کد PIN نادرست است.",
  "mobile.appLock.lock.attemptsLeft": {
    one: "کد PIN نادرست است. {count} تلاش تا خروج از حساب باقی مانده است.",
    other: "کد PIN نادرست است. {count} تلاش تا خروج از حساب باقی مانده است.",
  },
  "mobile.appLock.lock.waitSeconds": {
    one: "تعداد تلاش‌ها بیش از حد بود. {count} ثانیه دیگر دوباره تلاش کنید.",
    other: "تعداد تلاش‌ها بیش از حد بود. {count} ثانیه دیگر دوباره تلاش کنید.",
  },
  "mobile.appLock.lock.waitMinutes": {
    one: "تعداد تلاش‌ها بیش از حد بود. {count} دقیقه دیگر دوباره تلاش کنید.",
    other: "تعداد تلاش‌ها بیش از حد بود. {count} دقیقه دیگر دوباره تلاش کنید.",
  },
  "mobile.appLock.lock.checkFailed": "بررسی کد PIN ناموفق بود. دوباره تلاش کنید.",
  "mobile.appLock.lock.pinMissing": "این تلفن کد PIN برای OpenBot ندارد. برای بازنشانی قفل برنامه، خارج شوید.",
  "mobile.appLock.lock.loadFailed": "خواندن تنظیمات قفل برنامه ناموفق بود.",
  "mobile.appLock.lock.retry": "تلاش دوباره",
  "mobile.appLock.lock.forgotPin": "کد PIN را فراموش کرده‌اید؟",
  "mobile.appLock.lock.signOut": "خروج",
  "mobile.appLock.lock.signOutTitle": "از OpenBot خارج شوید؟",
  "mobile.appLock.lock.signOutBody":
    "این کار قفل برنامه را حذف می‌کند و شما را از حساب در این تلفن خارج می‌کند. برای اتصال دوباره، یک کد جدید از OpenBot روی دسکتاپ خود اسکن کنید.",
  "mobile.appLock.lock.delete": "حذف رقم",
  "mobile.appLock.lock.progress": {
    one: "{count} رقم از 4 رقم وارد شده است",
    other: "{count} رقم از 4 رقم وارد شده است",
  },
} as const satisfies PartialTranslation<typeof source>;
