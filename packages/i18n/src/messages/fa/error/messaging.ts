import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/messaging";

export const messages = {
  "error.messaging.notConnected": "این فضای کار Slack متصل نیست.",
  "error.messaging.unsupported": "این رایانه نمی‌تواند به Slack متصل شود.",
  "error.messaging.relayUnavailable":
    "OpenBot نمی‌تواند رویدادهای Slack را روی این رایانه دریافت کند. وارد شوید، برای این رایانه نامی انتخاب کنید و دوباره تلاش کنید.",
  "error.messaging.discordNotConnected": "این سرور Discord متصل نیست.",
  "error.messaging.discordUnsupported": "این رایانه نمی‌تواند به Discord متصل شود.",
  "error.messaging.discordRelayUnavailable":
    "OpenBot نمی‌تواند رویدادهای Discord را روی این رایانه دریافت کند. وارد شوید، برای این رایانه نامی انتخاب کنید و دوباره تلاش کنید.",
  "error.messaging.discordRolesUnsupported":
    "OpenBot هنوز نمی‌تواند نقش‌های Discord را فهرست کند. بعداً دوباره تلاش کنید.",
  "error.messaging.telegramNotConnected": "این چت Telegram متصل نیست.",
  "error.messaging.telegramUnsupported": "این رایانه نمی‌تواند به Telegram متصل شود.",
  "error.messaging.telegramRelayUnavailable":
    "OpenBot نمی‌تواند از این رایانه به Telegram دسترسی پیدا کند. وارد شوید، برای این رایانه نامی انتخاب کنید و دوباره تلاش کنید.",
  "error.messaging.telegramRelayUnreachable":
    "OpenBot نمی‌تواند از این رایانه به سرویس خود متصل شود. اتصال اینترنت، VPN، پروکسی یا فایروال را بررسی کنید و دوباره تلاش کنید.",
  "error.messaging.telegramRelayCertificate":
    "OpenBot نمی‌تواند از این رایانه اتصال امنی به سرویس خود برقرار کند. نرم‌افزارهای امنیتی که ترافیک HTTPS را اسکن می‌کنند یا نادرست بودن تاریخ و ساعت این رایانه ممکن است باعث این خطا شوند. آن‌ها را بررسی کنید و دوباره تلاش کنید.",
  "error.messaging.telegramServiceUnavailable":
    "OpenBot در حال حاضر نمی‌تواند Telegram را متصل کند. بعداً دوباره تلاش کنید.",
  "error.messaging.whatsappNotConnected": "این شماره WhatsApp متصل نیست.",
  "error.messaging.whatsappUnsupported": "این رایانه نمی‌تواند به WhatsApp متصل شود.",
  "error.messaging.whatsappTooManySenders": "هر شماره WhatsApp می‌تواند حداکثر به 200 مخاطب و گروه اجازه دهد.",
  "error.messaging.whatsappNumberNotFound":
    "این شماره حساب WhatsApp ندارد. آن را با کد کشور وارد کنید، مانند +44 7700 900123.",
  "error.messaging.whatsappSenderNotFound": "این مخاطب یا گروه اکنون در فهرست نیست.",
  "error.messaging.whatsappRequestEnded":
    "این درخواست به پایان رسید. از این شخص بخواهید برای دریافت کد جدید دوباره پیام بفرستد.",
  "error.messaging.whatsappAgentUnsupported": "این رایانه نمی‌تواند عامل WhatsApp را متصل کند.",
  "error.messaging.whatsappAgentAgentMissing": "این عامل دیگر وجود ندارد. عامل دیگری انتخاب کنید.",
  "error.messaging.whatsappAgentTokenRefused":
    "WhatsApp این کلید API را نپذیرفت. کلید را دوباره از WhatsApp > تنظیمات > عامل‌ها کپی کنید یا کلید جدیدی بسازید.",
  "error.messaging.whatsappAgentUnreachable":
    "OpenBot در حال حاضر نمی‌تواند به WhatsApp دسترسی پیدا کند. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.",
  "error.messaging.whatsappAgentLimit":
    "WhatsApp حداکثر اجازه 5 عامل را می‌دهد. اتصال یکی را در اینجا قطع کنید و سپس کلید جدید را متصل کنید.",
  "error.messaging.memoryLimit": "یک فضای کار متصل می‌تواند حداکثر {limit} حافظه داشته باشد. ابتدا یکی را حذف کنید.",
} as const satisfies PartialTranslation<typeof source>;
