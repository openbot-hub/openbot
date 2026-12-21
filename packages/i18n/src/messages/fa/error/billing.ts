import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/billing";

export const messages = {
  "error.billing.lifecycleFailed": "برنامه سرور قابل تغییر نیست. Billing را بازخوانی کنید و دوباره امتحان کنید.",
  "error.billing.confirmMismatch": "نام سرور را تایپ کنید تا حذف شود.",
  "error.billing.restartBusy": "سرور اکنون نمی‌تواند راه‌اندازی مجدد شود. یک دقیقه دیگر دوباره امتحان کنید.",
  "error.billing.restartUnavailable": "این سرور نمی‌تواند از اینجا راه‌اندازی مجدد شود. با پشتیبانی تماس بگیرید.",
  "error.billing.planRequired": "طرح این سرور به پایان رسید. آن را تمدید کنید تا سرور راه‌اندازی شود.",
  "error.billing.planSoldOut": "این طرح تمام شده است. طرح دیگری را انتخاب کنید.",
  "error.billing.storageUnavailable": "این حافظه برای این سرور در دسترس نیست.",
  "error.billing.storagePaymentFailed":
    "پرداخت برای فضای ذخیره‌سازی انجام نشد. روش پرداخت را به‌روزرسانی کنید و دوباره امتحان کنید.",
  "error.billing.planChangeUnavailable": "این تغییر طرح برای این سرور در دسترس نیست.",
  "error.billing.planPaymentFailed":
    "پرداخت برای طرح جدید ناموفق بود. روش پرداخت را به‌روزرسانی کنید و دوباره امتحان کنید.",
  "error.billing.planQuoteExpired": "قیمت تغییر کرد. قیمت جدید را بررسی کنید و دوباره امتحان کنید.",
  "error.billing.licenseExists": "این حساب قبلاً مجوز دارد. در عوض کاربران آن را تغییر دهید.",
  "error.billing.licenseCurrency": "مجوز باید از ارز سایر طرح‌های شما استفاده کند.",
  "error.billing.planCurrency": "یک طرح جدید باید از ارز سایر طرح‌های شما استفاده کند.",
  "error.billing.licenseUsersInUse": "مجوز نمی‌تواند کمتر از افرادی که اکنون از آن استفاده می کنند، کاربران داشته باشد.",
  "error.billing.licensePaymentFailed":
    "پرداخت برای کاربران اضافه شده انجام نشد. روش پرداخت را به‌روزرسانی کنید و دوباره امتحان کنید.",
  "error.billing.licenseUnavailable": "مجوزها در حال حاضر در دسترس نیستند.",
  "error.billing.creditsUnavailable": "اعتبار در حال حاضر در دسترس نیست.",
  "error.billing.creditsNotEnough": "اعتبارات کافی برای این حرکت وجود ندارد.",
  "error.billing.creditsServerOwner": "فقط صاحب سرور می تواند اعتبار آن را جابجا کند.",
  "error.billing.creditsServerMember": "فقط برای سروری که عضو آن هستید می توانید اعتبار بخرید.",
  "error.billing.creditsCurrency": "اعتبارها باید از ارز سایر طرح‌های شما استفاده کنند.",
  "error.billing.creditsSpendNotEnough": "اعتبارات کافی برای این نسل وجود ندارد.",
  "error.billing.creditsSpendMember": "شما فقط می توانید از اعتبار سروری که در آن عضو هستید استفاده کنید.",
  "error.billing.creditsJobConflict": "این نسل قبلاً از اعتبارات دیگری استفاده می کند.",
  "error.billing.googleAppsHostRequired": "فقط یک سرور OpenBot می تواند تماس‌های برنامه Google را خریداری کند.",
  "error.billing.googleAppsRequestInvalid": "درخواست تماس‌های برنامه Google نامعتبر است.",
  "error.billing.googleAppsMonthInvalid":
    "می‌توانید تماس‌های برنامه Google را فقط برای این ماه یا ماه گذشته خریداری کنید.",
  "error.billing.googleAppsBlockReleased":
    "این خرید تماس‌های برنامه Google متوقف شد. دوباره با شناسه درخواست جدید ارسال کنید.",
  "error.billing.creditCodeInvalid": "این کد معتبر نیست آن را بررسی کنید و دوباره امتحان کنید.",
  "error.billing.creditCodeRedeemed": "شما قبلاً این کد را پس‌خرید کرده‌اید.",
  "error.billing.creditCodeExpired": "این کد منقضی شده است.",
  "error.billing.creditCodeUsed": "این کد قبلا استفاده شده بود.",
  "error.billing.creditCodeAttempts": "تلاش‌های بسیار زیاد یک ساعت دیگر دوباره امتحان کنید.",
  "error.billing.creditCodeServerMember": "شما می توانید یک کد را فقط برای سروری که عضو آن هستید بازخرید کنید.",
  "error.billing.mediaUnavailable": "نسل با اعتبار در حال حاضر در دسترس نیست. بعداً دوباره امتحان کنید.",
  "error.billing.mediaModelUnavailable": "این مدل برای تولید با اعتبار در دسترس نیست.",
  "error.billing.mediaRequestInvalid": "تنظیمات تولید با این مدل مطابقت ندارد.",
  "error.billing.mediaRequestRefused": "مدل این نسل را رد کرد. هیچ اعتباری استفاده نشده است.",
  "error.billing.mediaContentRefused":
    "بررسی ایمنی مدل درخواست یا تصاویر را رد کرد. اغلب افراد واقعی، شخصیت‌های معروف، مارک‌ها، خشونت و محتوای بزرگسالان را رد می کند. آنها را تغییر دهید و دوباره امتحان کنید. هیچ اعتباری استفاده نشده است.",
  "error.billing.mediaBusy": "اکنون نسل مشغول است. یک لحظه دیگر دوباره امتحان کنید.",
  "error.billing.mediaJobNotFound": "این نسل پیدا نشد.",
  "error.billing.mediaResultUnavailable": "نتیجه این نسل در حال حاضر در دسترس نیست. بعداً دوباره امتحان کنید.",
  "error.billing.mediaSignInRequired": "وارد شوید یا از یک سرور برای ایجاد اعتبار استفاده کنید.",
  "error.billing.licenseOneUser": "این مجوز برای 1 کاربر است. برای افزودن کاربران، آن را به Team تغییر دهید.",
  "error.billing.licensePlanChange":
    "این مجوز نمی‌تواند به آن طرح تغییر کند. آن را لغو کنید و طرح جدید را خریداری کنید.",
  "error.billing.noLicense": "این حساب مجوز ندارد.",
  "error.billing.countryRequired":
    "قبل از پرداخت، کشور صورتحساب خود را اعلام کنید. برای انجام این کار، OpenBot را به‌روز کنید، سپس دوباره امتحان کنید.",
  "error.billing.detailsInvalid": "کشور و شناسه VAT را بررسی کنید. شناسه VAT باید یکی از کشورهای انتخاب شده باشد.",
  "error.billing.vatIdInvalid":
    "سیستم مالیات بر ارزش افزوده اتحادیه اروپا این شناسه مالیات بر ارزش افزوده را نمی شناسد. شماره را بررسی کنید یا بدون شناسه VAT ادامه دهید.",
  "error.billing.vatUnavailable": "پرداخت در حال حاضر در دسترس نیست. بعداً دوباره امتحان کنید.",
  "error.billing.invalidRequest": "درخواست صورتحساب نامعتبر است.",
  "error.billing.invalidResponse": "پاسخ صورتحساب نامعتبر است.",
  "error.billing.notStripePage": "صفحه صورتحساب یک صفحه Stripe نیست.",
  "error.billing.customServerOfferMissing": "این سرور برنامه ای برای پرداخت هزینه ندارد.",
  "error.billing.checkoutUnavailable": "پرداخت اکنون نمی‌تواند شروع شود. یک دقیقه دیگر دوباره امتحان کنید.",
} as const satisfies PartialTranslation<typeof source>;
