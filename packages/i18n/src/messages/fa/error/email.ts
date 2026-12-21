import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/email";

export const messages = {
  "error.email.serverTooOld":
    "این سرور از ایمیل پشتیبانی نمی‌کند. OpenBot را در رایانه ای که آن را اجرا می کند به‌روز کنید.",
  "error.email.tooLargeToSend": "این ایمیل برای ارسال به این مشتری بسیار بزرگ است.",
  "error.email.auth": "سرور ایمیل این نام کاربری و رمز عبور را نمی پذیرد.",
  "error.email.appPassword":
    "این ارائه دهنده به گذرواژه برنامه نیاز دارد، نه رمز عبور عادی شما. یک رمز عبور برنامه در تنظیمات حساب خود ایجاد کنید و از آن در اینجا استفاده کنید.",
  "error.email.oauthOnly":
    "این ارائه دهنده فقط ورود به سیستم خود را می پذیرد، نه رمز عبور. OpenBot هنوز نمی‌تواند به آن متصل شود.",
  "error.email.network": "OpenBot نمی‌تواند به سرور ایمیل متصل شود. نام سرور، پورت و اتصال اینترنت را بررسی کنید.",
  "error.email.tls": "سرور ایمیل یک اتصال امن معتبر ارائه نکرده است. نام سرور و تنظیمات امنیتی را بررسی کنید.",
  "error.email.timeout": "سرور ایمیل به موقع جواب نداد. دوباره امتحان کنید.",
  "error.email.server": "سرور ایمیل این درخواست را رد کرد. بعداً دوباره امتحان کنید.",
  "error.email.keywords": "این سرور ایمیل نمی‌تواند برچسب‌ها را روی پیام‌ها نگه دارد.",
  "error.email.duplicate": "این قبلا وجود دارد.",
  "error.email.limit": "این سرور دارای حداکثر تعداد صندوق پستی است. قبل از اینکه دیگری را اضافه کنید یکی را حذف کنید.",
  "error.email.missing": "این دیگر وجود ندارد. نامه را دوباره بارگیری کنید.",
  "error.email.tooLarge": "فایل‌ها خیلی بزرگ هستند. ارسال فایل‌های کمتر یا فایل‌های کوچکتر.",
  "error.email.filesGone": "فایل‌های پیوست شده دیگر روی سرور نیستند. آنها را بردارید و دوباره وصل کنید.",
  "error.email.secretStorage": "OpenBot نمی‌تواند رمز عبور ایمیل را در این رایانه ذخیره کند.",
  "error.email.saveFailed": "OpenBot نمی‌تواند تنظیمات ایمیل را در این رایانه ذخیره کند.",
  "error.email.noReply": "مدل پاسخی ننوشت. دوباره امتحان کنید.",
} as const satisfies PartialTranslation<typeof source>;
