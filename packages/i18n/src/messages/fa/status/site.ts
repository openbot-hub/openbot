import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/site";

export const messages = {
  "status.site.protectedTitle": "صفحه محافظت شده",
  "status.site.passwordPrompt": "این صفحه نیاز به رمز عبور دارد.",
  "status.site.passwordLabel": "رمز عبور صفحه",
  "status.site.open": "باز",
  "status.site.wrongPassword": "رمز عبور صحیح نیست.",
  "status.site.unsupported": "این مرورگر نمی‌تواند این صفحه را باز کند.",
  "status.site.showPassword": "رمز عبور را نشان دهید",
  "status.site.hidePassword": "رمز عبور را مخفی کنید",
  "status.site.encryptedNote": "این صفحه رمزگذاری شده است. فقط رمز عبور می تواند آن را باز کند.",
  "status.site.publishDashboard": 'آخرین نسخه "{title}" را برای هر کسی که پیوند را دارد منتشر کنید؟',
  "status.site.publishLockedDashboard": "آخرین نسخه {title} را با رمز عبور منتشر کنید؟",
  "status.site.stopDashboard": "انتشار «{title}» متوقف شود؟",
  "status.site.deleteDashboard": "“{title}” برای همه اعضا حذف شود؟ شما نمی توانید این کار را لغو کنید.",
} as const satisfies PartialTranslation<typeof source>;
