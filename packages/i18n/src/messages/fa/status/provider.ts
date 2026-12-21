import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/provider";

export const messages = {
  "status.provider.downloadStopped": "دانلود متوقف شد. دوباره امتحان کنید.",
  "status.provider.downloadFailed": "دانلود انجام نشد. دوباره امتحان کنید.",
  "status.provider.updateWaiting": "به‌روز رسانی زمانی شروع می شود که نوبت فعلی به پایان می رسد.",
  "status.provider.confirmContinue": "ادامه",
  "status.provider.confirmCancel": "لغو",
  "status.provider.retryUnreachable":
    "{provider} نمی‌تواند به سرور خود متصل شود. {attempt} از {maxAttempts} را دوباره امتحان کنید.",
  "status.provider.retryServerError":
    "سرور {provider} مشغول است یا دارای خطا است. {attempt} از {maxAttempts} را دوباره امتحان کنید.",
  "status.provider.retryUnreachableAgain": "{provider} نمی‌تواند به سرور خود متصل شود و دوباره تلاش می کند.",
  "status.provider.retryServerErrorAgain": "سرور {provider} مشغول است یا دارای خطا است. {provider} دوباره تلاش می کند.",
  "status.provider.modelRetryUnreachable":
    "{provider} نمی‌تواند به ارائه دهنده مدل متصل شود. دوباره تلاش می کند: {attempt} را امتحان کنید.",
  "status.provider.modelRetryServerError":
    "ارائه دهنده مدل مشغول است یا خطا دارد. {provider} دوباره تلاش می‌کند: {attempt} را امتحان کنید.",
  "status.provider.modelRetryOutOfMemory":
    "حافظه سرور مدل برای این چت تمام شد. {provider} دوباره تلاش می‌کند: {attempt} را امتحان کنید. یک چت جدید به حافظه کمتری نیاز دارد.",
  "status.provider.modelRetryRateLimited":
    "ارائه دهنده مدل تعداد درخواست‌ها را محدود می کند. {provider} دوباره تلاش می‌کند: {attempt} را امتحان کنید.",
  "status.provider.endpointRetryNotFound":
    'OpenBot نمی‌تواند {host}، آدرس "{provider}" را پیدا کند. دوباره تلاش می کند: {attempt} را امتحان کنید.',
  "status.provider.endpointRetryRefused":
    '"{provider}" در {host} اتصال را نمی پذیرد. OpenBot دوباره تلاش می‌کند: {attempt} را امتحان کنید.',
  "status.provider.endpointRetryCertificate":
    'گواهی امنیتی "{provider}" در {host} قابل اعتماد نیست. OpenBot دوباره تلاش می‌کند: {attempt} را امتحان کنید.',
  "status.provider.endpointRetryUnreachable":
    'OpenBot نمی‌تواند به "{provider}" در {host} متصل شود. دوباره تلاش می کند: {attempt} را امتحان کنید.',
  "status.provider.modelRetryRecovered": "ارائه دهنده مدل دوباره پاسخ می دهد.",
  "status.provider.modelAttemptRetried": "مدل قبل از اینکه تمام شود متوقف شد. {provider} دوباره امتحان کرد.",
  "status.provider.retryRecovered": "{provider} دوباره از سرور خود پاسخ می گیرد.",
  "status.provider.claudeFastModeNeedsUsageCredits":
    "Claude با سرعت استاندارد جواب داد. حالت سریع با اشتراک Claude از اعتبار استفاده استفاده می کند. آنها را در حساب Claude خود روشن کنید.",
  "status.provider.claudeFastModeNotOnPlan": "Claude با سرعت استاندارد جواب داد. طرح Claude شما شامل حالت سریع نیست.",
  "status.provider.claudeFastModeNotFirstParty":
    "Claude با سرعت استاندارد جواب داد. حالت سریع فقط با یک کلید Anthropic API یا اشتراک Claude کار می کند، نه با Bedrock، Vertex، Foundry یا یک دروازه.",
  "status.provider.claudeFastModeModelNotAllowed":
    "Claude با سرعت استاندارد جواب داد. این مدل نمی‌تواند از حالت سریع در حساب شما استفاده کند.",
  "status.provider.claudeFastModeTurnedOff":
    "Claude با سرعت استاندارد جواب داد. حالت سریع در تنظیمات کد Claude یا توسط سازمان شما خاموش است.",
  "status.provider.claudeFastModeUnavailable":
    "Claude با سرعت استاندارد جواب داد. کد Claude نمی‌تواند از حالت سریع برای این چرخش استفاده کند.",
  "status.provider.claudeOwnApiKey":
    "کد Claude برای استفاده از کلید Anthropic API تنظیم شده است. Anthropic هر درخواست را به اعتبار API کلید، نه به طرح Claude شما، صورت‌حساب می‌کند. برای استفاده از طرح خود، کلید را از تنظیمات کد Claude یا متغیرهای محیط حذف کنید، سپس OpenBot را مجددا راه‌اندازی کنید.",
  "status.provider.accountRemovesAfterTurn":
    "OpenBot این حساب را با پایان یافتن مرحله اجرا حذف می کند. سپس عوامل آن از حساب‌های دیگر استفاده می کنند.",
} as const satisfies PartialTranslation<typeof source>;
