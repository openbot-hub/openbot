import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/window";

export const messages = {
  "window.localHostTitle": "میزبان محلی OpenBot",
  "window.localClientTitle": "کلاینت محلی OpenBot",
  "window.computerUsePermissionTitle": "فعال کردن کنترل رایانه",
  "window.rendererStoppedTitle": "OpenBot از کار افتاد",
  "window.rendererStoppedBody": "پنجره چند بار متوقف شد. چت‌های شما ذخیره شده‌اند و عامل‌های شما به کارشان ادامه می‌دهند.",
  "window.rendererStoppedReload": "بارگذاری مجدد",
} as const satisfies PartialTranslation<typeof source>;
