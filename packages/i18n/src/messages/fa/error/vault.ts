import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.unavailable": "این رایانه فضای ذخیره‌سازی محرمانه ندارد، بنابراین خزانه نمی‌تواند موارد را ذخیره کند.",
  "error.vault.unreadable": "فایل خزانه خواندنی نیست. برای استفاده دوباره، خزانه را بازنشانی کنید.",
  "error.vault.tooLarge": "خزانه پر است. چند مورد را حذف کنید، سپس دوباره تلاش کنید.",
  "error.vault.itemMissing": "این مورد دیگر در خزانه وجود ندارد.",
  "error.vault.valueTooLong": "یک مقدار بیش از حد طولانی است.",
  "error.vault.websiteInvalid": "یک نشانی وب‌سایت HTTP یا HTTPS وارد کنید.",
  "error.vault.passwordRequired": "یک رمز عبور وارد کنید.",
  "error.vault.twoStepKeyInvalid": "این کلید دومرحله‌ای نیست. کلید راه‌اندازی یا لینک otpauth:// سایت را وارد کنید.",
  "error.vault.cardNumberInvalid": "یک شماره کارت معتبر وارد کنید.",
  "error.vault.securityCodeInvalid": "یک کد امنیتی 3 یا 4 رقمی وارد کنید.",
  "error.vault.expiryInvalid": "ماه و سال انقضای معتبر وارد کنید.",
  "error.vault.contactEmpty": "یک نام، نشانی، شماره تلفن یا ایمیل وارد کنید.",
  "error.vault.contactMissing": "مخاطب صورت‌حساب دیگر در خزانه وجود ندارد.",
  "error.vault.apiKeyRequired": "یک کلید API وارد کنید.",
  "error.vault.apiKeyNameInvalid":
    "نام متغیری با حروف بزرگ A–Z، ارقام و _ وارد کنید که با حرف شروع شود، مانند OPENAI_API_KEY.",
  "error.vault.apiKeyNameTaken": "خزانه از قبل کلید API با این نام متغیر دارد.",
  "error.vault.apiKeyAgentTaken": "یکی از عامل‌هایی که انتخاب کردید از قبل کلید API با این نام متغیر دارد.",
  "error.vault.agentsRequired": "حداقل یک عامل انتخاب کنید.",
  "error.vault.csvInvalid": "این فایل خروجی رمز عبور با قالب CSV نیست.",
  "error.vault.csvTooLarge": "فایل CSV بیش از حد بزرگ است.",
  "error.vault.csvRowTooLarge":
    "یکی از موارد موجود در فایل CSV بزرگ‌تر از {size} KB است. یادداشت‌های آن را پاک کنید یا آن مورد را از فایل حذف کنید، سپس فایل را دوباره درون‌ریزی کنید.",
  "error.vault.csvListTooLarge":
    "این فایل تعداد بیش از حدی مورد ورود برای خزانه این سرور دارد، بنابراین هیچ موردی درون‌ریزی نشد. خزانه می‌تواند {limit} مورد از یک سرور نمایش دهد و اگر موارد یادداشت‌های طولانی داشته باشند، کمتر. فایلی با موارد کمتر یا یادداشت‌های کوتاه‌تر درون‌ریزی کنید.",
  "error.vault.csvListFull": {
    one: "خزانه {count} مورد ورود از این فایل را درون‌ریزی کرد و برای بقیه فضا ندارد. خزانه می‌تواند {limit} مورد از یک سرور نمایش دهد و اگر موارد یادداشت‌های طولانی داشته باشند، کمتر. چند مورد را حذف کنید، سپس فایل را دوباره درون‌ریزی کنید.",
    other:
      "خزانه {count} مورد ورود از این فایل را درون‌ریزی کرد و برای بقیه فضا ندارد. خزانه می‌تواند {limit} مورد از یک سرور نمایش دهد و اگر موارد یادداشت‌های طولانی داشته باشند، کمتر. چند مورد را حذف کنید، سپس فایل را دوباره درون‌ریزی کنید.",
  },
  "error.vault.csvPartlyImported": {
    one: "{reason} خزانه پیش از این خطا {count} مورد ورود را درون‌ریزی کرد. برای افزودن سایر موارد، فایل را دوباره درون‌ریزی کنید. خزانه از مواردی که از قبل دارد صرف‌نظر می‌کند.",
    other:
      "{reason} خزانه پیش از این خطا {count} مورد ورود را درون‌ریزی کرد. برای افزودن سایر موارد، فایل را دوباره درون‌ریزی کنید. خزانه از مواردی که از قبل دارد صرف‌نظر می‌کند.",
  },
} as const satisfies PartialTranslation<typeof source>;
