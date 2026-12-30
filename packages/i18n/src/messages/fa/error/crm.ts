import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/crm";

export const messages = {
  "error.crm.serverTooOld":
    "این سرور از CRM پشتیبانی نمی‌کند. OpenBot را روی رایانه‌ای که آن را اجرا می‌کند به‌روزرسانی کنید.",
  "error.crm.tooLargeToSend": "این صفحه CRM برای ارسال به این کلاینت بیش از حد بزرگ است.",
  "error.crm.customerMissing": "این مشتری دیگر وجود ندارد.",
  "error.crm.planMissing": "این طرح دیگر وجود ندارد.",
  "error.crm.paymentMissing": "این پرداخت دیگر وجود ندارد.",
  "error.crm.tagMissing": "این برچسب دیگر وجود ندارد.",
  "error.crm.statusMissing": "این وضعیت دیگر وجود ندارد.",
  "error.crm.proposalMissing": "این پیشنهاد دیگر وجود ندارد یا قبلاً درباره آن تصمیم گرفته شده است.",
  "error.crm.tagExists": "برچسبی با این نام از قبل وجود دارد.",
  "error.crm.statusExists": "وضعیتی با این نام از قبل وجود دارد.",
  "error.crm.builtinStatus": "نمی‌توانید وضعیت داخلی را تغییر نام دهید یا حذف کنید.",
  "error.crm.tooManyStatuses": "تعداد وضعیت‌های CRM به حداکثر رسیده است. ابتدا یک وضعیت را حذف کنید.",
  "error.crm.tooManyTags": "تعداد برچسب‌های CRM به حداکثر رسیده است. ابتدا یک برچسب را حذف کنید.",
  "error.crm.tooManyPlans": "تعداد طرح‌های این مشتری به حداکثر رسیده است. ابتدا یک طرح را حذف کنید.",
  "error.crm.paymentPaid": "این پرداخت انجام شده است. ابتدا آن را به‌عنوان پرداخت‌نشده علامت بزنید.",
  "error.crm.splitTotal": "مجموع بخش‌ها باید با مبلغ پرداخت برابر باشد.",
  "error.crm.planEndsBeforeStart": "تاریخ پایان طرح نمی‌تواند پیش از تاریخ شروع آن باشد.",
  "error.crm.currencyInUse": "نمی‌توانید ارز مشتری‌ای را که طرح یا پرداخت دارد تغییر دهید.",
  "error.crm.badCursor": "این صفحه دیگر معتبر نیست. فهرست را دوباره بارگذاری کنید.",
  "error.crm.invalidChange": "این تغییر معتبر نیست.",
  "error.crm.agentNotAllowed":
    "این عامل نمی‌تواند از CRM استفاده کند. مالک یا مدیر می‌تواند دسترسی آن را فعال کند: صفحه CRM را باز کنید، روی «پیشنهادها» کلیک کنید، دکمه دارای تعداد عامل‌ها را بزنید و این عامل را فعال کنید.",
  "error.crm.tooManyProposals":
    "تعداد پیشنهادهای در انتظار تصمیم بیش از حد است. صبر کنید تا کسی درباره آن‌ها تصمیم بگیرد.",
  "error.crm.amountInvalid": "مبلغ را به‌صورت عدد وارد کنید، مانند 129.00.",
  "error.crm.amountDecimals": "مبلغ برای {currency} تعداد ارقام اعشار بیش از حد مجاز دارد.",
  "error.crm.fieldPrivate": "این فیلد خصوصی است. عامل‌ها نمی‌توانند آن را بخوانند یا بر اساس آن فیلتر کنند.",
  "error.crm.sourceOwned":
    "این ردیف توسط Stripe مدیریت می‌شود. آن را در Stripe تغییر دهید؛ CRM این تغییر را در همگام‌سازی بعدی دریافت می‌کند.",
  "error.crm.sourceConnected": "Stripe از قبل به این CRM متصل است.",
  "error.crm.sourceMissing": "این اتصال Stripe دیگر وجود ندارد.",
  "error.crm.sourceSecretKey":
    "این یک کلید مخفی است که می‌تواند حساب Stripe شما را تغییر دهد. یک کلید محدود فقط با دسترسی خواندن بسازید.",
  "error.crm.sourceInvalidKey": "Stripe این کلید را نمی‌پذیرد. کلید محدود را دوباره کپی کنید.",
  "error.crm.sourcePermission":
    "این کلید نمی‌تواند مشتری‌ها، فاکتورها، اشتراک‌ها، رویدادها و محصولات را بخواند. دسترسی خواندن را برای آن‌ها فعال کنید.",
  "error.crm.sourceRateLimited": "درخواست‌های بیش از حدی به Stripe ارسال شد. یک دقیقه دیگر دوباره تلاش کنید.",
  "error.crm.sourceNetwork": "OpenBot نمی‌تواند به Stripe متصل شود. اتصال اینترنت را بررسی کنید.",
  "error.crm.sourceFailed": "Stripe پاسخی ارسال کرد که OpenBot نمی‌تواند آن را بخواند. بعداً دوباره تلاش کنید.",
  "error.crm.sourceKeySaveFailed": "OpenBot نمی‌تواند کلید Stripe را روی این رایانه ذخیره کند.",
  "error.crm.off": "CRM خاموش است. مالک یا مدیر می‌تواند آن را در تنظیمات سرور > آزمایشی فعال کند.",
  "error.crm.settingsSaveFailed": "OpenBot نمی‌تواند تنظیمات CRM را روی این سرور ذخیره کند.",
} as const satisfies PartialTranslation<typeof source>;
