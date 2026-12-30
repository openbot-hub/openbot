import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/computerUse";

export const messages = {
  "error.computerUse.noAppToDrag": "این نسخه از OpenBot برنامه‌ای برای کشیدن ندارد.",
  "error.computerUse.helpWindowChanged": "پنجره راهنمای مجوز پیش از شروع کشیدن تغییر کرد.",
  "error.computerUse.noAppToShow": "این نسخه از OpenBot برنامه‌ای برای نمایش ندارد.",
  "error.computerUse.noDriver": "این رایانه درایور کنترل رایانه ندارد.",
  "error.computerUse.socketPathTooLong":
    "مسیر سوکت کنترل رایانه {length} کاراکتر است، اما این سیستم حداکثر {limit} کاراکتر را مجاز می‌داند.",
  "error.computerUse.socketDirectoryNotDirectory": "مسیر سوکت کنترل رایانه {path} یک پوشه نیست.",
  "error.computerUse.socketDirectoryOtherOwner": "پوشه سوکت کنترل رایانه {path} متعلق به کاربر دیگری است.",
  "error.computerUse.socketDirectoryShared": "پوشه سوکت کنترل رایانه {path} برای کاربران دیگر قابل دسترسی است.",
  "error.computerUse.socketNotReady": "در {seconds} ثانیه اتصال را نپذیرفت. {reason}",
  "error.computerUse.stoppedByUser":
    "کاربر کنترل رایانه را برای این عامل متوقف کرد. در این نوبت دیگر از کنترل رایانه استفاده نکنید.",
  "error.computerUse.pressUnconfirmed":
    "{detail}. برنامه این فشردن را تأیید نکرد، بنابراین ممکن است قبلاً اعمال شده باشد. پیش از آنکه دوباره فشار دهید، پنجره را بخوانید و نتیجه را بررسی کنید؛ برای مثال، صف چاپ.",
} as const satisfies PartialTranslation<typeof source>;
