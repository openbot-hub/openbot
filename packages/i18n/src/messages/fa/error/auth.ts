import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/auth";

export const messages = {
  "error.auth.serviceUnavailable":
    "OpenBot نتوانست به سرویس حساب وصل شود. بررسی کنید که API در حال اجرا باشد و دوباره امتحان کنید.",
  "error.auth.sessionTimeout": "OpenBot به‌موقع پاسخ نداد. اتصال اینترنت خود را بررسی کنید و دوباره امتحان کنید.",
  "error.auth.networkBlocked":
    "فایروال یا پراکسی شبکه مانع اتصال OpenBot به {host} شد. از مدیر شبکه بخواهید دسترسی به {host} را مجاز کند و دوباره امتحان کنید.",
  "error.auth.signInFirst": "ابتدا به OpenBot وارد شوید.",
  "error.auth.signInRequired": "ورود به حساب لازم است.",
  "error.auth.chatColorUnavailable": "سرویس حساب هنوز از رنگ گفت‌وگو پشتیبانی نمی‌کند. بعداً دوباره امتحان کنید.",
  "error.auth.accountChangedDuringRegister": "در زمان ثبت این سرور، حسابی که وارد آن شده بودید تغییر کرد.",
  "error.auth.hostCredentialUnavailable": "اطلاعات احراز هویت میزبان راه دور در دسترس نیست. میزبان را دوباره ثبت کنید.",
  "error.auth.codeNotVerified": "کد ورود تأیید نشد.",
  "error.auth.serviceError": "سرویس حساب خطایی گزارش کرد.",
  "error.auth.serviceUnreachable":
    "OpenBot نتوانست به سرویس حساب وصل شود. اتصال خود را بررسی کنید و دوباره امتحان کنید.",
  "error.auth.serviceTimeout": "سرویس حساب به‌موقع پاسخ نداد. دوباره امتحان کنید.",
  "error.auth.serviceStatus": "سرویس حساب خطای {status} را گزارش کرد. بعداً دوباره امتحان کنید.",
  "error.auth.invalidHostedServer": "سرویس حساب یک سرور میزبانی‌شدهٔ نامعتبر برگرداند.",
  "error.auth.invalidServerClaim": "سرویس حساب یک درخواست ثبت مالکیت سرور نامعتبر برگرداند.",
  "error.auth.invalidAccountDeletion": "سرویس حساب وضعیت نامعتبری برای حذف حساب برگرداند.",
  "error.auth.codeNotSent": "OpenBot نتوانست کد ورود را ارسال کند.",
  "error.auth.emailUndeliverable": "ایمیل به این نشانی تحویل نشد. نشانی را بررسی کنید یا از ایمیل دیگری استفاده کنید.",
  "error.auth.hostedServerSessionProtected": "اتصال نشست این سرور قطع نمی‌شود. برای حذف سرور، بخش صورتحساب را باز کنید.",
  "error.auth.deliveryTimeout":
    "OpenBot نتوانست تحویل را به‌موقع تأیید کند. ممکن است کد هنوز برسد. پیش از ارسال مجدد، وضعیت تحویل را بررسی کنید.",
  "error.auth.deliveryInterrupted":
    "اتصال پیش از تأیید تحویل قطع شد. برای جلوگیری از ارسال کد تکراری، وضعیت تحویل را بررسی کنید.",
  "error.auth.deliveryUnknown":
    "OpenBot نتوانست تأیید کند که کد ورود ارسال شده است. پیش از ارسال دوباره، وضعیت تحویل را بررسی کنید.",
  "error.auth.companySignInFailed": "ورود سازمانی کامل نشد. دوباره امتحان کنید.",
  "error.auth.companySignInCancelled": "ورود سازمانی لغو شد.",
  "error.auth.companySignInTimeout": "ورود به سیستم شرکت خیلی طول کشید. دوباره صفحه ورود به سیستم را باز کنید.",
  "error.auth.companySignInRefused": "ورود به سیستم در شرکت شما لغو یا رد شد.",
  "error.auth.companySignInDomainMismatch": "حساب شرکت یک ایمیل در دامنه ای دارد که در راه‌اندازی نیست.",
  "error.auth.companySignInAccountDisabled": "شرکت شما این حساب را خاموش کرده است. از مدیر خود بپرسید",
  "error.auth.companySignInOff": "ورود به سیستم شرکت برای این ایمیل غیرفعال است.",
  "error.auth.companySignInEmailMissing": "حساب شرکت شما یک آدرس ایمیل تأیید شده ارائه نکرده است.",
  "error.auth.companySignInUnavailable": "این OpenBot نمی‌تواند مرورگری را برای ورود به سیستم شرکت باز کند.",
  "error.auth.companySignInProviderRejected": "ارائه دهنده شناسه مشتری یا راز را نپذیرفت.",
  "error.auth.companySignInTokenInvalid": "ارائه‌دهنده ورود به سیستمی داده است که OpenBot نمی‌تواند آن را بررسی کند.",
  "error.auth.companySignInProviderUnreachable": "ارائه دهنده ورود به سیستم شرکت پاسخی نداد.",
  "error.auth.companySignInDomainTaken": "یکی از این دامنه‌ها قبلاً از طریق سرور دیگری وارد سیستم می شود.",
  "error.auth.companySignInNoServer": "قبل از راه‌اندازی ورود به سیستم، این سرور را راه‌اندازی کنید.",
} as const satisfies PartialTranslation<typeof source>;
