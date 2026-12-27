import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/billing";

export const messages = {
  "error.billing.lifecycleFailed": "تغییر طرح سرور ممکن نشد. بخش صورت‌حساب را تازه‌سازی کنید و دوباره تلاش کنید.",
  "error.billing.confirmMismatch": "برای حذف سرور، نام آن را تایپ کنید.",
  "error.billing.restartBusy": "سرور در حال حاضر نمی‌تواند راه‌اندازی مجدد شود. یک دقیقه دیگر دوباره تلاش کنید.",
  "error.billing.restartUnavailable": "این سرور را نمی‌توان از اینجا راه‌اندازی مجدد کرد. با پشتیبانی تماس بگیرید.",
  "error.billing.planRequired": "طرح این سرور به پایان رسیده است. برای راه‌اندازی سرور آن را تمدید کنید.",
  "error.billing.planSoldOut": "ظرفیت این طرح پر شده است. طرح دیگری انتخاب کنید.",
  "error.billing.storageUnavailable": "این فضای ذخیره‌سازی برای این سرور در دسترس نیست.",
  "error.billing.storagePaymentFailed":
    "پرداخت برای فضای ذخیره‌سازی ناموفق بود. روش پرداخت را به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.billing.planChangeUnavailable": "تغییر به این طرح برای این سرور در دسترس نیست.",
  "error.billing.planPaymentFailed":
    "پرداخت برای طرح جدید ناموفق بود. روش پرداخت را به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.billing.planQuoteExpired": "قیمت تغییر کرده است. قیمت جدید را بررسی کنید و دوباره تلاش کنید.",
  "error.billing.licenseExists": "این حساب از قبل یک مجوز دارد. به‌جای آن تعداد کاربران آن را تغییر دهید.",
  "error.billing.licenseCurrency": "مجوز باید از همان ارز سایر طرح‌های شما استفاده کند.",
  "error.billing.planCurrency": "طرح جدید باید از همان ارز سایر طرح‌های شما استفاده کند.",
  "error.billing.licenseUsersInUse": "تعداد کاربران مجوز نمی‌تواند کمتر از افرادی باشد که اکنون از آن استفاده می‌کنند.",
  "error.billing.licensePaymentFailed":
    "پرداخت برای کاربران افزوده‌شده ناموفق بود. روش پرداخت را به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.billing.licenseUnavailable": "مجوزها در حال حاضر در دسترس نیستند.",
  "error.billing.creditsUnavailable": "اعتبار در حال حاضر در دسترس نیست.",
  "error.billing.creditsNotEnough": "اعتبار کافی برای این انتقال وجود ندارد.",
  "error.billing.creditsServerOwner": "فقط مالک سرور می‌تواند اعتبار آن را جابه‌جا کند.",
  "error.billing.creditsServerMember": "فقط برای سروری می‌توانید اعتبار بخرید که عضو آن هستید.",
  "error.billing.creditsCurrency": "اعتبار باید از همان ارز سایر طرح‌های شما استفاده کند.",
  "error.billing.creditsSpendNotEnough": "اعتبار کافی برای این تولید وجود ندارد.",
  "error.billing.creditsSpendMember": "فقط می‌توانید از اعتبار سروری استفاده کنید که عضو آن هستید.",
  "error.billing.creditsJobConflict": "این تولید از قبل از اعتبار دیگری استفاده می‌کند.",
  "error.billing.googleAppsHostRequired": "فقط یک سرور OpenBot می‌تواند فراخوانی‌های برنامه‌های Google را خریداری کند.",
  "error.billing.googleAppsRequestInvalid": "درخواست خرید فراخوانی‌های برنامه‌های Google نامعتبر است.",
  "error.billing.googleAppsMonthInvalid":
    "فقط می‌توانید فراخوانی‌های برنامه‌های Google را برای ماه جاری یا ماه گذشته خریداری کنید.",
  "error.billing.googleAppsBlockReleased":
    "این خرید فراخوانی‌های برنامه‌های Google متوقف شد. آن را دوباره با یک شناسه درخواست جدید ارسال کنید.",
  "error.billing.creditCodeInvalid": "این کد معتبر نیست. آن را بررسی کنید و دوباره تلاش کنید.",
  "error.billing.creditCodeRedeemed": "شما قبلاً از این کد استفاده کرده‌اید.",
  "error.billing.creditCodeExpired": "این کد منقضی شده است.",
  "error.billing.creditCodeUsed": "این کد قبلاً استفاده شده است.",
  "error.billing.creditCodeAttempts": "تعداد تلاش‌ها بیش از حد است. یک ساعت دیگر دوباره تلاش کنید.",
  "error.billing.creditCodeServerMember": "فقط برای سروری می‌توانید کد را فعال کنید که عضو آن هستید.",
  "error.billing.mediaUnavailable": "تولید با اعتبار در حال حاضر در دسترس نیست. بعداً دوباره تلاش کنید.",
  "error.billing.mediaModelUnavailable": "این مدل برای تولید با اعتبار در دسترس نیست.",
  "error.billing.mediaRequestInvalid": "تنظیمات تولید با این مدل مطابقت ندارند.",
  "error.billing.mediaRequestRefused": "مدل این تولید را رد کرد. اعتباری مصرف نشد.",
  "error.billing.mediaContentRefused":
    "بررسی ایمنی مدل، پرامپت یا تصاویر را رد کرد. این بررسی معمولاً افراد واقعی، شخصیت‌های مشهور، برندها، خشونت و محتوای بزرگسالان را رد می‌کند. آن‌ها را تغییر دهید و دوباره تلاش کنید. اعتباری مصرف نشد.",
  "error.billing.mediaBusy": "بخش تولید اکنون شلوغ است. لحظاتی دیگر دوباره تلاش کنید.",
  "error.billing.mediaJobNotFound": "این تولید یافت نشد.",
  "error.billing.mediaResultUnavailable": "نتیجه این تولید در حال حاضر در دسترس نیست. بعداً دوباره تلاش کنید.",
  "error.billing.mediaResultInvalid": "مدل فایلی برگرداند که تصویر یا ویدیو نیست. مدل دیگری را امتحان کنید.",
  "error.billing.mediaSignInRequired": "برای تولید با اعتبار، وارد شوید یا از یک سرور استفاده کنید.",
  "error.billing.licenseOneUser": "این مجوز برای 1 کاربر است. برای افزودن کاربر، آن را به «Team» تغییر دهید.",
  "error.billing.licensePlanChange":
    "این مجوز نمی‌تواند به آن طرح تغییر کند. آن را لغو کنید و طرح جدید را خریداری کنید.",
  "error.billing.noLicense": "این حساب مجوزی ندارد.",
  "error.billing.countryRequired":
    "پیش از پرداخت، کشور صورت‌حساب خود را مشخص کنید. برای این کار OpenBot را به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.billing.detailsInvalid": "کشور و شناسه VAT را بررسی کنید. شناسه VAT باید مربوط به کشور انتخاب‌شده باشد.",
  "error.billing.vatIdInvalid":
    "سامانه EU VAT این شناسه VAT را نمی‌شناسد. شماره را بررسی کنید یا بدون شناسه VAT ادامه دهید.",
  "error.billing.vatUnavailable": "پرداخت در حال حاضر در دسترس نیست. بعداً دوباره تلاش کنید.",
  "error.billing.invalidRequest": "درخواست صورت‌حساب نامعتبر است.",
  "error.billing.invalidResponse": "پاسخ صورت‌حساب نامعتبر است.",
  "error.billing.notStripePage": "صفحه صورت‌حساب یک صفحه Stripe نیست.",
  "error.billing.customServerOfferMissing": "این سرور طرحی برای پرداخت ندارد.",
  "error.billing.checkoutUnavailable": "پرداخت در حال حاضر نمی‌تواند شروع شود. یک دقیقه دیگر دوباره تلاش کنید.",
} as const satisfies PartialTranslation<typeof source>;
