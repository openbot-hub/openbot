import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/provider";

export const messages = {
  "status.provider.downloadStopped": "دانلود متوقف شد. دوباره تلاش کنید.",
  "status.provider.downloadFailed": "دانلود ناموفق بود. دوباره تلاش کنید.",
  "status.provider.updateWaiting": "به‌روزرسانی پس از پایان نوبت فعلی آغاز می‌شود.",
  "status.provider.confirmContinue": "ادامه",
  "status.provider.confirmCancel": "لغو",
  "status.provider.retryUnreachable":
    "{provider} نمی‌تواند به سرور خود متصل شود. تلاش دوباره {attempt} از {maxAttempts}.",
  "status.provider.retryServerError": "سرور {provider} شلوغ است یا خطا دارد. تلاش دوباره {attempt} از {maxAttempts}.",
  "status.provider.retryUnreachableAgain": "{provider} نمی‌تواند به سرور خود متصل شود و دوباره تلاش می‌کند.",
  "status.provider.retryServerErrorAgain": "سرور {provider} شلوغ است یا خطا دارد. {provider} دوباره تلاش می‌کند.",
  "status.provider.retryNow": "در حال تلاش دوباره با {provider}…",
  "status.provider.retryEmptyAnswer": "مدل یک پاسخ خالی به {provider} فرستاد. تلاش دوباره {attempt} از {maxAttempts}.",
  "status.provider.retryEmptyAnswerAgain": "مدل یک پاسخ خالی به {provider} فرستاد. {provider} دوباره تلاش می‌کند.",
  "status.provider.modelRetryUnreachable":
    "{provider} نمی‌تواند به ارائه‌دهنده مدل متصل شود. دوباره تلاش می‌کند: تلاش {attempt}.",
  "status.provider.modelRetryServerError":
    "ارائه‌دهنده مدل شلوغ است یا خطا دارد. {provider} دوباره تلاش می‌کند: تلاش {attempt}.",
  "status.provider.modelRetryOutOfMemory":
    "حافظه سرور مدل برای این چت تمام شد. {provider} دوباره تلاش می‌کند: تلاش {attempt}. یک چت جدید به حافظه کمتری نیاز دارد.",
  "status.provider.modelRetryRateLimited":
    "ارائه‌دهنده مدل تعداد درخواست‌ها را محدود کرده است. {provider} دوباره تلاش می‌کند: تلاش {attempt}.",
  "status.provider.endpointRetryNotFound":
    "OpenBot نمی‌تواند {host}، نشانی «{provider}»، را پیدا کند. دوباره تلاش می‌کند: تلاش {attempt}.",
  "status.provider.endpointRetryRefused":
    "«{provider}» در {host} اتصال را نمی‌پذیرد. OpenBot دوباره تلاش می‌کند: تلاش {attempt}.",
  "status.provider.endpointRetryCertificate":
    "گواهی امنیتی «{provider}» در {host} مورد اعتماد نیست. OpenBot دوباره تلاش می‌کند: تلاش {attempt}.",
  "status.provider.endpointRetryUnreachable":
    "OpenBot نمی‌تواند به «{provider}» در {host} متصل شود. دوباره تلاش می‌کند: تلاش {attempt}.",
  "status.provider.modelRetryRecovered": "ارائه‌دهنده مدل دوباره پاسخ می‌دهد.",
  "status.provider.modelAttemptRetried": "مدل پیش از پایان کار متوقف شد. {provider} دوباره تلاش کرد.",
  "status.provider.retryRecovered": "{provider} دوباره از سرور خود پاسخ دریافت می‌کند.",
  "status.provider.claudeFastModeNeedsUsageCredits":
    "Claude با سرعت استاندارد پاسخ داد. حالت سریع با اشتراک Claude از اعتبار مصرف استفاده می‌کند. آن را در حساب Claude خود فعال کنید.",
  "status.provider.claudeFastModeNotOnPlan": "Claude با سرعت استاندارد پاسخ داد. طرح Claude شما شامل حالت سریع نیست.",
  "status.provider.claudeFastModeNotFirstParty":
    "Claude با سرعت استاندارد پاسخ داد. حالت سریع فقط با کلید API مربوط به Anthropic یا اشتراک Claude کار می‌کند، نه با Bedrock، Vertex، Foundry یا یک درگاه.",
  "status.provider.claudeFastModeModelNotAllowed":
    "Claude با سرعت استاندارد پاسخ داد. این مدل نمی‌تواند در حساب شما از حالت سریع استفاده کند.",
  "status.provider.claudeFastModeTurnedOff":
    "Claude با سرعت استاندارد پاسخ داد. حالت سریع در تنظیمات Claude Code یا توسط سازمان شما غیرفعال شده است.",
  "status.provider.claudeFastModeUnavailable":
    "Claude با سرعت استاندارد پاسخ داد. Claude Code نتوانست در این نوبت از حالت سریع استفاده کند.",
  "status.provider.claudeOwnApiKey":
    "Claude Code طوری تنظیم شده که از کلید API مربوط به Anthropic استفاده کند. Anthropic هزینه هر درخواست را از اعتبار API این کلید کسر می‌کند، نه از طرح Claude شما. برای استفاده از طرح خود، کلید را از تنظیمات Claude Code یا متغیرهای محیطی بردارید و سپس OpenBot را راه‌اندازی مجدد کنید.",
  "status.provider.claudeCustomApiHost":
    "Claude Code درخواست‌های این حساب را به {host} می‌فرستد، نه به Anthropic. این نشانی در تنظیمات Claude Code یا متغیرهای محیطی تعیین شده است.",
  "status.provider.codexAccountShared":
    "این حساب {provider} در ردیف دیگری ({account}) نیز متصل است، بنابراین هر دو ردیف از محدودیت‌های یکسان طرح استفاده می‌کنند. برای استفاده از یک حساب دیگر در اینجا، «قطع اتصال» را انتخاب کنید، در مرورگر خود از chatgpt.com خارج شوید و سپس دوباره «ورود» را انتخاب کنید.",
  "status.provider.accountRemovesAfterTurn":
    "OpenBot پس از پایان نوبت‌های در حال اجرا، این حساب را برمی‌دارد. عامل‌های آن پس از آن از حساب‌های دیگر استفاده می‌کنند.",
} as const satisfies PartialTranslation<typeof source>;
