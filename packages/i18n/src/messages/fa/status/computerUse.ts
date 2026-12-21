import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/computerUse";

export const messages = {
  "status.computerUse.driverNotStarted": "درایور Computer Use شروع نشد. {reason}",
  "status.computerUse.driverStoppedBeforeAnswer": "درایور Computer Use قبل از اینکه بتواند پاسخ دهد متوقف شد.",
  "status.computerUse.driverNoAnswer": "درایور Computer Use پاسخ نداد. {reason}",
  "status.computerUse.driverStopped": "درایور استفاده از رایانه متوقف شد.",
  "status.computerUse.unsupported": "استفاده از رایانه در macOS، Windows و Linux موجود است.",
  "status.computerUse.driverMissing": "این ساخت از OpenBot فاقد درایور استفاده از رایانه است.",
  "status.computerUse.inputRefused":
    "در این دسکتاپ، OpenBot نمی‌تواند برنامه‌های دیگر را تایپ یا کلیک کند. برای انجام وظایف در وب سایت‌ها، از عامل بخواهید از مرورگر OpenBot استفاده کند.",
  "status.computerUse.progressActing": "با استفاده از یک برنامه در این رایانه…",
  "status.computerUse.progressDeciding": "تصمیم گیری برای مرحله بعدی در برنامه…",
} as const satisfies PartialTranslation<typeof source>;
