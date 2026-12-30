import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/site";

export const messages = {
  "status.site.protectedTitle": "صفحه محافظت‌شده",
  "status.site.passwordPrompt": "این صفحه به رمز عبور نیاز دارد.",
  "status.site.passwordLabel": "رمز عبور صفحه",
  "status.site.open": "باز کردن",
  "status.site.wrongPassword": "رمز عبور نادرست است.",
  "status.site.unsupported": "این مرورگر نمی‌تواند این صفحه را باز کند.",
  "status.site.showPassword": "نمایش رمز عبور",
  "status.site.hidePassword": "پنهان کردن رمز عبور",
  "status.site.encryptedNote": "این صفحه رمزنگاری شده است. تنها با رمز عبور می‌توان آن را باز کرد.",
  "status.site.publishDashboard": "آخرین نسخه «{title}» برای هر کسی که لینک را دارد منتشر شود؟",
  "status.site.publishLockedDashboard": "آخرین نسخه «{title}» با رمز عبور منتشر شود؟",
  "status.site.stopDashboard": "انتشار «{title}» متوقف شود؟",
  "status.site.deleteDashboard": "«{title}» برای همه اعضا حذف شود؟ این کار قابل بازگشت نیست.",
} as const satisfies PartialTranslation<typeof source>;
