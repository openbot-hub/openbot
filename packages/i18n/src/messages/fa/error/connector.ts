import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/connector";

export const messages = {
  "error.connector.githubUnavailable": "این ساخت OpenBot برنامه GitHub ندارد.",
  "error.connector.githubDenied": "ورود به سیستم GitHub رد شد.",
  "error.connector.githubCodeExpired": "کد GitHub منقضی شده است. دوباره GitHub را وصل کنید.",
  "error.connector.githubDeviceFlowDisabled": "برنامه GitHub اجازه ورود به سیستم دستگاه را نمی‌دهد.",
  "error.connector.githubClientUnknown": "GitHub شناسه مشتری این برنامه GitHub را نمی داند.",
  "error.connector.githubUnexpected": "GitHub یک پاسخ غیرمنتظره ارسال کرد: {detail}",
  "error.connector.githubUnreachable": "OpenBot نمی‌تواند به GitHub برسد: {detail}",
  "error.connector.githubOffline":
    "OpenBot نمی‌تواند به GitHub برسد. اتصال اینترنت و تنظیمات DNS رایانه یا سروری که OpenBot را اجرا می کند را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.connector.githubExpired": "اتصال GitHub منقضی شده است. دوباره GitHub را وصل کنید.",
  "error.connector.githubTooManyAccounts":
    "OpenBot می تواند حداکثر به حساب‌های {limit} GitHub متصل شود. ابتدا یک حساب کاربری را حذف کنید.",
  "error.connector.githubFileUnreadable": "فایل اتصال GitHub قابل خواندن نیست.",
  "error.connector.githubFileTooLarge": "فایل اتصال GitHub خیلی بزرگ است.",
  "error.connector.linkDenied": "ورود به سیستم پیوند رد شد.",
  "error.connector.linkCodeExpired": "ورود به سیستم پیوند منقضی شده است. دوباره پیوند را وصل کنید.",
  "error.connector.linkUnexpected": "پیوند یک پاسخ غیرمنتظره ارسال کرد: {detail}",
  "error.connector.linkUnreachable": "OpenBot نمی‌تواند به پیوند: {detail} برسد",
  "error.connector.linkExpired": "اتصال پیوند منقضی شده است. دوباره پیوند را وصل کنید.",
  "error.connector.linkNotConnected": "پیوند متصل نیست. آن را در تنظیمات سرور > خزانه > کارت‌ها وصل کنید.",
  "error.connector.linkNoCard": "حساب لینک کارت ندارد. یک کارت در پیوند اضافه کنید.",
  "error.connector.linkFileUnreadable": "فایل اتصال لینک قابل خواندن نیست.",
  "error.connector.linkFileTooLarge": "فایل اتصال پیوند خیلی بزرگ است.",
  "error.connector.nearSignIn": "برای استفاده از کیف پول کریپتو وارد OpenBot شوید.",
  "error.connector.nearServiceUnavailable": "سرویس کیف پول کریپتو در دسترس نیست. بعداً دوباره امتحان کنید.",
  "error.connector.nearWalletNotFound": "این کیف پول متعلق به این حساب یا سرور OpenBot نیست.",
  "error.connector.nearWalletLimit": "امروزه کیف پول‌های جدید بسیار زیاد است. فردا دوباره امتحان کنید",
  "error.connector.nearProviderBusy": "NEAR Intent در حال حاضر پاسخ نمی‌دهد. چند دقیقه دیگر دوباره امتحان کنید.",
  "error.connector.nearNoWallet":
    "هیچ کیف پول رمزنگاری تنظیم نشده است. آن را در تنظیمات سرور > Vault > Crypto تنظیم کنید.",
  "error.connector.nearWalletExists": "یک کیف پول ارز دیجیتال از قبل راه‌اندازی شده است.",
  "error.connector.nearFrozen":
    "پرداخت‌ها از کیف پول کریپتو متوقف شده است. آنها را در تنظیمات سرور > Vault > Crypto از سر بگیرید.",
  "error.connector.nearAgentNotAllowed":
    "این عامل نمی‌تواند از کیف پول کریپتو پرداخت کند. آن را در تنظیمات سرور > Vault > Crypto روشن کنید.",
  "error.connector.nearGrantExpired":
    "OpenBot هیچ کمک هزینه ای برای کیف پول کریپتو ندارد. آن را در تنظیمات سرور > Vault > Crypto تمدید کنید.",
  "error.connector.nearUnknownAsset": "کیف پول کریپتو فاقد دارایی {asset} است.",
  "error.connector.nearAmountInvalid": "{amount} یک مقدار معتبر {asset} نیست.",
  "error.connector.nearRecipientInvalid": "{recipient} یک حساب NEAR یا یک آدرس زنجیره ای نیست.",
  "error.connector.nearRefused": "NEAR Intents Agent API درخواست را رد کرد: {detail}",
  "error.connector.nearUnexpected": "NEAR Intents Agent API یک پاسخ غیرمنتظره ارسال کرد: {detail}",
  "error.connector.nearUnreachable": "OpenBot نمی‌تواند به NEAR Intents Agent برسد API : {detail}",
  "error.connector.nearFileUnreadable": "فایل کیف پول کریپتو قابل خواندن نیست.",
  "error.connector.nearFileTooLarge": "فایل کیف پول کریپتو خیلی بزرگ است.",
  "error.connector.nearSigningCanceled": "امضا لغو شد.",
  "error.connector.nearSigningExpired": "امضا به موقع نرسید. دوباره امتحان کنید.",
  "error.connector.nearSigningInvalid": "امضای مرورگر معتبر نیست.",
  "error.connector.nearSigningBusy": "امضای دیگری در مرورگر منتظر می ماند. ابتدا آن را تمام کنید یا لغو کنید.",
  "error.connector.nearPolicyCooldown": "می توانید دوباره قوانین کیف پول را در {time} تغییر دهید.",
  "error.connector.nearPolicyPending": "تغییر سیاست به پایان نرسید. چند دقیقه دیگر دوباره امتحان کنید.",
  "error.connector.nearDeclined": "مالک پرداخت را رد کرد.",
  "error.connector.nearUncertain":
    "OpenBot نمی داند که آیا پرداخت ارسال شده است یا خیر. دوباره پرداخت نکنید. مالک می تواند سابقه کیف پول را بررسی کند.",
  "error.connector.nearPaymentFailed": "پرداخت انجام نشد: {detail}",
  "error.connector.nearPaymentUnknown": "این پرداخت دیگر منتظر پاسخ نیست.",
  "error.connector.nearRuleFull": "یک قانون پرداخت می تواند حداکثر گیرندگان {limit} داشته باشد.",
  "error.connector.nearRulesFull": "کیف پول حداکثر می تواند قوانین پرداخت {limit} را داشته باشد.",
  "error.connector.onePasswordCliMissing":
    "OpenBot نمی‌تواند 1Password CLI را پیدا کند. آن را نصب کنید و ادغام آن را در برنامه 1Password روشن کنید یا از یک رمز حساب سرویس استفاده کنید.",
  "error.connector.onePasswordCliInstallFailed":
    "OpenBot نتوانست 1Password CLI را نصب کند. اتصال به اینترنت را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.connector.onePasswordCliSignedOut":
    "1Password CLI وارد نشده است. ادغام آن را در برنامه 1Password روشن کنید، سپس دوباره متصل شوید.",
  "error.connector.onePasswordAppUnreachable":
    "OpenBot نمی‌تواند به برنامه 1Password دسترسی پیدا کند. 1Password را باز کرده و قفل آن را باز کنید. در Settings > Developer، مطمئن شوید که «Integrate with 1Password CLI» روشن است. سپس دوباره امتحان کنید.",
  "error.connector.onePasswordCliFailed": "1Password CLI ناموفق بود: {detail}",
  "error.connector.onePasswordCliForbidden":
    "حساب 1Password شما به شما اجازه نمی‌دهد که صندوق مشترک یا حساب سرویس ایجاد کنید. این مجوز را از مالک یا سرپرست حساب بخواهید، یا از آنها توکن حساب سرویس بخواهید و روی «استفاده از نشانه» کلیک کنید.",
  "error.connector.onePasswordUnexpected": "1Password یک پاسخ غیرمنتظره ارسال کرد: {detail}",
  "error.connector.onePasswordTokenRejected": "1Password رمز حساب سرویس را نپذیرفت.",
  "error.connector.onePasswordUnreachable":
    "OpenBot نمی‌تواند به 1Password برسد. اتصال اینترنت را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.connector.onePasswordRateLimited":
    "1Password درخواست‌های زیادی دریافت کرد. چند دقیقه صبر کنید، سپس دوباره امتحان کنید.",
  "error.connector.onePasswordRequestLimit":
    "1Password درخواست‌های زیادی از حساب‌های سرویس دریافت کرد. 1 ساعت دیگر دوباره امتحان کنید. اگر باز هم ناموفق بود، حساب 1Password شما به حد مجاز روزانه خود رسیده است: 24 ساعت دیگر دوباره امتحان کنید. همه حساب‌های خدمات حساب شما در این حد حساب می‌شوند.",
  "error.connector.onePasswordNoVault":
    "حساب سرویس نمی‌تواند خزانه را بخواند. به آن اجازه دسترسی به طاق را بدهید، سپس دوباره امتحان کنید.",
  "error.connector.onePasswordReadFailed":
    "OpenBot نمی‌تواند لاگین‌های شما را در 1Password بخواند. 1Password را قطع کنید، سپس آن را دوباره وصل کنید.",
  "error.connector.onePasswordFileUnreadable": "فایل اتصال 1Password قابل خواندن نیست.",
  "error.connector.onePasswordFileTooLarge": "فایل اتصال 1Password خیلی بزرگ است.",
  "error.connector.bitwardenFailed":
    "نمی توان Bitwarden را خواند. bw CLI را نصب کنید، وارد شوید، قفل آن را باز کنید و یک پوشه به نام Shared with OpenBot ایجاد کنید. با یک کلید جلسه جدید وصل شوید.",
  "error.connector.bitwardenCliMissing":
    "OpenBot نمی‌تواند Bitwarden CLI را پیدا کند. bw را نصب کنید، مطمئن شوید که در ترمینال جدید کار می کند، سپس دوباره وصل کنید.",
  "error.connector.bitwardenFolderMissing":
    "Bitwarden باید دقیقاً یک پوشه به نام Shared with OpenBot داشته باشد. آن را ایجاد کنید یا مورد اضافی را حذف کنید، سپس دوباره وصل کنید.",
  "error.connector.bitwardenHostInput":
    "آدرس سرور HTTPS، کلید API client_id و client_secret و رمز عبور اصلی را وارد کنید.",
  "error.connector.bitwardenHostFailed":
    "Bitwarden در این سرور باز نشد. آدرس سرور، کلید API و رمز عبور اصلی را بررسی کنید و مطمئن شوید که نام یک پوشه Shared with OpenBot است. سپس دوباره وصل شوید.",
  "error.connector.bitwardenHostSignInFailed":
    "در این سرور نمی‌توان به Bitwarden وارد شد. آدرس سرور و کلید API را بررسی کنید، سپس دوباره وصل شوید.",
  "error.connector.bitwardenHostUnlockFailed":
    "قفل Bitwarden در این سرور باز نشد. رمز عبور اصلی را بررسی کنید، سپس دوباره وصل شوید.",
  "error.connector.bitwardenCliInstallFailed":
    "Bitwarden CLI روی این سرور نصب نشد. اتصال شبکه آن را بررسی کنید، سپس دوباره وصل شوید.",
  "error.connector.bitwardenCliCannotStart":
    "Bitwarden CLI روی این سرور راه‌اندازی نشد. دوباره وصل شوید. اگر باز هم شروع نشد، Help > Report a problem را انتخاب کنید.",
  "error.connector.bitwardenCliOutdated":
    "Bitwarden Bitwarden CLI در این سرور را رد کرد زیرا بسیار قدیمی است. OpenBot را در این سرور به‌روز کنید، سپس دوباره متصل شوید. اگر خودتان bw را روی این سرور نصب کرده اید، آن را نیز آپدیت کنید.",
  "error.connector.bitwardenFileUnreadable": "فایل اتصال Bitwarden قابل خواندن نیست.",
  "error.connector.passwordManagerUnknown": "OpenBot این مدیر رمز عبور را نمی شناسد.",
  "error.connector.passwordManagerMethod": "این مدیر رمز عبور نمی‌تواند از این طریق متصل شود.",
  "error.connector.passwordManagerNoSignIn": "هیچ صفحه ورود به سیستم باز نیست. دوباره وصل شوید.",
  "error.connector.protonPassFailed": "Proton Pass وصل نشد. دوباره وصل شوید.",
  "error.connector.protonPassCliInstallFailed":
    "Proton Pass CLI نصب نشد. اتصال شبکه را بررسی کنید، سپس دوباره وصل شوید.",
  "error.connector.protonPassPlan":
    "طرح پروتون شما اجازه Proton Pass CLI را نمی‌دهد. طرح را تغییر دهید، سپس دوباره وصل شوید.",
  "error.connector.protonPassPlanMissing":
    "طرح پروتون شما شامل Proton Pass CLI نمی‌شود. به یک طرح پروتون نیاز دارد که شامل Pass Plus باشد. طرح را تغییر دهید، سپس دوباره وصل شوید.",
  "error.connector.protonPassExpired": "دسترسی Proton Pass به پایان رسید. دوباره وصل شوید.",
  "error.connector.protonPassKeyInvalid": "یک کلید دسترسی Proton Pass را وارد کنید که با pst_ شروع می شود.",
  "error.connector.protonPassExtraPassword": "گذرواژهٔ اضافی درست نیست. دوباره آن را وارد کنید.",
  "error.connector.protonPassExtraPasswordNotAsked": "Proton Pass برای رمز عبور اضافی درخواست نکرده است.",
  "error.connector.protonPassFileUnreadable": "فایل اتصال Proton Pass قابل خواندن نیست.",
  "error.connector.protonPassSignInTimeout": "ورود به سیستم Proton خیلی طول کشید. دوباره وصل شوید.",
  "error.connector.protonPassSetupFailed":
    "نمی‌توان طاق را با OpenBot یا کلید دسترسی آن در Proton Pass به اشتراک گذاشت. دوباره وصل شوید.",
} as const satisfies PartialTranslation<typeof source>;
