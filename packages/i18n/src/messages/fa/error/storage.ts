import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/storage";

export const messages = {
  "error.storage.unsupported": "ذخیره‌سازی در این سرور پشتیبانی نمی‌شود.",
  "error.storage.agentMissing": "عامل وجود ندارد.",
  "error.storage.unreadableFile": "OpenBot نمی‌تواند {path} را بخواند. فایل آسیب دیده است.",
  "error.storage.studioToolsInUse":
    "App Studio در حال استفاده از ابزارهای خود است. پس از پایان کار آن دوباره تلاش کنید.",
} as const satisfies PartialTranslation<typeof source>;
