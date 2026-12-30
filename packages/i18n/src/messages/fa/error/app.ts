import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/app";

export const messages = {
  "error.app.externalLinkProtocol": "فقط لینک‌های HTTP(S) می‌توانند در مرورگر خارجی باز شوند.",
  "error.app.notificationsUnsupported": "این سیستم از اعلان‌های دسکتاپ پشتیبانی نمی‌کند.",
  "error.app.notificationSettingsMissing": "این سیستم صفحه تنظیمات اعلان ندارد.",
  "error.app.notReady": "OpenBot آماده نیست.",
  "error.app.macSecureStorageUnavailable": "فضای ذخیره‌سازی امن macOS در دسترس نیست.",
  "error.app.secretStorageUnavailable": "فضای ذخیره‌سازی اطلاعات محرمانه سیستم در دسترس نیست.",
  "error.app.remoteIdentityUnavailable": "هویت میزبان راه‌دور در دسترس نیست.",
  "error.app.iceServersMissing": "Remote Signal هنوز سرورهای ICE را ارائه نکرده است.",
  "error.app.finishLocalTest": "پیش از جابه‌جایی نمایشگر، آزمایش محلی را به پایان برسانید.",
  "error.app.windowBlockedBySecuritySoftware":
    "احتمالاً نرم‌افزار امنیتی روی این رایانه پنجره OpenBot را مسدود کرده است. در نرم‌افزار امنیتی خود (برای مثال، Kaspersky)، فایل OpenBot.exe را به‌عنوان برنامه مورد اعتماد اضافه کنید و سپس OpenBot را دوباره اجرا کنید.",
  "error.app.fileWindowUnavailable":
    "OpenBot نمی‌تواند پنجره انتخاب فایل را باز کند، چون این دسکتاپ Linux نمی‌تواند تصاویر آن را بارگذاری کند. بسته bubblewrap را نصب یا ترمیم کنید و یک پورتال دسکتاپ دارای انتخاب‌گر فایل (برای مثال، xdg-desktop-portal-gtk) نصب کنید، سپس OpenBot را راه‌اندازی مجدد کنید.",
} as const satisfies PartialTranslation<typeof source>;
