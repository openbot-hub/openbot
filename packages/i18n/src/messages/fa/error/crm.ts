import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/crm";

export const messages = {
  "error.crm.serverTooOld": "این سرور از CRM پشتیبانی نمی‌کند. OpenBot را در رایانه ای که آن را اجرا می کند به‌روز کنید.",
  "error.crm.tooLargeToSend": "این صفحه CRM برای ارسال به این مشتری بسیار بزرگ است.",
  "error.crm.customerMissing": "این مشتری دیگر وجود ندارد.",
  "error.crm.planMissing": "این طرح دیگر وجود ندارد.",
  "error.crm.paymentMissing": "این پرداخت دیگر وجود ندارد.",
  "error.crm.tagMissing": "این برچسب دیگر وجود ندارد.",
  "error.crm.statusMissing": "این وضعیت دیگر وجود ندارد.",
  "error.crm.proposalMissing": "این پیشنهاد دیگر وجود ندارد یا قبلاً تصمیم گرفته شده بود.",
  "error.crm.tagExists": "برچسبی با این نام از قبل وجود دارد.",
  "error.crm.statusExists": "وضعیتی با این نام از قبل وجود دارد.",
  "error.crm.builtinStatus": "شما نمی توانید وضعیت داخلی را تغییر نام دهید یا حذف کنید.",
  "error.crm.tooManyStatuses": "CRM دارای حداکثر تعداد وضعیت است. ابتدا یک وضعیت را حذف کنید.",
  "error.crm.tooManyTags": "CRM دارای حداکثر تعداد برچسب است. ابتدا یک برچسب را حذف کنید.",
  "error.crm.tooManyPlans": "این مشتری حداکثر تعداد طرح‌ها را دارد. ابتدا یک طرح را حذف کنید",
  "error.crm.paymentPaid": "این پرداخت پرداخت می شود. ابتدا آن را به عنوان پرداخت نشده علامت بزنید.",
  "error.crm.splitTotal": "قطعات باید به مبلغ پرداختی اضافه شوند.",
  "error.crm.planEndsBeforeStart": "یک طرح نمی‌تواند قبل از شروع به پایان برسد.",
  "error.crm.currencyInUse": "شما نمی توانید واحد پول مشتری را که دارای طرح یا پرداخت است تغییر دهید.",
  "error.crm.badCursor": "این صفحه دیگر معتبر نیست. لیست را دوباره بارگذاری کنید.",
  "error.crm.invalidChange": "این تغییر معتبر نیست.",
  "error.crm.agentNotAllowed":
    "این عامل نمی‌تواند از CRM استفاده کند. یک مالک یا سرپرست می‌تواند به آن اجازه ورود دهد: صفحه CRM را باز کنید، روی پیشنهادات کلیک کنید، روی دکمه با تعداد عامل‌ها کلیک کنید و این عامل را روشن کنید.",
  "error.crm.tooManyProposals": "پیشنهادهای زیادی وجود دارد که منتظر تصمیم هستند. صبر کنید تا یک نفر تصمیم بگیرد.",
  "error.crm.amountInvalid": "مقدار را به صورت عدد بنویسید، مثلاً 129.00.",
  "error.crm.amountDecimals": "رقم برای {currency} تعداد اعشار بسیار زیادی دارد.",
  "error.crm.fieldPrivate": "این فیلد خصوصی است. عوامل نمی‌توانند آن را بخوانند یا با آن فیلتر کنند.",
  "error.crm.sourceOwned":
    "Stripe این ردیف را حفظ می کند. آن را در Stripe تغییر دهید. CRM تغییر را در همگام‌سازی بعدی دریافت می کند.",
  "error.crm.sourceConnected": "Stripe قبلاً به این CRM متصل است.",
  "error.crm.sourceMissing": "این اتصال Stripe دیگر وجود ندارد.",
  "error.crm.sourceSecretKey":
    "این یک کلید مخفی است که می تواند حساب Stripe شما را تغییر دهد. یک کلید محدود فقط با دسترسی خواندن بسازید.",
  "error.crm.sourceInvalidKey": "Stripe این کلید را نمی پذیرد. دوباره کلید محدود شده را کپی کنید.",
  "error.crm.sourcePermission":
    "این کلید نمی‌تواند مشتریان، فاکتورها، اشتراک‌ها، رویدادها و محصولات را بخواند. به آن دسترسی خواندن به آنها بدهید.",
  "error.crm.sourceRateLimited": "Stripe درخواست‌های زیادی دریافت کرد. یک دقیقه دیگر دوباره امتحان کنید.",
  "error.crm.sourceNetwork": "OpenBot نمی‌تواند به Stripe متصل شود. اتصال اینترنت را بررسی کنید.",
  "error.crm.sourceFailed": "Stripe پاسخی را ارسال کرد که OpenBot قادر به خواندن آن نیست. بعداً دوباره امتحان کنید.",
  "error.crm.sourceKeySaveFailed": "OpenBot نمی‌تواند کلید Stripe را در این رایانه ذخیره کند.",
  "error.crm.off": "CRM خاموش است. مالک یا سرپرست می‌تواند آن را در تنظیمات سرور > آزمایشی روشن کند.",
  "error.crm.settingsSaveFailed": "OpenBot نمی‌تواند تنظیمات CRM را در این سرور ذخیره کند.",
} as const satisfies PartialTranslation<typeof source>;
