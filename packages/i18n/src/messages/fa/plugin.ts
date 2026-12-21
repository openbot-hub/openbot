import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/plugin";

export const messages = {
  "plugin.link.website": "وب‌سایت",
  "plugin.link.privacyPolicy": "سیاست حریم خصوصی",
  "plugin.link.terms": "شرایط استفاده",
  "plugin.copyLink": "کپی پیوند",
  "plugin.askPrompt": "از {name} بپرسید: {prompt}",
  "plugin.section.skills": "مهارت‌ها",
  "plugin.section.information": "اطلاعات",
  "plugin.info.developer": "توسعه دهنده",
  "plugin.info.category": "دسته‌بندی",
  "plugin.info.version": "نسخه",
  "plugin.uninstallDialog.title": "{name} را قطع کنید؟",
  "plugin.uninstallDialog.description":
    "با این کار آنچه {name} روی این رایانه نصب شده است حذف می‌کند. هیچ چیز دیگری در این میزبان یا این عامل تغییر نمی‌کند.",
  "plugin.uninstallDialog.confirm": "قطع اتصال",
  "plugin.uninstallDialog.appsLabel": "برنامه‌های حذف، {number}",
  "plugin.uninstallDialog.appsTitle": "برنامه‌ها از این میزبان حذف شدند",
  "plugin.uninstallDialog.appsNote":
    "ابزارهای آنها دیگر در دسترس نیستند و هر گونه ورود به سیستم OpenBot که برای آنها ذخیره شده باشد فراموش می شود.",
  "plugin.uninstallDialog.skillsLabel": "مهارت‌های حذف، {number}",
  "plugin.uninstallDialog.skillsTitle": "مهارت‌های حذف شده از {agentName}",
} as const satisfies PartialTranslation<typeof source>;
