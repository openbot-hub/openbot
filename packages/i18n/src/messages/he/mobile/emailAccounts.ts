import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/emailAccounts";

export const messages = {
  "mobile.emailAccounts.signIn.microsoft": "כניסה עם Microsoft",
  "mobile.emailAccounts.signIn.waiting": "יש להשלים את הכניסה בדף של Microsoft בדפדפן.",
  "mobile.emailAccounts.signIn.pasteRequired":
    "הדף האחרון של Microsoft לא נטען. זה תקין. יש להעתיק את הכתובת המלאה שלו ולהדביק אותה כאן.",
  "mobile.emailAccounts.signIn.failed": "הכניסה עם Microsoft לא הצליחה. יש לנסות שוב.",
  "mobile.emailAccounts.signIn.ended": "Microsoft סיימה את הכניסה לתיבת הדואר הזו. יש להיכנס מחדש כדי לקבל דואר חדש.",
} as const satisfies PartialTranslation<typeof source>;
