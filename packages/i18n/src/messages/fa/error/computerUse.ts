import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/computerUse";

export const messages = {
  "error.computerUse.noAppToDrag": "این بیلد OpenBot هیچ کاربردی برای کشیدن ندارد.",
  "error.computerUse.helpWindowChanged": "پنجره راهنمای مجوز قبل از شروع کشیدن تغییر کرد.",
  "error.computerUse.noAppToShow": "این بیلد OpenBot هیچ برنامه کاربردی برای نمایش ندارد.",
  "error.computerUse.noDriver": "این رایانه درایور استفاده از رایانه ندارد.",
  "error.computerUse.socketPathTooLong":
    "مسیر سوکت استفاده از کامپیوتر نویسه‌های {length} است و این سیستم به {limit} اجازه می‌دهد.",
  "error.computerUse.socketDirectoryNotDirectory": "دایرکتوری سوکت استفاده از کامپیوتر {path} یک دایرکتوری نیست.",
  "error.computerUse.socketDirectoryOtherOwner": "دایرکتوری سوکت استفاده از رایانه {path} متعلق به کاربر دیگری است.",
  "error.computerUse.socketDirectoryShared": "دایرکتوری سوکت استفاده از رایانه {path} برای سایر کاربران باز است.",
  "error.computerUse.socketNotReady": "در {seconds} ثانیه اتصال را قبول نکرد. {reason}",
  "error.computerUse.stoppedByUser":
    "کاربر استفاده از رایانه را برای این عامل متوقف کرد. در این نوبت دیگر از استفاده از رایانه استفاده نکنید.",
} as const satisfies PartialTranslation<typeof source>;
