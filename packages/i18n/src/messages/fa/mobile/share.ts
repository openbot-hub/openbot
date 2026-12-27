import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/share";

export const messages = {
  "mobile.share.signInTitle": "برای اشتراک‌گذاری وارد شوید",
  "mobile.share.signInDescription":
    "کد QR موجود در OpenBot روی رایانه خود را اسکن کنید. پس از آن می‌توانید عامل یا کانال دریافت‌کننده محتوای به اشتراک گذاشته‌شده را انتخاب کنید.",
  "mobile.share.reading": "در حال خواندن محتوای به اشتراک گذاشته‌شده…",
  "mobile.share.readFailedTitle": "خواندن محتوای به اشتراک گذاشته‌شده انجام نشد",
  "mobile.share.readFailed": "OpenBot نتوانست محتوای به اشتراک گذاشته‌شده را بخواند. آن را دوباره به اشتراک بگذارید.",
  "mobile.share.content": "برای اشتراک‌گذاری",
  "mobile.share.footer":
    "چت با قرار گرفتن این مورد در کادر پیام باز می‌شود. تا زمانی که خودتان ارسال نکنید، چیزی ارسال نمی‌شود.",
  "mobile.share.sendFooter": "OpenBot این مورد را ارسال می‌کند و سپس چت را باز می‌کند.",
  "mobile.share.lastUsed": "آخرین مورد استفاده‌شده",
  "mobile.share.noAgents": "هیچ عامل یا کانالی وجود ندارد",
  "mobile.share.chooseAgent": "یک چت انتخاب کنید",
  "mobile.share.action": "اشتراک‌گذاری با {name}",
  "mobile.share.extension.send": "ارسال",
  "mobile.share.extension.footer": "OpenBot همین حالا این مورد را ارسال می‌کند. برنامه باز نمی‌شود.",
  "mobile.share.extension.message": "افزودن پیام",
  "mobile.share.extension.sending": "در حال ارسال به {name}…",
  "mobile.share.extension.sent": "به {name} ارسال شد",
  "mobile.share.extension.failed": "OpenBot نتوانست این مورد را ارسال کند. برای ارسال آن، برنامه را باز کنید.",
  "mobile.share.extension.unconfirmed": "سرور پیام را تأیید نکرد. پیش از ارسال دوباره، چت را بررسی کنید.",
  "mobile.share.extension.openApp": "باز کردن OpenBot",
} as const satisfies PartialTranslation<typeof source>;
