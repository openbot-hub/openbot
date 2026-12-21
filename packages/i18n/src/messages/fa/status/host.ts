import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/host";

export const messages = {
  "status.host.registered": "این OpenBot را برای دسترسی به WebRTC ثبت کرد.",
  "status.host.keyRotated": "کلید سرور تغییر کرد دستگاه‌های جفت شده جفت می مانند.",
  "status.host.identityUpdated": "هویت سرور به‌روز شد.",
  "status.host.starting": "شروع میزبان WebRTC…",
  "status.host.ready": "این OpenBot برای اتصالات WebRTC آماده است.",
  "status.host.readyEmailSubject": "سرور OpenBot شما آماده است",
  "status.host.readyEmailTitle": "سرور شما آماده است",
  "status.host.readyEmailInstructions":
    "با این آدرس ایمیل وارد OpenBot شوید. سپس {name} را از لیست سرور خود انتخاب کنید.",
  "status.host.readyEmailOpen": "به OpenBot بروید",
  "status.host.readyEmailHelp": "به کمک نیاز دارید؟ به این ایمیل پاسخ دهید",
  "status.host.readyEmailFooter": "شما این ایمیل را دریافت کرده اید زیرا یک سرور سفارشی سفارش داده اید.",
  "status.host.signalLost": "دستگاه‌های دیگر اکنون نمی‌توانند به این OpenBot دسترسی پیدا کنند. دوباره وصل میشه",
  "status.host.stopping": "خصوصی کردن این OpenBot…",
  "status.host.private": "این OpenBot خصوصی است.",
  "status.host.removed": "این OpenBot از حساب شما حذف شد. برای اشتراک گذاری مجدد آن را منتشر کنید.",
} as const satisfies PartialTranslation<typeof source>;
