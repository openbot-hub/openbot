import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/app";

export const messages = {
  "error.app.externalLinkProtocol": "فقط پیوندهای HTTP (S) می توانند در مرورگر خارجی باز شوند.",
  "error.app.notificationsUnsupported": "این سیستم از اعلان‌های دسکتاپ پشتیبانی نمی‌کند.",
  "error.app.notificationSettingsMissing": "این سیستم صفحه تنظیمات اعلان ندارد.",
  "error.app.notReady": "OpenBot هنوز آماده نیست.",
  "error.app.macSecureStorageUnavailable": "حافظه امن macOS در دسترس نیست.",
  "error.app.secretStorageUnavailable": "ذخیره‌سازی مخفی سیستم در دسترس نیست.",
  "error.app.remoteIdentityUnavailable": "هویت میزبان راه دور در دسترس نیست.",
  "error.app.iceServersMissing": "Remote Signal هنوز سرورهای ICE را عرضه نکرده است.",
  "error.app.finishLocalTest": "قبل از تعویض نمایشگر، آزمایش محلی را تمام کنید.",
  "error.app.windowBlockedBySecuritySoftware":
    "نرم‌افزار امنیتی این کامپیوتر احتمالا پنجره OpenBot را متوقف کرده است. در نرم‌افزار امنیتی خود، به عنوان مثال Kaspersky، OpenBot .exe را به عنوان یک برنامه قابل اعتماد اضافه کنید. سپس OpenBot را دوباره راه‌اندازی کنید.",
} as const satisfies PartialTranslation<typeof source>;
