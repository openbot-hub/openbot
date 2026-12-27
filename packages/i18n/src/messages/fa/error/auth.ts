import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/auth";

export const messages = {
  "error.auth.serviceUnavailable":
    "OpenBot نتوانست به سرویس حساب دسترسی پیدا کند. بررسی کنید که API در حال اجرا باشد و سپس دوباره تلاش کنید.",
  "error.auth.sessionTimeout": "OpenBot به‌موقع پاسخ نداد. اتصال اینترنت خود را بررسی کنید و سپس دوباره تلاش کنید.",
  "error.auth.networkBlocked":
    "یک فایروال یا پراکسی در این شبکه مانع دسترسی OpenBot به {host} شد. از مدیر شبکه خود بخواهید دسترسی به {host} را مجاز کند و سپس دوباره تلاش کنید.",
  "error.auth.signInFirst": "ابتدا وارد OpenBot شوید.",
  "error.auth.signInRequired": "ورود لازم است.",
  "error.auth.chatColorUnavailable": "سرویس حساب هنوز از رنگ چت پشتیبانی نمی‌کند. بعداً دوباره تلاش کنید.",
  "error.auth.accountChangedDuringRegister": "حساب واردشده هنگام ثبت این سرور تغییر کرد.",
  "error.auth.hostCredentialUnavailable": "اعتبارنامه میزبان راه دور در دسترس نیست. میزبان را دوباره ثبت کنید.",
  "error.auth.codeNotVerified": "تأیید کد ورود ممکن نشد.",
  "error.auth.earlierCodeExpired": "این کد منقضی شده است. از کد موجود در جدیدترین ایمیل خود استفاده کنید.",
  "error.auth.serviceError": "سرویس حساب یک خطا برگرداند.",
  "error.auth.serviceUnreachable":
    "OpenBot نتوانست به سرویس حساب دسترسی پیدا کند. اتصال خود را بررسی کنید و سپس دوباره تلاش کنید.",
  "error.auth.serviceTimeout": "سرویس حساب به‌موقع پاسخ نداد. دوباره تلاش کنید.",
  "error.auth.serviceStatus": "سرویس حساب خطایی برگرداند ({status}). بعداً دوباره تلاش کنید.",
  "error.auth.invalidHostedServer": "سرویس حساب یک سرور میزبانی‌شده نامعتبر برگرداند.",
  "error.auth.invalidServerClaim": "سرویس حساب اطلاعات ثبت سرور نامعتبری برگرداند.",
  "error.auth.invalidAccountDeletion": "سرویس حساب وضعیت نامعتبری برای حذف حساب برگرداند.",
  "error.auth.codeNotSent": "OpenBot نتوانست کد ورود را ارسال کند.",
  "error.auth.emailUndeliverable":
    "ایمیل به این نشانی تحویل داده نشد و برگشت خورد. نشانی را بررسی کنید یا از ایمیل دیگری استفاده کنید.",
  "error.auth.hostedServerSessionProtected":
    "قطع اتصال نشست این سرور ممکن نیست. برای حذف سرور، بخش «صورت‌حساب» را باز کنید.",
  "error.auth.deliveryTimeout":
    "OpenBot نتوانست به‌موقع تحویل کد را تأیید کند. ممکن است کد همچنان برسد؛ پیش از ارسال دوباره، وضعیت تحویل را بررسی کنید.",
  "error.auth.deliveryInterrupted":
    "پیش از آنکه OpenBot تحویل را تأیید کند، اتصال قطع شد. برای جلوگیری از ارسال کد دیگر، وضعیت تحویل را بررسی کنید.",
  "error.auth.deliveryUnknown":
    "OpenBot نتوانست تأیید کند که آیا کد ورود ارسال شده است یا نه. پیش از ارسال دوباره، وضعیت تحویل را بررسی کنید.",
  "error.auth.companySignInFailed": "ورود سازمانی کامل نشد. دوباره تلاش کنید.",
  "error.auth.companySignInCancelled": "ورود سازمانی لغو شد.",
  "error.auth.companySignInTimeout": "ورود سازمانی بیش از حد طول کشید. صفحه ورود را دوباره باز کنید.",
  "error.auth.companySignInRefused": "ورود در سازمان شما لغو یا رد شد.",
  "error.auth.companySignInDomainMismatch": "حساب سازمانی دارای ایمیلی با دامنه‌ای است که در تنظیمات تعریف نشده است.",
  "error.auth.companySignInAccountDisabled": "سازمان شما این حساب را غیرفعال کرده است. از مدیر سیستم خود پیگیری کنید.",
  "error.auth.companySignInOff": "ورود سازمانی برای این ایمیل غیرفعال است.",
  "error.auth.companySignInEmailMissing": "حساب سازمانی شما یک نشانی ایمیل تأییدشده ارائه نکرد.",
  "error.auth.companySignInUnavailable": "این نسخه از OpenBot نمی‌تواند مرورگری برای ورود سازمانی باز کند.",
  "error.auth.companySignInProviderRejected": "ارائه‌دهنده شناسه کلاینت یا کلید محرمانه را نپذیرفت.",
  "error.auth.companySignInTokenInvalid": "ارائه‌دهنده اطلاعات ورودی داد که OpenBot نمی‌تواند آن را بررسی کند.",
  "error.auth.companySignInProviderUnreachable": "ارائه‌دهنده ورود سازمانی پاسخ نداد.",
  "error.auth.companySignInDomainTaken": "یکی از این دامنه‌ها از قبل از طریق سرور دیگری وارد می‌شود.",
  "error.auth.companySignInNoServer": "پیش از تنظیم ورود سازمانی، این سرور را اجرا کنید.",
  "error.auth.browserExtensionNotListed":
    "OpenBot این افزونه مرورگر را نمی‌شناسد. روی «لغو» کلیک کنید و OpenBot را از Chrome Web Store نصب کنید. تنها در صورتی از کد ایمیل استفاده کنید که این افزونه مرورگر را از مخزن GitHub مربوط به OpenBot دریافت کرده‌اید.",
} as const satisfies PartialTranslation<typeof source>;
