import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/computerUse";

export const messages = {
  "status.computerUse.driverNotStarted": "درایور کنترل رایانه راه‌اندازی نشد. {reason}",
  "status.computerUse.driverStoppedBeforeAnswer": "درایور کنترل رایانه پیش از آنکه بتواند پاسخ دهد متوقف شد.",
  "status.computerUse.driverNoAnswer": "درایور کنترل رایانه پاسخ نداد. {reason}",
  "status.computerUse.driverStopped": "درایور کنترل رایانه متوقف شد.",
  "status.computerUse.unsupported": "کنترل رایانه در macOS، Windows و Linux در دسترس است.",
  "status.computerUse.driverMissing": "این نسخه از OpenBot درایور کنترل رایانه ندارد.",
  "status.computerUse.inputRefused":
    "در این دسکتاپ، OpenBot نمی‌تواند در برنامه‌های دیگر تایپ یا کلیک کند. برای انجام کارها در وب‌سایت‌ها، از عامل بخواهید از مرورگر OpenBot استفاده کند.",
  "status.computerUse.progressActing": "در حال استفاده از یک برنامه در این رایانه…",
  "status.computerUse.progressDeciding": "در حال تصمیم‌گیری برای گام بعدی در برنامه…",
} as const satisfies PartialTranslation<typeof source>;
