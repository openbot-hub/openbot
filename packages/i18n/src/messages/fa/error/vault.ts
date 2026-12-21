import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.unavailable": "این رایانه هیچ حافظه مخفی ندارد، بنابراین Vault نمی‌تواند موارد را ذخیره کند.",
  "error.vault.unreadable": "فایل Vault قابل خواندن نیست. برای استفاده مجدد، Vault را بازنشانی کنید.",
  "error.vault.tooLarge": "طاق پر است برخی از موارد را حذف کنید، سپس دوباره امتحان کنید.",
  "error.vault.itemMissing": "این مورد دیگر در خزانه نیست.",
  "error.vault.valueTooLong": "یک مقدار خیلی طولانی است.",
  "error.vault.websiteInvalid": "آدرس وب سایت HTTP یا HTTPS را وارد کنید.",
  "error.vault.passwordRequired": "رمز عبور را وارد کنید.",
  "error.vault.twoStepKeyInvalid": "این یک کلید دو مرحله ای نیست. کلید راه‌اندازی یا لینک otpauth:// سایت را وارد کنید.",
  "error.vault.cardNumberInvalid": "یک شماره کارت معتبر وارد کنید.",
  "error.vault.securityCodeInvalid": "یک کد امنیتی 3 یا 4 رقمی وارد کنید.",
  "error.vault.expiryInvalid": "یک ماه و سال انقضا معتبر وارد کنید.",
  "error.vault.contactEmpty": "نام، آدرس، شماره تلفن یا آدرس ایمیل را وارد کنید.",
  "error.vault.contactMissing": "مخاطب صورت‌حساب دیگر در خزانه نیست.",
  "error.vault.apiKeyRequired": "یک کلید API وارد کنید.",
  "error.vault.apiKeyNameInvalid":
    "نام متغیری را با حروف بزرگ A-Z، اعداد و _ وارد کنید، که با یک حرف شروع می شود، مانند OPENAI_API_KEY.",
  "error.vault.apiKeyNameTaken": "Vault دارای یک کلید API با نام این متغیر است.",
  "error.vault.apiKeyAgentTaken": "عاملی که شما انتخاب کردید دارای یک کلید API با نام این متغیر است.",
  "error.vault.agentsRequired": "حداقل یک عامل را انتخاب کنید.",
  "error.vault.csvInvalid": "این فایل یک رمز عبور در قالب CSV نیست.",
  "error.vault.csvTooLarge": "فایل CSV خیلی بزرگ است.",
} as const satisfies PartialTranslation<typeof source>;
