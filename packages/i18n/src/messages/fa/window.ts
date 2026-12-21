import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/window";

export const messages = {
  "window.localHostTitle": "میزبان محلی OpenBot",
  "window.localClientTitle": "مشتری محلی OpenBot",
  "window.computerUsePermissionTitle": "استفاده از رایانه را روشن کنید",
  "window.rendererStoppedTitle": "OpenBot از کار افتاد",
  "window.rendererStoppedBody":
    "پنجره چندین بار متوقف شد. چت‌های شما ذخیره می شوند و عامل‌ها شما به کار خود ادامه می دهند.",
  "window.rendererStoppedReload": "بارگیری دوباره",
} as const satisfies PartialTranslation<typeof source>;
