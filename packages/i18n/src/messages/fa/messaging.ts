import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/messaging";

export const messages = {
  "messaging.help.invalid_token":
    "Slack دیگر OpenBot را در این فضای کار نمی‌پذیرد. ممکن است حذف نصب شده باشد. فضای کار را دوباره متصل کنید.",
  "messaging.help.secret_storage_unavailable":
    "OpenBot نمی‌تواند توکن‌های ذخیره‌شده را در این رایانه بخواند. اتصال فضای کار را قطع کنید و سپس دوباره آن را متصل کنید.",
  "messaging.help.relay_unavailable":
    "OpenBot نمی‌تواند رویدادهای Slack را در این رایانه دریافت کند. وارد شوید، در «تنظیمات سرور» برای این رایانه نامی انتخاب کنید و OpenBot را باز نگه دارید.",
  "messaging.help.not_linked":
    "این فضای کار به این سرور پیوند داده نشده است. برای پیوند دادن آن، «اتصال مجدد» را انتخاب کنید.",
  "messaging.discordHelp.invalid_token":
    "Discord دیگر OpenBot را در این سرور Discord نمی‌پذیرد. ممکن است برداشته شده باشد. سرور Discord را دوباره متصل کنید.",
  "messaging.discordHelp.secret_storage_unavailable":
    "OpenBot نمی‌تواند توکن‌های ذخیره‌شده را در این رایانه بخواند. اتصال سرور Discord را قطع کنید و سپس دوباره آن را متصل کنید.",
  "messaging.discordHelp.relay_unavailable":
    "OpenBot نمی‌تواند رویدادهای Discord را در این رایانه دریافت کند. وارد شوید، در «تنظیمات سرور» برای این رایانه نامی انتخاب کنید و OpenBot را باز نگه دارید.",
  "messaging.discordHelp.not_linked":
    "این سرور Discord به این سرور OpenBot پیوند داده نشده است. برای پیوند دادن آن، «اتصال مجدد» را انتخاب کنید.",
} as const satisfies PartialTranslation<typeof source>;
