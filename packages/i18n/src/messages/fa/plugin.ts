import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/plugin";

export const messages = {
  "plugin.link.website": "وب‌سایت",
  "plugin.link.privacyPolicy": "سیاست حفظ حریم خصوصی",
  "plugin.link.terms": "شرایط استفاده از خدمات",
  "plugin.copyLink": "کپی لینک",
  "plugin.askPrompt": "از {name} بپرسید: {prompt}",
  "plugin.section.skills": "مهارت‌ها",
  "plugin.section.information": "اطلاعات",
  "plugin.info.developer": "توسعه‌دهنده",
  "plugin.info.category": "دسته‌بندی",
  "plugin.info.version": "نسخه",
  "plugin.uninstallDialog.title": "اتصال {name} قطع شود؟",
  "plugin.uninstallDialog.description":
    "این کار مواردی را که {name} روی این رایانه نصب کرده است برمی‌دارد. هیچ چیز دیگری در این میزبان یا این عامل تغییر نمی‌کند.",
  "plugin.uninstallDialog.confirm": "قطع اتصال",
  "plugin.uninstallDialog.appsLabel": "برنامه‌هایی که برداشته می‌شوند، {number}",
  "plugin.uninstallDialog.appsTitle": "برنامه‌هایی که از این میزبان برداشته می‌شوند",
  "plugin.uninstallDialog.appsNote":
    "ابزارهای آن‌ها دیگر در دسترس نخواهند بود و هر نشست ورودی که OpenBot برای آن‌ها نگه داشته بود فراموش می‌شود.",
  "plugin.uninstallDialog.skillsLabel": "مهارت‌هایی که برداشته می‌شوند، {number}",
  "plugin.uninstallDialog.skillsTitle": "مهارت‌هایی که از {agentName} برداشته می‌شوند",
} as const satisfies PartialTranslation<typeof source>;
