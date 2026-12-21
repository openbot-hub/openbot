import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/messaging";

export const messages = {
  "messaging.help.invalid_token":
    "Slack دیگر OpenBot را در این فضای کاری نمی پذیرد. ممکن است حذف نصب شده باشد. دوباره فضای کاری را وصل کنید.",
  "messaging.help.secret_storage_unavailable":
    "OpenBot نمی‌تواند توکن‌های ذخیره شده در این رایانه را بخواند. فضای کاری را جدا کنید، سپس آن را دوباره وصل کنید.",
  "messaging.help.relay_unavailable":
    "OpenBot نمی‌تواند رویدادهای Slack را در این رایانه دریافت کند. وارد شوید، در تنظیمات سرور نامی به این رایانه بدهید و OpenBot را باز نگه دارید.",
  "messaging.help.not_linked": "این فضای کاری به این سرور مرتبط نیست. برای پیوند مجدد آن را انتخاب کنید.",
  "messaging.discordHelp.invalid_token":
    "Discord دیگر OpenBot را در این سرور Discord نمی پذیرد. ممکن است حذف شده باشد. سرور Discord را دوباره وصل کنید.",
  "messaging.discordHelp.secret_storage_unavailable":
    "OpenBot نمی‌تواند توکن‌های ذخیره شده در این رایانه را بخواند. سرور Discord را قطع کنید، سپس آن را دوباره وصل کنید.",
  "messaging.discordHelp.relay_unavailable":
    "OpenBot نمی‌تواند رویدادهای Discord را در این رایانه دریافت کند. وارد شوید، در تنظیمات سرور نامی به این رایانه بدهید و OpenBot را باز نگه دارید.",
  "messaging.discordHelp.not_linked":
    "این سرور Discord به این سرور OpenBot متصل نیست. برای پیوند مجدد آن را انتخاب کنید.",
} as const satisfies PartialTranslation<typeof source>;
