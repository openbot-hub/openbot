import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/connector";

export const messages = {
  "error.connector.githubUnavailable": "این نسخه از OpenBot هیچ GitHub App ندارد.",
  "error.connector.githubDenied": "ورود به GitHub رد شد.",
  "error.connector.githubCodeExpired": "کد GitHub منقضی شده است. دوباره GitHub را متصل کنید.",
  "error.connector.githubDeviceFlowDisabled": "این GitHub App اجازه ورود با دستگاه را نمی‌دهد.",
  "error.connector.githubClientUnknown": "GitHub شناسه Client ID این GitHub App را نمی‌شناسد.",
  "error.connector.githubUnexpected": "GitHub پاسخ غیرمنتظره‌ای ارسال کرد: {detail}",
  "error.connector.githubUnreachable": "OpenBot نمی‌تواند به GitHub متصل شود: {detail}",
  "error.connector.githubOffline":
    "OpenBot نمی‌تواند به GitHub متصل شود. اتصال اینترنت و تنظیمات DNS رایانه یا سروری را که OpenBot روی آن اجرا می‌شود بررسی کنید، سپس دوباره تلاش کنید.",
  "error.connector.githubExpired": "اتصال GitHub منقضی شده است. دوباره GitHub را متصل کنید.",
  "error.connector.githubTooManyAccounts":
    "OpenBot می‌تواند حداکثر {limit} حساب GitHub را متصل کند. ابتدا یک حساب را بردارید.",
  "error.connector.githubFileUnreadable": "فایل اتصال GitHub قابل خواندن نیست.",
  "error.connector.githubFileTooLarge": "فایل اتصال GitHub بیش از حد بزرگ است.",
  "error.connector.linkDenied": "ورود به Link رد شد.",
  "error.connector.linkCodeExpired": "ورود به Link منقضی شده است. دوباره Link را متصل کنید.",
  "error.connector.linkUnexpected": "Link پاسخ غیرمنتظره‌ای ارسال کرد: {detail}",
  "error.connector.linkUnreachable": "OpenBot نمی‌تواند به Link متصل شود: {detail}",
  "error.connector.linkExpired": "اتصال Link منقضی شده است. دوباره Link را متصل کنید.",
  "error.connector.linkNotConnected": "Link متصل نیست. آن را در تنظیمات سرور > خزانه > کارت‌ها متصل کنید.",
  "error.connector.linkNoCard": "این حساب Link هیچ کارتی ندارد. یک کارت در Link اضافه کنید.",
  "error.connector.linkFileUnreadable": "فایل اتصال Link قابل خواندن نیست.",
  "error.connector.linkFileTooLarge": "فایل اتصال Link بیش از حد بزرگ است.",
  "error.connector.nearSignIn": "برای استفاده از کیف پول رمزارزی، وارد OpenBot شوید.",
  "error.connector.nearServiceUnavailable": "سرویس کیف پول رمزارزی در دسترس نیست. بعداً دوباره تلاش کنید.",
  "error.connector.nearWalletNotFound": "این کیف پول متعلق به این حساب یا سرور OpenBot نیست.",
  "error.connector.nearWalletLimit": "امروز تعداد کیف پول‌های جدید بیش از حد مجاز بوده است. فردا دوباره تلاش کنید.",
  "error.connector.nearProviderBusy": "NEAR Intents در حال حاضر پاسخ نمی‌دهد. چند دقیقه دیگر دوباره تلاش کنید.",
  "error.connector.nearNoWallet":
    "هیچ کیف پول رمزارزی راه‌اندازی نشده است. آن را در تنظیمات سرور > خزانه > رمزارز راه‌اندازی کنید.",
  "error.connector.nearWalletExists": "یک کیف پول رمزارزی از قبل راه‌اندازی شده است.",
  "error.connector.nearFrozen":
    "پرداخت‌های کیف پول رمزارزی متوقف شده‌اند. آن‌ها را در تنظیمات سرور > خزانه > رمزارز از سر بگیرید.",
  "error.connector.nearAgentNotAllowed":
    "این عامل نمی‌تواند از کیف پول رمزارزی پرداخت کند. آن را در تنظیمات سرور > خزانه > رمزارز فعال کنید.",
  "error.connector.nearGrantExpired":
    "OpenBot مجوز پرداخت برای کیف پول رمزارزی ندارد. آن را در تنظیمات سرور > خزانه > رمزارز تمدید کنید.",
  "error.connector.nearUnknownAsset": "کیف پول رمزارزی دارایی {asset} را ندارد.",
  "error.connector.nearAmountInvalid": "{amount} مقدار معتبری از {asset} نیست.",
  "error.connector.nearRecipientInvalid": "{recipient} یک حساب NEAR یا نشانی chain:address معتبر نیست.",
  "error.connector.nearRefused": "NEAR Intents Agent API درخواست را رد کرد: {detail}",
  "error.connector.nearUnexpected": "NEAR Intents Agent API پاسخ غیرمنتظره‌ای ارسال کرد: {detail}",
  "error.connector.nearUnreachable": "OpenBot نمی‌تواند به NEAR Intents Agent API متصل شود: {detail}",
  "error.connector.nearFileUnreadable": "فایل کیف پول رمزارزی قابل خواندن نیست.",
  "error.connector.nearFileTooLarge": "فایل کیف پول رمزارزی بیش از حد بزرگ است.",
  "error.connector.nearSigningCanceled": "امضا لغو شد.",
  "error.connector.nearSigningExpired": "امضا به‌موقع دریافت نشد. دوباره تلاش کنید.",
  "error.connector.nearSigningInvalid": "امضای دریافت‌شده از مرورگر معتبر نیست.",
  "error.connector.nearSigningBusy": "امضای دیگری در مرورگر منتظر است. ابتدا آن را تمام یا لغو کنید.",
  "error.connector.nearPolicyCooldown": "می‌توانید دوباره در {time} قوانین کیف پول را تغییر دهید.",
  "error.connector.nearPolicyPending": "تغییر خط‌مشی به پایان نرسید. چند دقیقه دیگر دوباره تلاش کنید.",
  "error.connector.nearDeclined": "مالک پرداخت را رد کرد.",
  "error.connector.nearUncertain":
    "OpenBot نمی‌داند پرداخت ارسال شده است یا نه. دوباره پرداخت نکنید. مالک می‌تواند تاریخچه کیف پول را بررسی کند.",
  "error.connector.nearPaymentFailed": "پرداخت ناموفق بود: {detail}",
  "error.connector.nearPaymentUnknown": "این پرداخت دیگر منتظر پاسخ نیست.",
  "error.connector.nearRuleFull": "یک قانون پرداخت می‌تواند حداکثر {limit} گیرنده داشته باشد.",
  "error.connector.nearRulesFull": "کیف پول می‌تواند حداکثر {limit} قانون پرداخت داشته باشد.",
  "error.connector.onePasswordCliMissing":
    "OpenBot نمی‌تواند 1Password CLI را پیدا کند. آن را نصب کنید و یکپارچه‌سازی آن را در برنامه 1Password فعال کنید، یا از توکن حساب سرویس استفاده کنید.",
  "error.connector.onePasswordCliInstallFailed":
    "OpenBot نتوانست 1Password CLI را نصب کند. اتصال اینترنت را بررسی کنید، سپس دوباره تلاش کنید.",
  "error.connector.onePasswordCliSignedOut":
    "1Password CLI وارد حساب نشده است. یکپارچه‌سازی آن را در برنامه 1Password فعال کنید، سپس دوباره متصل شوید.",
  "error.connector.onePasswordAppUnreachable":
    "OpenBot نمی‌تواند به برنامه 1Password متصل شود. 1Password را باز کرده و قفل آن را باز کنید. در تنظیمات > Developer مطمئن شوید گزینه «Integrate with 1Password CLI» روشن است. سپس دوباره تلاش کنید.",
  "error.connector.onePasswordCliFailed": "اجرای 1Password CLI ناموفق بود: {detail}",
  "error.connector.onePasswordCliForbidden":
    "حساب 1Password شما اجازه ایجاد خزانه اشتراکی یا حساب سرویس را نمی‌دهد. این مجوز را از مالک یا مدیر حساب درخواست کنید، یا از آن‌ها توکن حساب سرویس بگیرید و روی «استفاده از توکن» کلیک کنید.",
  "error.connector.onePasswordUnexpected": "1Password پاسخ غیرمنتظره‌ای ارسال کرد: {detail}",
  "error.connector.onePasswordTokenRejected": "1Password توکن حساب سرویس را نپذیرفت.",
  "error.connector.onePasswordUnreachable":
    "OpenBot نمی‌تواند به 1Password متصل شود. اتصال اینترنت را بررسی کنید، سپس دوباره تلاش کنید.",
  "error.connector.onePasswordRateLimited":
    "1Password درخواست‌های بیش از حدی دریافت کرده است. چند دقیقه صبر کنید، سپس دوباره تلاش کنید.",
  "error.connector.onePasswordRequestLimit":
    "1Password درخواست‌های بیش از حدی از حساب‌های سرویس دریافت کرده است. 1 ساعت دیگر دوباره تلاش کنید. اگر باز هم ناموفق بود، حساب 1Password شما به سقف روزانه خود رسیده است: 24 ساعت دیگر دوباره تلاش کنید. همه حساب‌های سرویس شما در این سقف محاسبه می‌شوند.",
  "error.connector.onePasswordNoVault":
    "حساب سرویس نمی‌تواند هیچ خزانه‌ای را بخواند. دسترسی به یک خزانه به آن بدهید، سپس دوباره تلاش کنید.",
  "error.connector.onePasswordReadFailed":
    "OpenBot نمی‌تواند اطلاعات ورود شما را در 1Password بخواند. اتصال 1Password را قطع کنید، سپس دوباره متصل شوید.",
  "error.connector.onePasswordFileUnreadable": "فایل اتصال 1Password قابل خواندن نیست.",
  "error.connector.onePasswordFileTooLarge": "فایل اتصال 1Password بیش از حد بزرگ است.",
  "error.connector.bitwardenFailed":
    "خواندن Bitwarden ممکن نشد. ابزار خط فرمان bw را نصب کنید، وارد شوید، قفل آن را باز کنید و یک پوشه به نام «Shared with OpenBot» بسازید. با یک کلید نشست جدید متصل شوید.",
  "error.connector.bitwardenCliMissing":
    "OpenBot نمی‌تواند Bitwarden CLI را پیدا کند. bw را نصب کنید، مطمئن شوید در یک ترمینال جدید کار می‌کند، سپس دوباره متصل شوید.",
  "error.connector.bitwardenFolderMissing":
    "Bitwarden باید دقیقاً یک پوشه به نام «Shared with OpenBot» داشته باشد. آن را ایجاد کنید یا پوشه اضافی را بردارید، سپس دوباره متصل شوید.",
  "error.connector.bitwardenHostInput":
    "نشانی سرور HTTPS، مقادیر client_id و client_secret کلید API و رمز عبور اصلی را وارد کنید.",
  "error.connector.bitwardenHostFailed":
    "باز کردن Bitwarden روی این سرور ممکن نشد. نشانی سرور، کلید API و رمز عبور اصلی را بررسی کنید و مطمئن شوید یک پوشه به نام «Shared with OpenBot» وجود دارد. سپس دوباره متصل شوید.",
  "error.connector.bitwardenHostSignInFailed":
    "ورود به Bitwarden روی این سرور ممکن نشد. نشانی سرور و کلید API را بررسی کنید، سپس دوباره متصل شوید.",
  "error.connector.bitwardenHostUnlockFailed":
    "باز کردن قفل Bitwarden روی این سرور ممکن نشد. رمز عبور اصلی را بررسی کنید، سپس دوباره متصل شوید.",
  "error.connector.bitwardenCliInstallFailed":
    "نصب Bitwarden CLI روی این سرور ممکن نشد. اتصال شبکه آن را بررسی کنید، سپس دوباره متصل شوید.",
  "error.connector.bitwardenCliCannotStart":
    "Bitwarden CLI روی این سرور اجرا نشد. دوباره متصل شوید. اگر باز هم اجرا نشد، راهنما > گزارش مشکل را انتخاب کنید.",
  "error.connector.bitwardenCliOutdated":
    "Bitwarden ابزار Bitwarden CLI روی این سرور را به دلیل قدیمی بودن رد کرد. OpenBot را روی این سرور به‌روزرسانی کنید، سپس دوباره متصل شوید. اگر خودتان bw را روی این سرور نصب کرده‌اید، آن را هم به‌روزرسانی کنید.",
  "error.connector.bitwardenFileUnreadable": "فایل اتصال Bitwarden قابل خواندن نیست.",
  "error.connector.passwordManagerUnknown": "OpenBot این مدیر رمز عبور را نمی‌شناسد.",
  "error.connector.passwordManagerMethod": "این مدیر رمز عبور نمی‌تواند از این طریق متصل شود.",
  "error.connector.passwordManagerNoSignIn": "هیچ صفحه ورودی باز نیست. دوباره متصل شوید.",
  "error.connector.protonPassFailed": "اتصال Proton Pass ممکن نشد. دوباره متصل شوید.",
  "error.connector.protonPassCliInstallFailed":
    "نصب Proton Pass CLI ممکن نشد. اتصال شبکه را بررسی کنید، سپس دوباره متصل شوید.",
  "error.connector.protonPassPlan":
    "طرح Proton شما اجازه استفاده از Proton Pass CLI را نمی‌دهد. طرح را تغییر دهید، سپس دوباره متصل شوید.",
  "error.connector.protonPassPlanMissing":
    "طرح Proton شما شامل Proton Pass CLI نمی‌شود. به طرحی از Proton نیاز است که Pass Plus داشته باشد. طرح را تغییر دهید، سپس دوباره متصل شوید.",
  "error.connector.protonPassExpired": "دسترسی Proton Pass به پایان رسید. دوباره متصل شوید.",
  "error.connector.protonPassKeyInvalid": "یک کلید دسترسی Proton Pass وارد کنید که با pst_ شروع شود.",
  "error.connector.protonPassExtraPassword": "رمز عبور اضافی درست نیست. دوباره آن را وارد کنید.",
  "error.connector.protonPassExtraPasswordNotAsked": "Proton Pass رمز عبور اضافی درخواست نکرد.",
  "error.connector.protonPassFileUnreadable": "فایل اتصال Proton Pass قابل خواندن نیست.",
  "error.connector.protonPassSignInTimeout": "ورود به Proton بیش از حد طول کشید. دوباره متصل شوید.",
  "error.connector.protonPassSetupFailed":
    "ایجاد خزانه «Shared with OpenBot» یا کلید دسترسی آن در Proton Pass ممکن نشد. دوباره متصل شوید.",
} as const satisfies PartialTranslation<typeof source>;
