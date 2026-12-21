import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/messaging";

export const messages = {
  "error.messaging.notConnected": "این فضای کاری Slack متصل نیست.",
  "error.messaging.unsupported": "این کامپیوتر نمی‌تواند به Slack متصل شود.",
  "error.messaging.relayUnavailable":
    "OpenBot نمی‌تواند رویدادهای Slack را در این رایانه دریافت کند. وارد شوید، به این رایانه یک نام بدهید و دوباره امتحان کنید.",
  "error.messaging.discordNotConnected": "این سرور Discord متصل نیست.",
  "error.messaging.discordUnsupported": "این کامپیوتر نمی‌تواند به Discord متصل شود.",
  "error.messaging.discordRelayUnavailable":
    "OpenBot نمی‌تواند رویدادهای Discord را در این رایانه دریافت کند. وارد شوید، به این رایانه یک نام بدهید و دوباره امتحان کنید.",
  "error.messaging.discordRolesUnsupported":
    "OpenBot هنوز نمی‌تواند نقش‌های Discord را فهرست کند. بعداً دوباره امتحان کنید.",
  "error.messaging.telegramNotConnected": "این چت Telegram متصل نیست.",
  "error.messaging.telegramUnsupported": "این کامپیوتر نمی‌تواند به Telegram متصل شود.",
  "error.messaging.telegramRelayUnavailable":
    "OpenBot نمی‌تواند به Telegram در این رایانه برسد. وارد شوید، به این رایانه یک نام بدهید و دوباره امتحان کنید.",
  "error.messaging.telegramRelayUnreachable":
    "OpenBot نمی‌تواند از این رایانه به سرویس خود متصل شود. اتصال اینترنت، VPN، پروکسی یا فایروال را بررسی کنید و دوباره امتحان کنید.",
  "error.messaging.telegramRelayCertificate":
    "OpenBot نمی‌تواند از طریق این رایانه به سرویس خود اتصال ایمن برقرار کند. نرم‌افزار امنیتی که ترافیک HTTPS یا تاریخ و زمان اشتباه در این رایانه را اسکن می کند، می تواند باعث این امر شود. آنها را بررسی کنید و دوباره امتحان کنید.",
  "error.messaging.telegramServiceUnavailable": "OpenBot اکنون نمی‌تواند Telegram را وصل کند. بعداً دوباره امتحان کنید.",
  "error.messaging.whatsappNotConnected": "این شماره WhatsApp متصل نیست.",
  "error.messaging.whatsappUnsupported": "این کامپیوتر نمی‌تواند به WhatsApp متصل شود.",
  "error.messaging.whatsappTooManySenders": "یک شماره WhatsApp می تواند تا 200 مخاطب و گروه را مجاز کند.",
  "error.messaging.whatsappNumberNotFound":
    "این شماره هیچ حساب WhatsApp ندارد. آن را با کد کشور آن، مانند +44 7700 900123 تایپ کنید.",
  "error.messaging.whatsappSenderNotFound": "این مخاطب یا گروه اکنون در لیست نیست.",
  "error.messaging.whatsappRequestEnded": "این درخواست به پایان رسید. از شخص بخواهید دوباره برای یک کد جدید بنویسد.",
  "error.messaging.whatsappAgentUnsupported": "این رایانه نمی‌تواند عامل WhatsApp را متصل کند.",
  "error.messaging.whatsappAgentAgentMissing": "این عامل در حال حاضر وجود ندارد. عامل دیگری انتخاب کنید",
  "error.messaging.whatsappAgentTokenRefused":
    "WhatsApp این کلید API را قبول نکرد. کلید را دوباره از WhatsApp → تنظیمات → نمایندگی‌ها کپی کنید یا یک کلید جدید بسازید.",
  "error.messaging.whatsappAgentUnreachable":
    "OpenBot اکنون نمی‌تواند به WhatsApp برسد. اتصال اینترنت را بررسی کنید و دوباره امتحان کنید.",
  "error.messaging.whatsappAgentLimit":
    "WhatsApp حداکثر 5 عامل را می دهد. یکی را در اینجا قطع کنید، سپس کلید جدید را وصل کنید.",
  "error.messaging.memoryLimit": "یک فضای کاری متصل می تواند حداکثر حافظه {limit} داشته باشد. اول یکی را حذف کنید",
} as const satisfies PartialTranslation<typeof source>;
