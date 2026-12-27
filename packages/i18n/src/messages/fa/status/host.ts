import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/host";

export const messages = {
  "status.host.registered": "این OpenBot برای دسترسی WebRTC ثبت شد.",
  "status.host.keyRotated": "کلید سرور تغییر کرد. دستگاه‌های جفت‌شده همچنان جفت باقی می‌مانند.",
  "status.host.identityUpdated": "هویت سرور به‌روزرسانی شد.",
  "status.host.starting": "در حال راه‌اندازی میزبان WebRTC…",
  "status.host.ready": "این OpenBot برای اتصال‌های WebRTC آماده است.",
  "status.host.readyEmailSubject": "سرور OpenBot شما آماده است",
  "status.host.readyEmailTitle": "سرور شما آماده است",
  "status.host.readyEmailInstructions":
    "با این نشانی ایمیل وارد OpenBot شوید. سپس {name} را از فهرست سرورهای خود انتخاب کنید.",
  "status.host.readyEmailOpen": "رفتن به OpenBot",
  "status.host.readyEmailHelp": "نیاز به کمک دارید؟ به این ایمیل پاسخ دهید.",
  "status.host.readyEmailFooter": "این ایمیل را دریافت کرده‌اید چون یک سرور اختصاصی سفارش داده‌اید.",
  "status.host.signalLost": "سایر دستگاه‌ها اکنون به این OpenBot دسترسی ندارند. دوباره متصل می‌شود.",
  "status.host.stopping": "در حال خصوصی کردن این OpenBot…",
  "status.host.private": "این OpenBot خصوصی است.",
  "status.host.removed": "این OpenBot از حساب شما برداشته شد. برای اشتراک‌گذاری، آن را دوباره منتشر کنید.",
} as const satisfies PartialTranslation<typeof source>;
