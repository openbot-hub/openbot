import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/link";

export const messages = {
  "mobile.link.connectFailed": "OpenBot نتوانست متصل شود. دوباره تلاش کنید.",
  "mobile.link.invite.signInTitle": "برای پیوستن به این سرور وارد شوید",
  "mobile.link.invite.signInDescription":
    "کد QR را در OpenBot روی رایانه خود اسکن کنید. سپس می‌توانید دعوت‌نامه را بررسی کنید.",
  "mobile.link.invite.cancel": "لغو دعوت‌نامه",
  "mobile.link.pairing.title": "اتصال این تلفن",
  "mobile.link.pairing.alreadySignedIn": "شما هم‌اکنون وارد شده‌اید. پیش از اتصال حساب دیگر، از تنظیمات خارج شوید.",
  "mobile.link.pairing.description":
    "تنها در صورتی ادامه دهید که این لینک Mobile Connect را از رایانه خود درخواست کرده‌اید.",
  "mobile.link.pairing.accountService": "این لینک به سرویس حساب در {origin} متصل می‌شود، نه به سرویس حساب OpenBot.",
  "mobile.link.pairing.connect": "اتصال",
  "mobile.link.plugin.title": "باز کردن صفحه افزونه",
  "mobile.link.plugin.description": "این افزونه را در وب‌سایت OpenBot مشاهده کنید.",
  "mobile.link.plugin.openFailed": "باز کردن صفحه افزونه ممکن نشد.",
  "mobile.link.plugin.view": "مشاهده افزونه",
  "mobile.link.email.title": "این ایمیل را روی رایانه باز کنید",
  "mobile.link.email.description":
    "OpenBot در حال حاضر نمی‌تواند این ایمیل را روی این تلفن باز کند. می‌توانید آن را در مرورگر باز کنید.",
  "mobile.link.email.browser": "باز کردن در مرورگر",
  "mobile.link.email.openFailed": "باز کردن ایمیل در مرورگر ممکن نشد.",
  "mobile.link.unavailable.title": "لینک در دسترس نیست",
  "mobile.link.unavailable.description": "این لینک نامعتبر است، دیگر در دسترس نیست یا در موبایل پشتیبانی نمی‌شود.",
  "mobile.link.unavailable.home": "رفتن به صفحه اصلی",
  "mobile.link.template.signInTitle": "برای افزودن این عامل وارد شوید",
  "mobile.link.template.signInDescription":
    "کد QR را در OpenBot روی رایانه خود اسکن کنید. سپس می‌توانید عامل را پیش از افزودن بررسی کنید.",
  "mobile.link.template.loading": "در حال بارگذاری عامل…",
  "mobile.link.template.creator": "ساخته {name}",
  "mobile.link.template.section.instructions": "دستورالعمل‌ها",
  "mobile.link.template.section.skills": "مهارت‌ها",
  "mobile.link.template.section.noSkills": "مهارتی وجود ندارد.",
  "mobile.link.template.section.routines": "روتین‌ها",
  "mobile.link.template.section.noRoutines": "روتینی وجود ندارد.",
  "mobile.link.template.skill.local": "مهارت محلی (فقط SKILL.md)",
  "mobile.link.template.skill.marketplace": "مهارت فروشگاه، نسخه {version}",
  "mobile.link.template.server.title": "افزودن به سرور",
  "mobile.link.template.server.footer": "فقط سرورهایی نمایش داده می‌شوند که در آن‌ها مالک یا مدیر هستید.",
  "mobile.link.template.server.updateRequired": "برای افزودن عامل‌های اشتراکی، OpenBot را روی این سرور به‌روزرسانی کنید.",
  "mobile.link.template.server.none": "برای افزودن عامل اشتراکی باید مالک یا مدیر یک سرور باشید.",
  "mobile.link.template.install.action": "افزودن عامل",
  "mobile.link.template.install.pending": "در حال افزودن…",
  "mobile.link.template.install.failed": "افزودن عامل ممکن نشد.",
  "mobile.link.template.notFound.title": "عامل پیدا نشد",
  "mobile.link.template.notFound.description":
    "این عامل اشتراکی وجود ندارد یا سازنده آن را از حالت انتشار خارج کرده است.",
  "mobile.link.template.error.title": "بارگذاری عامل ممکن نشد",
  "mobile.link.template.error.loadFailed": "خواندن عامل اشتراکی ممکن نشد. دوباره تلاش کنید.",
  "mobile.link.template.error.unsupported":
    "این سرور نمی‌تواند عامل‌های اشتراکی را اضافه کند. OpenBot را روی رایانه‌ای که سرور روی آن اجرا می‌شود به‌روزرسانی کنید.",
  "mobile.link.mcpInstall.signInTitle": "برای افزودن این سرور MCP وارد شوید",
  "mobile.link.mcpInstall.signInDescription":
    "کد QR را در OpenBot روی رایانه خود اسکن کنید. سپس می‌توانید سرور MCP را پیش از افزودن بررسی کنید.",
  "mobile.link.mcpInstall.description": "یک لینک خارجی درخواست افزودن سرور MCP به نام {name} در نشانی {url} را دارد.",
  "mobile.link.mcpInstall.notSaved":
    "OpenBot تا زمانی که جزئیات را بررسی نکنید و در صفحه بعد روی «افزودن» نزنید، چیزی ذخیره نمی‌کند. تنها در صورتی ادامه دهید که به این لینک اعتماد دارید.",
  "mobile.link.mcpInstall.server.title": "افزودن به سرور",
  "mobile.link.mcpInstall.server.footer":
    "فقط سرورهایی نمایش داده می‌شوند که در آن‌ها می‌توانید سرورهای MCP را مدیریت کنید.",
  "mobile.link.mcpInstall.server.none":
    "نمی‌توانید در سرورهای خود سرور MCP اضافه کنید. از یک مالک یا مدیر بخواهید یا OpenBot را روی سرور به‌روزرسانی کنید.",
  "mobile.link.mcpInstall.refused.title": "افزودن این سرور MCP ممکن نیست",
  "mobile.link.mcpInstall.refused.config": "این لینک خراب است یا قالبی دارد که OpenBot نمی‌تواند آن را بخواند.",
  "mobile.link.mcpInstall.refused.name": "این لینک نام سرور معتبری ندارد.",
  "mobile.link.mcpInstall.refused.stdio":
    "این لینک درخواست اجرای یک دستور را دارد. لینک‌ها فقط می‌توانند سرورهای MCP از راه دور (HTTP) را اضافه کنند. برای افزودن یک دستور، سرور را به‌صورت دستی در تنظیمات سرور اضافه کنید.",
  "mobile.link.mcpInstall.refused.transport":
    "این لینک از روش انتقال SSE استفاده می‌کند. لینک‌ها فقط می‌توانند سرورهای MCP را اضافه کنند که از Streamable HTTP استفاده می‌کنند.",
  "mobile.link.mcpInstall.refused.credentials":
    "این لینک شامل هدرها یا متغیرهای محیطی، مانند کلیدها است. OpenBot آن‌ها را از لینک دریافت نمی‌کند. سرور را به‌صورت دستی اضافه کنید.",
  "mobile.link.mcpInstall.refused.url": "این لینک نشانی سرور http یا https معتبری ندارد.",
} as const satisfies PartialTranslation<typeof source>;
