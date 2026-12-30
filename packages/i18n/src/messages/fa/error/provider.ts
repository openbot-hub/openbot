import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/provider";

export const messages = {
  "error.provider.mcpConfig":
    "OpenBot نتوانست سرورهای MCP را در پیکربندی Codex ثبت کند. بررسی کنید که فایل config.toml مربوط به Codex معتبر و قابل نوشتن باشد، سپس OpenBot را راه‌اندازی مجدد کنید.",
  "error.provider.computerUseConfig":
    "OpenBot نتوانست کنترل رایانه را در پیکربندی Codex ثبت کند. بررسی کنید که فایل config.toml مربوط به Codex معتبر و قابل نوشتن باشد، سپس OpenBot را راه‌اندازی مجدد کنید. برای ادامه بدون آن، می‌توانید کنترل رایانه را در تنظیمات هم‌تیمی غیرفعال کنید.",
  "error.provider.codexSettingsRefused":
    "Codex تنظیمات خود را نپذیرفت. مشکل زیر را برطرف کنید، سپس پیام را دوباره ارسال کنید.\n{detail}",
  "error.provider.codexComputerUseSettingsRefused":
    "Codex تنظیمات خود را نپذیرفت. این مشکل را برطرف کنید، سپس پیام را دوباره ارسال کنید.\n{detail}\nبرای ادامه بدون آن، می‌توانید کنترل رایانه را در تنظیمات هم‌تیمی غیرفعال کنید.",
  "error.provider.codexUnresponsive": "Codex دیگر پاسخ نداد، بنابراین OpenBot فرایند آن را متوقف کرد.",
  "error.provider.acpUnresponsive": "{provider} به‌موقع پاسخ نداد، بنابراین OpenBot فرایند آن را متوقف کرد.",
  "error.provider.acpSignInLost":
    "{provider} وضعیت ورود خود را از دست داد، بنابراین OpenBot فرایند آن را متوقف کرد. پیام خود را دوباره ارسال کنید.",
  "error.provider.acpRefusedUntilRestart":
    "{provider} یک پیام را رد کرد، بنابراین OpenBot فرایند آن را متوقف کرد. پیام خود را دوباره ارسال کنید.",
  "error.provider.acpServerLost": "{provider} اتصال خود را از دست داد. پیام خود را دوباره ارسال کنید.",
  "error.provider.accountCheckFailed": "بررسی {provider} ممکن نشد. اتصال فعلی حفظ می‌شود.",
  "error.provider.acpServerLostEnded": "{provider} اتصال خود را از دست داد، بنابراین OpenBot فرایند آن را متوقف کرد.",
  "error.provider.acpModelLimited":
    "{provider} اکنون نمی‌تواند این مدل را اجرا کند. لحظه‌ای دیگر دوباره تلاش کنید یا مدل دیگری انتخاب کنید.",
  "error.provider.acpProviderFailed":
    "{provider} در سمت خود دچار خطا شد، بنابراین پاسخ متوقف شد. پیام خود را دوباره ارسال کنید یا مدل دیگری انتخاب کنید.",
  "error.provider.acpStopUnfinished":
    "{provider} یک نوبت متوقف‌شده را به پایان نرساند، بنابراین OpenBot فرایند آن را متوقف کرد.",
  "error.provider.acpSettingsTimedOut": "{provider} به‌موقع پاسخ نداد. لحظه‌ای دیگر دوباره تلاش کنید.",
  "error.provider.acpPlanUsedUp":
    "{provider} اعلام کرد که مصرف طرح شما به پایان رسیده است. مدل دیگری انتخاب کنید یا طرح {provider} خود را ارتقا دهید.",
  "error.provider.acpMcpNotLoaded":
    "{provider} ابزارهای OpenBot را بارگذاری نکرد، بنابراین این عامل نمی‌تواند از آن‌ها استفاده کند یا با هم‌تیمی‌های خود در ارتباط باشد. سیاست تیمی {provider} ممکن است سرورهای محلی MCP را مسدود کرده باشد. از مدیر تیم خود بخواهید آن‌ها را مجاز کند، سپس دوباره تلاش کنید.",
  "error.provider.acpToolsNotLoaded":
    "{provider} این پیام را بدون ابزارهای OpenBot اجرا کرد، بنابراین عامل نتوانست با هم‌تیمی‌های خود ارتباط بگیرد، از مرورگر استفاده کند یا فایل پیوست کند. دوباره تلاش کنید.",
  "error.provider.acpToolsMissingInChat":
    "{provider} ابزارهای OpenBot را در این چت بارگذاری نکرد، بنابراین عامل نمی‌تواند در اینجا با هم‌تیمی‌های خود ارتباط بگیرد، از مرورگر استفاده کند یا فایل پیوست کند. برای بارگذاری دوباره آن‌ها، یک چت جدید شروع کنید.",
  "error.provider.acpRefusesOpenBotTools":
    "{provider} ابزارهای OpenBot را نمی‌پذیرد، بنابراین این عامل بدون آن‌ها کار می‌کند و نمی‌تواند با هم‌تیمی‌های خود ارتباط بگیرد، از مرورگر استفاده کند، فایل پیوست کند یا از سرورهای MCP شما بهره ببرد.",
  "error.provider.acpOwnMcpServerFailed":
    "{provider} نتوانست سرور MCP به نام {name} را راه‌اندازی کند، بنابراین پاسخ متوقف شد. این سرور در تنظیمات شخصی {provider} شما قرار دارد، نه در OpenBot. آن را از آنجا بردارید یا اصلاح کنید، سپس یک چت جدید شروع کنید.",
  "error.provider.endpointsReadOnly":
    "نقاط پایانی ذخیره‌شده توسط نسخه جدیدتری از OpenBot نوشته شده‌اند یا فایل قابل خواندن نیست. برای تغییر آن‌ها، OpenBot را به‌روزرسانی کنید.",
  "error.provider.endpointsNewer":
    "نسخه جدیدتری از OpenBot نقاط پایانی ذخیره‌شده را نوشته است. برای تغییر آن‌ها، OpenBot را به‌روزرسانی کنید.",
  "error.provider.endpointsUnreadable":
    "OpenBot نمی‌تواند نقاط پایانی ذخیره‌شده را بخواند، بنابراین تغییر ذخیره نشد. در تنظیمات سرور > ارائه‌دهندگان > ارائه‌دهنده سفارشی، یک فهرست جدید ایجاد کنید و سپس دوباره تلاش کنید.",
  "error.provider.endpointNoSecureStorage":
    "این رایانه حافظه امنی ندارد، بنابراین کلید API یا هدر قابل ذخیره نیست. آن‌ها را بردارید یا از نقطه پایانی استفاده کنید که نیازی به اطلاعات احراز هویت نداشته باشد.",
  "error.provider.endpointDuplicate":
    "یک نقطه پایانی با این شناسه ارائه‌دهنده از قبل ذخیره شده است. ابتدا آن را بردارید یا از شناسه دیگری استفاده کنید.",
  "error.provider.endpointNotSaved": "این نقطه پایانی ذخیره نشده است. فهرست را تازه‌سازی کنید و دوباره تلاش کنید.",
  "error.provider.endpointKeyForNewAddress":
    "آدرس دارای میزبان یا درگاه جدیدی است. کلید API و هدرها را دوباره وارد کنید تا مقادیر ذخیره‌شده به آن ارسال نشوند.",
  "error.provider.endpointSecretUnreadable":
    "این رایانه نمی‌تواند کلید API و هدرهای ذخیره‌شده را بخواند. کلید API و هدرها را دوباره وارد کنید تا هیچ‌کدام از دست نروند.",
  "error.provider.discoveryTimeout": "{host} به‌موقع پاسخ نداد.",
  "error.provider.discoveryUnreachable": "OpenBot نتوانست به {host} متصل شود.",
  "error.provider.discoveryRedirect": "{host} یک تغییر مسیر ارسال کرد. آدرس نهایی سرور را وارد کنید.",
  "error.provider.discoveryRefused": "{host} درخواست را رد کرد. کلید API و هدرها را بررسی کنید.",
  "error.provider.discoveryHttp": "{host} با HTTP {status} پاسخ داد.",
  "error.provider.discoveryTooLarge": "فهرست مدل‌های دریافت‌شده از {host} بیش از حد بزرگ است.",
  "error.provider.discoveryInvalid": "{host} یک فهرست مدل سازگار با OpenAI ارسال نکرد.",
  "error.provider.detectionSettingsReadOnly":
    "تنظیمات تشخیص توسط نسخه جدیدتری از OpenBot نوشته شده‌اند یا فایل قابل خواندن نیست. برای تغییر آن‌ها، OpenBot را به‌روزرسانی کنید.",
  "error.provider.detectionEntryInvalid":
    "آدرس باید یک URL با پروتکل http:// یا https:// و بدون رمز عبور باشد، و پوشه باید یک مسیر مطلق باشد.",
  "error.provider.detectionEntriesTooMany": "تعداد آدرس‌ها یا پوشه‌ها بیش از حد زیاد است.",
  "error.provider.credentialFileUnreadable": "فایل اطلاعات احراز هویت ارائه‌دهنده قابل خواندن نیست.",
  "error.provider.credentialFileTooLarge": "فایل اطلاعات احراز هویت ارائه‌دهنده بیش از حد بزرگ است.",
  "error.provider.environmentNameInvalid":
    "{name} نام متغیر معتبری نیست. از حروف، رقم‌ها و _ استفاده کنید و نام را با رقم شروع نکنید.",
  "error.provider.environmentNameReserved":
    "OpenBot مقدار {name} را برای این ارائه‌دهنده تنظیم می‌کند. این متغیر را بردارید.",
  "error.provider.environmentNameDuplicate": "{name} بیش از یک بار در فهرست آمده است.",
  "error.provider.environmentValueTooLong": "مقدار {name} بیش از حد طولانی است.",
  "error.provider.environmentTooMany": "هر ارائه‌دهنده می‌تواند حداکثر {limit} متغیر داشته باشد.",
  "error.provider.environmentSecretsTooLarge":
    "مجموع طول مقادیر حساس بیش از حد زیاد است. مقادیر کوتاه‌تر یا تعداد کمتری از آن‌ها را ذخیره کنید.",
  "error.provider.archiveSpecialFile": "آرشیو محیط اجرا حاوی یک لینک یا فایل ویژه است.",
  "error.provider.archiveUnsafePath": "آرشیو محیط اجرا حاوی یک مسیر ناامن است.",
  "error.provider.runtimeSpecialFile": "محیط اجرا حاوی یک لینک یا فایل ویژه است.",
  "error.provider.codexArchivePath": "آرشیو Codex دارای مسیر غیرمنتظره‌ای است.",
  "error.provider.codexVersionUnexpected": "نسخه غیرمنتظره محیط اجرای Codex.",
  "error.provider.claudeArchivePath": "آرشیو Claude دارای مسیر غیرمنتظره‌ای است.",
  "error.provider.claudePackageMismatch": "بسته Claude با کاتالوگ محیط اجرا مطابقت ندارد.",
  "error.provider.claudeChecksum": "مقدار کنترلی محیط اجرای Claude مطابقت ندارد.",
  "error.provider.claudeLicenseChecksum": "مقدار کنترلی مجوز Claude مطابقت ندارد.",
  "error.provider.opencodeArchivePath": "آرشیو OpenCode دارای مسیر غیرمنتظره‌ای است.",
  "error.provider.opencodePackageMismatch": "بسته OpenCode با کاتالوگ محیط اجرا مطابقت ندارد.",
  "error.provider.opencodeChecksum": "مقدار کنترلی محیط اجرای OpenCode مطابقت ندارد.",
  "error.provider.opencodeLicenseChecksum": "مقدار کنترلی مجوز OpenCode مطابقت ندارد.",
  "error.provider.grokChecksum": "مقدار کنترلی محیط اجرای Grok مطابقت ندارد.",
  "error.provider.grokLicenseChecksum": "مقدار کنترلی مجوز Grok مطابقت ندارد.",
  "error.provider.grokNoticesChecksum": "مقدار کنترلی اعلان‌های حقوقی Grok مطابقت ندارد.",
  "error.provider.bunArchivePath": "آرشیو Bun دارای مسیر غیرمنتظره‌ای است.",
  "error.provider.bunPackageMismatch": "بسته Bun با کاتالوگ محیط اجرا مطابقت ندارد.",
  "error.provider.bunChecksum": "مقدار کنترلی محیط اجرای Bun مطابقت ندارد.",
  "error.provider.bunLicenseChecksum": "مقدار کنترلی مجوز Bun مطابقت ندارد.",
  "error.provider.bunxDamaged": "اجراکننده مدیر بسته Bun موجود نیست یا آسیب دیده است.",
  "error.provider.releaseSourcesUnreachable":
    "OpenBot نتوانست به منابع انتشار ارائه‌دهنده دسترسی پیدا کند. اتصال را بررسی کنید و دوباره تلاش کنید.",
  "error.provider.runtimesUnsupported": "محیط‌های اجرای ارائه‌دهنده در این پلتفرم در دسترس نیستند.",
  "error.provider.closing": "OpenBot در حال بسته شدن است.",
  "error.provider.removeWhileOn": "پیش از برداشتن فایل دانلودشده ارائه‌دهنده، آن را غیرفعال کنید.",
  "error.provider.removeWhileDownloading": "صبر کنید دانلود تمام شود، سپس آن را بردارید.",
  "error.provider.removeIncomplete":
    "برنامه‌ای در حال استفاده از برخی فایل‌های این CLI است. آن را ببندید و دوباره تلاش کنید.",
  "error.provider.removeDownloadsFailed": "برداشتن فایل‌های دانلودشده CLI برای {providers} ممکن نشد.",
  "error.provider.cliOverride": "پیش از به‌روزرسانی در OpenBot، بازنویسی صریح مسیر CLI را بردارید.",
  "error.provider.runtimeUpdateIncomplete": "به‌روزرسانی محیط اجرا کامل نشد.",
  "error.provider.downloadHttp": "دانلود محیط اجرا با HTTP {status} ناموفق بود.",
  "error.provider.downloadNoData": "دانلود محیط اجرا هیچ داده‌ای برنگرداند.",
  "error.provider.downloadStalled":
    "دانلود متوقف شد، زیرا به مدت 1 دقیقه هیچ داده‌ای دریافت نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.",
  "error.provider.downloadUnreachable": "یک فایل محیط اجرا دانلود نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.",
  "error.provider.downloadSize": "دانلود محیط اجرا اندازه غیرمنتظره‌ای دارد.",
  "error.provider.downloadIntegrity": "دانلود محیط اجرا در بررسی یکپارچگی رد شد.",
  "error.provider.runtimeReplacing": "محیط اجرا نصب نشد، زیرا نمونه دیگری در حال جایگزین کردن آن است.",
  "error.provider.runtimeFilesInUse":
    "محیط اجرا نصب نشد، زیرا برنامه دیگری فایل‌های آن را باز کرده است. آن برنامه را ببندید و دوباره تلاش کنید.",
  "error.provider.runtimeInstallFailed":
    "دانلود کامل شد، اما OpenBot نتوانست فایل‌ها را نصب کند. ممکن است آنتی‌ویروس یا برنامه دیگری آن‌ها را مسدود کرده باشد. دوباره تلاش کنید.",
  "error.provider.runtimeStartTimedOut":
    "دانلود کامل شد، اما برنامه به‌موقع اجرا نشد. ممکن است رایانه مشغول باشد. دوباره تلاش کنید. اگر این مشکل تکرار شد، رایانه‌ای را که OpenBot روی آن اجرا می‌شود راه‌اندازی مجدد کنید.",
  "error.provider.runtimeFilesNotInstalled":
    "دانلود کامل شد، اما OpenBot نتوانست فایل‌ها را روی این رایانه نصب کند. دوباره تلاش کنید. اگر خطا ادامه داشت، مشکل را به OpenBot گزارش دهید.",
  "error.provider.runtimeSetupFailed": "OpenBot نتوانست راه‌اندازی را به پایان برساند. دوباره تلاش کنید.",
  "error.provider.metadataHttp": "دانلود فراداده محیط اجرا با HTTP {status} ناموفق بود.",
  "error.provider.metadataIntegrity": "فراداده محیط اجرا در بررسی یکپارچگی رد شد.",
  "error.provider.diskSpace": "فضای خالی دیسک برای این ارائه‌دهنده کافی نیست.",
  "error.provider.storageLimit":
    "OpenBot به سقف فضای ذخیره‌سازی خود در این رایانه رسیده است. مقداری فضا آزاد کنید و دوباره تلاش کنید.",
  "error.provider.unexpectedVersion": "محیط اجرای ارائه‌دهنده نسخه غیرمنتظره‌ای برگرداند.",
  "error.provider.metadataNoData": "دانلود فراداده محیط اجرا هیچ داده‌ای برنگرداند.",
  "error.provider.metadataTooLarge": "فراداده محیط اجرا بیش از حد بزرگ است.",
  "error.provider.requestFailed": "OpenBot نتوانست {url} را دانلود کند. {reason}",
  "error.provider.installRecordMismatch": "سابقه نصب محیط اجرا مطابقت ندارد.",
  "error.provider.runtimeChecksum": "مقدار کنترلی محیط اجرای ارائه‌دهنده مطابقت ندارد.",
  "error.provider.codexReleaseShape": "نسخه منتشرشده Codex ساختار غیرمنتظره‌ای دارد.",
  "error.provider.codexReleaseNoDownload": "نسخه منتشرشده Codex هیچ فایل دانلود قابل تأییدی برای این رایانه ندارد.",
  "error.provider.claudeReleaseShape": "نسخه منتشرشده Claude ساختار غیرمنتظره‌ای دارد.",
  "error.provider.grokReleaseVersion": "نسخه منتشرشده Grok شماره نسخه غیرمنتظره‌ای دارد.",
  "error.provider.blockedListShape": "فهرست نسخه‌های مسدودشده ساختار غیرمنتظره‌ای دارد.",
  "error.provider.releaseNoDownload": "نسخه منتشرشده {name} هیچ فایل دانلود قابل تأییدی ندارد.",
  "error.provider.releaseSizeUnknown": "اندازه دانلود نسخه منتشرشده نامشخص است.",
  "error.provider.releaseMetadataNotObject": "فراداده انتشار یک شیء JSON نیست.",
  "error.provider.releaseCheckHttp": "بررسی نسخه منتشرشده با HTTP {status} ناموفق بود.",
  "error.provider.releaseMetadataTooLarge": "فراداده انتشار بیش از حد بزرگ است.",
  "error.provider.idInvalid": "شناسه ارائه‌دهنده باید شامل حروف کوچک انگلیسی، رقم‌ها، `-` یا `_` باشد.",
  "error.provider.baseUrlInvalid": "آدرس پایه یک URL معتبر نیست.",
  "error.provider.baseUrlProtocol": "آدرس پایه باید با http:// یا https:// شروع شود.",
  "error.provider.baseUrlCredentials":
    "آدرس پایه نباید نام کاربری یا رمز عبور داشته باشد. اطلاعات احراز هویت را در یک هدر قرار دهید.",
  "error.provider.modelsRequired": "حداقل یک مدل لازم است.",
  "error.provider.modelsTooMany": "تعداد مدل‌ها بیش از حد زیاد است.",
  "error.provider.modelIdCharacter": "شناسه یک مدل دارای کاراکتر غیرقابل استفاده است.",
  "error.provider.modelIdDuplicate": "دو مدل شناسه یکسانی دارند.",
  "error.provider.contextWindowInvalid": "پنجره زمینه مدل باید یک عدد صحیح از توکن‌ها بین {min} تا {max} باشد.",
  "error.provider.maxOutputInvalid": "حداکثر خروجی مدل باید یک عدد صحیح از توکن‌ها بین {min} تا {max} باشد.",
  "error.provider.maxOutputAboveWindow": "حداکثر خروجی مدل باید کمتر از پنجره زمینه آن باشد.",
  "error.provider.reasoningEffortsInvalid": "سطح‌های استدلال مدل معتبر نیستند.",
  "error.provider.inputsInvalid": "انواع ورودی مدل معتبر نیستند.",
  "error.provider.headersTooMany": "تعداد هدرها بیش از حد زیاد است.",
  "error.provider.headerNameCharacter": "نام یک هدر دارای کاراکتری است که HTTP مجاز نمی‌داند.",
  "error.provider.headerNameTooLong": "نام یک هدر بیش از حد طولانی است.",
  "error.provider.headerNameDuplicate": "دو هدر نام یکسانی دارند.",
  "error.provider.headerValueInvalid": "مقدار یک هدر وارد نشده یا بیش از حد طولانی است.",
  "error.provider.headerValueCharacter": "مقدار یک هدر دارای کاراکتری است که HTTP مجاز نمی‌داند.",
  "error.provider.headerValueMissing": "هدر {name} به یک مقدار نیاز دارد.",
  "error.provider.apiKeyTooLong": "کلید API بیش از حد طولانی است.",
  "error.provider.localOnly": "ارائه‌دهندگان فقط روی رایانه‌ای قابل تغییرند که عامل‌ها روی آن اجرا می‌شوند.",
  "error.provider.keyRequired": "کلید ارائه‌دهنده الزامی است.",
  "error.provider.keyTooLong": "کلید ارائه‌دهنده بیش از حد طولانی است.",
  "error.provider.keyInvalidCharacters": "کلید ارائه‌دهنده شامل فاصله یا کاراکتری است که در کلید مجاز نیست.",
  "error.provider.noModel": "ارائه‌دهنده انتخاب‌شده هیچ مدل در دسترسی ندارد.",
  "error.provider.noModelNamed": "{provider} هیچ مدل در دسترسی ندارد.",
  "error.provider.acpModelsNotLoaded": "{provider} نتوانست مدل‌های خود را بارگذاری کند. پیام خود را دوباره ارسال کنید.",
  "error.provider.acpNoModels": "CLI مربوط به ACP هیچ مدل ACP اعلام نکرد. OpenBot مدلی را به‌صورت جایگزین حدس نمی‌زند.",
  "error.provider.endpointRemoveBusy": "پیش از برداشتن این نقطه پایانی، صبر کنید نوبت فعال و صف به پایان برسند.",
  "error.provider.codexOutdated":
    "نسخه Codex CLI {version} بیش از حد قدیمی است. OpenBot به نسخه 0.156.0 یا جدیدتر نیاز دارد.",
  "error.provider.codexNotStarted": "Codex CLI پیدا شد اما اجرا نشد.",
  "error.provider.codexNotStartedHint":
    "Codex CLI پیدا شد اما اجرا نشد. دستور `codex --version` را در یک ترمینال جدید اجرا کنید.",
  "error.provider.codexManagedNotStarted": "ChatGPT دانلود شد اما اجرا نشد. آن را دوباره در OpenBot دانلود کنید.",
  "error.provider.codexMissing": "ChatGPT دانلود نشده است. برای ادامه، آن را در OpenBot دانلود کنید.",
  "error.provider.claudeOutdated":
    "نسخه Claude Code {version} بیش از حد قدیمی است. OpenBot به نسخه 2.1.232 یا جدیدتر نیاز دارد.",
  "error.provider.claudeNotStarted": "Claude CLI پیدا شد اما اجرا نشد.",
  "error.provider.claudeNotStartedHint":
    "Claude CLI پیدا شد اما اجرا نشد. دستور `claude --version` را در یک ترمینال جدید اجرا کنید.",
  "error.provider.claudeManagedNotStarted": "Claude دانلود شد اما اجرا نشد. آن را دوباره در OpenBot دانلود کنید.",
  "error.provider.claudeMissing": "Claude دانلود نشده است. برای ادامه، آن را در OpenBot دانلود کنید.",
  "error.provider.claudeCannotReadOpenBotFiles":
    "این Claude Code نمی‌تواند فایل‌هایی را که OpenBot به آن می‌دهد باز کند. این مشکل ممکن است هنگام اجرا در WSL رخ دهد. اگر در بخش ارائه‌دهندگان گزینه «استفاده از نسخه OpenBot» برای Claude نمایش داده می‌شود، آن را انتخاب کنید. در غیر این صورت، این Claude Code را از PATH در رایانه‌ای که OpenBot روی آن اجرا می‌شود بردارید، سپس OpenBot را راه‌اندازی مجدد کنید.",
  "error.provider.grokOutdated":
    "نسخه Grok CLI {version} بیش از حد قدیمی است. OpenBot به نسخه 1.0.5 یا جدیدتر نیاز دارد.",
  "error.provider.grokNotStarted": "Grok CLI پیدا شد اما اجرا نشد.",
  "error.provider.grokNotStartedHint":
    "Grok CLI پیدا شد اما اجرا نشد. دستور `grok --version` را در یک ترمینال جدید اجرا کنید.",
  "error.provider.grokMissing": "Grok دانلود نشده است. برای ادامه، آن را در OpenBot دانلود کنید.",
  "error.provider.opencodeNotStarted": "OpenCode اجرا نشد. دستور `opencode --version` را در یک ترمینال اجرا کنید.",
  "error.provider.opencodeMissing": "OpenCode دانلود نشده است. برای ادامه، آن را در OpenBot دانلود کنید.",
  "error.provider.codexVersionUnreadable": "خواندن نسخه Codex CLI ممکن نشد.",
  "error.provider.claudeVersionUnreadable": "خواندن نسخه Claude CLI ممکن نشد.",
  "error.provider.grokVersionUnreadable": "خواندن نسخه Grok CLI ممکن نشد.",
  "error.provider.opencodeVersionUnreadable": "خواندن نسخه OpenCode CLI ممکن نشد.",
  "error.provider.bunVersionUnreadable": "خواندن نسخه محیط اجرای Bun ممکن نشد.",
  "error.provider.connectBeforeProfile": "پیش از ساخت نمایه، ارائه‌دهنده انتخاب‌شده را متصل کنید.",
  "error.provider.cliNotReady": "CLI مربوط به {provider} آماده نیست یا وارد حساب نشده است.",
  "error.provider.cliTimedOut": "{provider} به‌موقع پاسخ نداد. ممکن است رایانه مشغول باشد. OpenBot دوباره تلاش می‌کند.",
  "error.provider.cliTimedOutRefresh":
    "{provider} به‌موقع پاسخ نداد. ممکن است رایانه مشغول باشد. برای تلاش دوباره، ارائه‌دهندگان را تازه‌سازی کنید.",
  "error.provider.stoppedBeforeStart": "{provider} پیش از شروع این پیام متوقف شد. پیام را دوباره ارسال کنید.",
  "error.provider.acpNotReadyBeforeStart":
    "{provider} آماده نبود، بنابراین این پیام شروع نشد. لحظه‌ای صبر کنید و پیام را دوباره ارسال کنید.",
  "error.provider.taskStartFailed":
    "{provider} نتوانست این کار را شروع کند. دوباره تلاش کنید یا {provider} را در ارائه‌دهندگان راه‌اندازی مجدد کنید.",
  "error.provider.taskTurnEnded": "{provider} پیش از پایان این کار متوقف شد. دوباره تلاش کنید.",
  "error.provider.sessionStartTimedOut":
    "{provider} به‌موقع چت جدیدی باز نکرد، بنابراین این پیام شروع نشد. روی رایانه‌ای که OpenBot اجرا می‌شود، بخش ارائه‌دهندگان را باز کنید، {provider} را انتخاب کنید و روی «راه‌اندازی مجدد» بزنید. سپس دوباره تلاش کنید.",
  "error.provider.sessionResumeTimedOut":
    "{provider} به‌موقع این چت را باز نکرد، بنابراین این پیام شروع نشد. روی رایانه‌ای که OpenBot اجرا می‌شود، بخش ارائه‌دهندگان را باز کنید، {provider} را انتخاب کنید و روی «راه‌اندازی مجدد» بزنید. سپس دوباره تلاش کنید.",
  "error.provider.acpSessionOpenTimedOut":
    "{provider} به‌موقع این چت را باز نکرد، بنابراین این پیام شروع نشد. پیام را دوباره ارسال کنید.",
  "error.provider.serviceUnreachable":
    "{provider} نمی‌تواند به سرویس خود متصل شود. اتصال اینترنت خود را بررسی کنید. OpenBot دوباره تلاش می‌کند.",
  "error.provider.serviceUnreachableRefresh":
    "{provider} نمی‌تواند به سرویس خود متصل شود. اتصال اینترنت خود را بررسی کنید، سپس ارائه‌دهندگان را تازه‌سازی کنید.",
  "error.provider.serviceUnreachableTryAgain":
    "{provider} نمی‌تواند به سرویس خود متصل شود. اتصال اینترنت خود را بررسی کنید و دوباره تلاش کنید.",
  "error.provider.acpStartTimedOut": "{provider} ظرف {seconds} ثانیه راه‌اندازی نشد. ممکن است رایانه مشغول باشد.",
  "error.provider.acpModelsTimedOut":
    "{provider} ظرف {seconds} ثانیه فهرست مدل‌های خود را ارائه نداد. ممکن است رایانه مشغول باشد.",
  "error.provider.startStopped":
    "{provider} چند بار پشت سر هم اجرا نشد، بنابراین OpenBot تلاش را متوقف کرد. برای تلاش دوباره، ارائه‌دهندگان را تازه‌سازی کنید.",
  "error.provider.startPaused":
    "{provider} چند بار پشت سر هم اجرا نشد. OpenBot با پیام یا روتین بعدی دوباره تلاش می‌کند. برای تلاش همین حالا، ارائه‌دهندگان را تازه‌سازی کنید.",
  "error.provider.tempDiskSpace":
    "{provider} برای شروع به حداقل 1 GB فضای خالی دیسک نیاز دارد. مقداری فضا آزاد کنید و ارائه‌دهندگان را تازه‌سازی کنید.",
  "error.provider.noCodeSignIn": "امکان ورود به {provider} با کد وجود ندارد.",
  "error.provider.codeLoginNoLink": "ارائه‌دهنده لینک ورودی نمایش نداد. دوباره تلاش کنید.",
  "error.provider.hostSignInEnded": "{provider} فرایند ورود را به پایان نرساند. دوباره تلاش کنید.",
  "error.provider.codeLoginNotWaiting": "هیچ فرایند ورودی منتظر کد نیست. ورود را دوباره شروع کنید.",
  "error.provider.codeLoginBadCode": "کدی را که صفحه ورود نمایش می‌دهد بچسبانید.",
  "error.provider.codeLoginRefused": "ارائه‌دهنده کد را نپذیرفت. ورود را دوباره شروع کنید.",
  "error.provider.codeLoginNotFinished": "فرایند ورود به پایان نرسید. ورود را دوباره شروع کنید.",
  "error.provider.codeLoginUnsupported":
    "این سرور از ورود با کد چسبانده‌شده پشتیبانی نمی‌کند. در مرورگر خود رایانه سرور وارد حساب شوید.",
  "error.provider.claudeLoginNotSaved":
    "Claude نتوانست اطلاعات ورود خود را روی Mac ذخیره کند. Mac اجراکننده OpenBot را راه‌اندازی مجدد کنید و دوباره Claude را متصل کنید.",
  "error.provider.cliBusyRetry":
    "CLI مربوط به {provider} در حال انجام یک نوبت است. صبر کنید تمام شود و دوباره تلاش کنید.",
  "error.provider.cliSigningIn":
    "CLI مربوط به {provider} در حال ورود است. ورود را تمام یا لغو کنید، سپس به‌روزرسانی کنید.",
  "error.provider.cliSelectFailed": "OpenBot نتوانست CLI مدیریت‌شده نصب‌شده را انتخاب کند.",
  "error.provider.noAuthenticatedAccount": "{provider} هیچ حساب احراز هویت‌شده‌ای برنگرداند.",
  "error.provider.codexModelProvider":
    "Codex روی این رایانه از ارائه‌دهنده مدل دیگری استفاده می‌کند و آن ارائه‌دهنده از ورود ChatGPT یا کلید API مربوط به OpenAI استفاده نمی‌کند. عامل‌های ChatGPT اکنون می‌توانند از آن ارائه‌دهنده استفاده کنند. برای استفاده از حساب ChatGPT خود، ارائه‌دهنده مدل Codex را دوباره روی OpenAI قرار دهید.",
  "error.provider.signInExpired": "اعتبار ورود شما به {provider} منقضی شده است. برای ادامه دوباره وارد شوید.",
  "error.provider.claudeFolderUnavailable":
    "Claude نمی‌تواند ورود خود را تمدید کند، زیرا پوشه {path} در دسترس نیست. درایو دارای این پوشه را متصل کنید یا نام لینک را تغییر دهید تا Claude بتواند پوشه جدیدی بسازد، سپس دوباره تلاش کنید.",
  "error.provider.claudeFolderReadOnly":
    "Claude نمی‌تواند ورود خود را تمدید کند، زیرا امکان نوشتن در پوشه {path} را ندارد. به حساب کاربری خود دسترسی نوشتن در این پوشه را بدهید، سپس پیام خود را دوباره ارسال کنید.",
  "error.provider.cliActivateFailed": "OpenBot نتوانست CLI مدیریت‌شده را فعال کند.",
  "error.provider.noMainlandChinaSignIn": "{provider} امکان ورود برای سرزمین اصلی چین را ندارد.",
  "error.provider.cliNewVersionNotStarted": "نسخه جدید اجرا نشد.",
  "error.provider.cliVersionNotStarted":
    "نسخه {version} روی این رایانه اجرا نمی‌شود. OpenBot نسخه‌ای را که کار می‌کند حفظ می‌کند.",
  "error.provider.cliBusyReconnect":
    "CLI مربوط به {provider} در حال انجام یک نوبت است. صبر کنید تمام شود و دوباره متصل شوید.",
  "error.provider.signOutBusyAgents":
    "این عامل‌ها هنوز از {provider} استفاده می‌کنند: {agents}. کار آن‌ها را متوقف کنید یا صبر کنید تمام شود، سپس اتصال را قطع کنید. یک عامل نمی‌تواند ارائه‌دهنده‌ای را که خودش استفاده می‌کند قطع کند.",
  "error.provider.signOutBusyBackground":
    "OpenBot هنوز برای کارهای پس‌زمینه از {provider} استفاده می‌کند. لحظه‌ای صبر کنید، سپس اتصال را قطع کنید.",
  "error.provider.opencodeCredentialsRejected":
    "ارائه‌دهنده مدل کلید API را رد کرد. کلید OpenCode را در تنظیمات، یا کلید ارائه‌دهنده را با دستور `opencode auth login` اصلاح کنید. سپس دوباره تلاش کنید یا مدل دیگری انتخاب کنید.\n{detail}",
  "error.provider.opencodeAuthRequired":
    "OpenCode برای ارائه‌دهنده مدل «{provider}» ورود ثبت‌شده‌ای ندارد. مدلی با برچسب «رایگان» انتخاب کنید یا ارائه‌دهنده را متصل کنید: کلید OpenCode Go را در تنظیمات OpenCode بچسبانید یا دستور `opencode auth login` را در ترمینال اجرا کنید، سپس دوباره تلاش کنید.",
  "error.provider.opencodeAuthRequiredUnknown":
    "OpenCode برای ارائه‌دهنده این مدل ورود ثبت‌شده‌ای ندارد. مدلی با برچسب «رایگان» انتخاب کنید یا ارائه‌دهنده را متصل کنید: کلید OpenCode Go را در تنظیمات OpenCode بچسبانید یا دستور `opencode auth login` را در ترمینال اجرا کنید، سپس دوباره تلاش کنید.",
  "error.provider.opencodeProviderRefused":
    "ارائه‌دهنده مدل «{provider}» درخواست را رد کرد. OpenCode کلیدی برای این ارائه‌دهنده دارد، بنابراین مشکل می‌تواند از شبکه شما باشد: برخی ارائه‌دهندگان VPNها، پروکسی‌ها یا برخی کشورها را مسدود می‌کنند. VPN را خاموش کنید یا از شبکه دیگری استفاده کنید و دوباره تلاش کنید. اگر خطا ادامه داشت، ممکن است کلید نادرست باشد: دستور `opencode auth login` را در ترمینال اجرا کرده و کلید را دوباره وارد کنید.",
  "error.provider.opencodeProviderKeyRefused":
    "ارائه‌دهنده مدل «{provider}» کلید API را که OpenCode برای آن دارد رد کرد. دستور `opencode auth login` را در ترمینال اجرا کنید و کلید صحیح این ارائه‌دهنده را وارد کنید، سپس دوباره تلاش کنید.",
  "error.provider.opencodeFreeModelRefused":
    "OpenCode این مدل رایگان را رد کرد. برخی مدل‌های رایگان در همه کشورها در دسترس نیستند. مدل دیگری با برچسب «رایگان» انتخاب کنید یا یک کلید OpenCode Go در تنظیمات OpenCode بچسبانید و یک مدل OpenCode Go انتخاب کنید.",
  "error.provider.customEndpointKeyRefused":
    "نقطه پایانی «{provider}» کلید API یا هدرهای خود را رد کرد. آن‌ها را دوباره در تنظیمات سرور > ارائه‌دهندگان وارد کنید و دوباره تلاش کنید.",
  "error.provider.customEndpointAccessRefused":
    "نقطه پایانی «{provider}» درخواست را رد کرد. ممکن است کلید API یا هدرهای آن نادرست باشند یا حساب آن مجاز به استفاده از این مدل نباشد. آن‌ها را در تنظیمات سرور > ارائه‌دهندگان بررسی کنید یا مدل دیگری انتخاب کنید، سپس دوباره تلاش کنید.",
  "error.provider.customEndpointRefusalReason":
    "نقطه پایانی «{provider}» درخواست را رد کرد. بعداً دوباره تلاش کنید، آن را در تنظیمات سرور > ارائه‌دهندگان بررسی کنید یا مدل دیگری انتخاب کنید. دلیل:\n{detail}",
  "error.provider.customEndpointKeyMissing":
    "نقطه پایانی «{provider}» به کلید API نیاز دارد. کلید را در تنظیمات سرور > ارائه‌دهندگان اضافه کنید و دوباره تلاش کنید.",
  "error.provider.customEndpointEffortRefused":
    "نقطه پایانی «{provider}» سطح استدلال این مدل را رد کرد. در تنظیمات سرور > ارائه‌دهندگان، «{provider}» را ویرایش کنید. در بخش «سطح‌های استدلال»، فقط سطح‌هایی را که این مدل می‌پذیرد نگه دارید یا «بدون استدلال» را انتخاب کنید، سپس دوباره تلاش کنید.",
  "error.provider.customEndpointEffortNeeded":
    "این مدل به یکی از این سطح‌های استدلال نیاز دارد: {levels}. در تنظیمات سرور > ارائه‌دهندگان، «{provider}» را ویرایش کنید. در بخش «سطح‌های استدلال»، فقط همین سطح‌ها را انتخاب کنید و دوباره تلاش کنید.",
  "error.provider.customEndpointNotFound":
    "OpenBot نمی‌تواند {host} را که آدرس نقطه پایانی «{provider}» است پیدا کند. آدرس پایه آن را در تنظیمات سرور > ارائه‌دهندگان بررسی کنید. اگر آدرس درست است، اتصال شبکه رایانه‌ای را که OpenBot روی آن اجرا می‌شود بررسی کنید و دوباره تلاش کنید.\n{detail}",
  "error.provider.customEndpointRefused":
    "نقطه پایانی «{provider}» در {host} اتصال را نپذیرفت یا آن را بست. مطمئن شوید سرور آن در حال اجرا است و فایروال یا پروکسی آن را مسدود نکرده است، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.customEndpointCertificate":
    "گواهی امنیتی نقطه پایانی «{provider}» در {host} روی رایانه‌ای که OpenBot اجرا می‌شود مورد اعتماد نیست. در تنظیمات سرور > ارائه‌دهندگان، از آدرسی با گواهی معتبر استفاده کنید یا گواهی را به آن رایانه اضافه کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.customEndpointRequestNotFound":
    "نقطه پایانی «{provider}» در {host} نتوانست این مدل یا آدرس درخواست را پیدا کند. در تنظیمات سرور > ارائه‌دهندگان، آدرس پایه و شناسه مدل «{provider}» را بررسی کنید یا مدل دیگری انتخاب کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.customEndpointUnreachable":
    "OpenBot نتوانست به نقطه پایانی «{provider}» در {host} متصل شود. آدرس پایه آن را در تنظیمات سرور > ارائه‌دهندگان و اتصال شبکه رایانه‌ای را که OpenBot اجرا می‌شود بررسی کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.opencodeKeyExpired":
    "کلید API مربوط به OpenCode منقضی شده است. کلید جدیدی در OpenCode Console بسازید، آن را در تنظیمات OpenCode بچسبانید و دوباره تلاش کنید.",
  "error.provider.opencodeKeyRefused":
    "OpenCode Go کلید API ذخیره‌شده شما را رد کرد. ممکن است کلید منقضی شده باشد. کلید جدیدی در OpenCode Console بسازید، آن را در تنظیمات OpenCode بچسبانید و دوباره تلاش کنید.",
  "error.provider.opencodeOwnGoKeyRefused":
    "OpenCode از کلیدی که در OpenBot ذخیره کرده‌اید استفاده نکرد، بلکه از کلید OpenCode Go دیگری استفاده کرد که خودش نگه می‌دارد و OpenCode Go آن کلید را رد کرد. برای برداشتن آن کلید، دستور `opencode auth logout opencode-go` را در ترمینال روی رایانه‌ای که عامل روی آن اجرا می‌شود اجرا کنید و کلید را انتخاب کنید، سپس دوباره تلاش کنید.",
  "error.provider.opencodeGoRequestRefused":
    "OpenCode Go درخواست را رد کرد. کلید API جدید این مشکل را حل نمی‌کند. ممکن است طرح OpenCode Go شما فعال نباشد یا OpenCode Go شبکه شما را مسدود کرده باشد: برخی سرویس‌ها VPNها، پروکسی‌ها یا برخی کشورها را مسدود می‌کنند. در OpenCode Console مطمئن شوید طرح شما فعال است یا VPN را خاموش کنید، سپس دوباره تلاش کنید. همچنین می‌توانید مدل دیگری انتخاب کنید.",
  "error.provider.opencodeGoRefusalReason":
    "OpenCode Go درخواست را رد کرد. طرح و کلید API خود را در OpenCode Console بررسی کنید یا مدل دیگری انتخاب کنید.\n{detail}",
  "error.provider.opencodeServiceFailure":
    "OpenCode نتوانست این نوبت را تکمیل کند، زیرا سرویس محلی آن دچار خطا شد. دوباره تلاش کنید. اگر خطا ادامه داشت، OpenCode را در تنظیمات دوباره متصل کنید.",
  "error.provider.opencodeStorageFailure":
    "OpenCode نتوانست این نوبت را در حافظه خود ذخیره کند، بنابراین نوبت متوقف شد. پیام خود را دوباره ارسال کنید. اگر این مشکل زیاد رخ می‌دهد، اجازه دهید هم‌زمان عامل‌های OpenCode کمتری کار کنند و مطمئن شوید دیسک فضای خالی دارد.",
  "error.provider.opencodeEventTooLarge":
    "OpenCode متوقف شد، زیرا یک عامل فایلی را باز کرد که برای آن بیش از حد بزرگ است. این موضوع کار همه عامل‌های OpenCode را هم‌زمان متوقف کرد. پیام خود را دوباره ارسال کنید. به عامل‌های خود بگویید فایل‌های بزرگ‌تر از حدود 7 MB را باز نکنند.",
  "error.provider.opencodeStillStarting": "OpenCode به‌موقع بارگذاری نشد. OpenBot دوباره تلاش می‌کند.",
  "error.provider.opencodeLocalServiceBlocked":
    "OpenCode نمی‌تواند به سرویس محلی خود روی رایانه‌ای که در آن اجرا می‌شود دسترسی پیدا کند. ممکن است فایروال، برنامه امنیتی، پروکسی یا VPN آن را مسدود کرده باشد. دسترسی OpenCode را در آن برنامه مجاز کنید و دوباره تلاش کنید.",
  "error.provider.opencodeRateLimited":
    "ارائه‌دهنده مدل درخواست را به دلیل محدودیت نرخ درخواست رد کرد. چند دقیقه صبر کنید یا مدل دیگری انتخاب کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.opencodeRateLimitedMinutes":
    "ارائه‌دهنده مدل درخواست را به دلیل محدودیت نرخ درخواست رد کرد و حدود {minutes} دقیقه دیگر دوباره درخواست‌ها را می‌پذیرد. صبر کنید یا مدل دیگری انتخاب کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.opencodeRateLimitedHours":
    "ارائه‌دهنده مدل درخواست را به دلیل محدودیت نرخ درخواست رد کرد و حدود {hours} ساعت دیگر دوباره درخواست‌ها را می‌پذیرد. صبر کنید یا مدل دیگری انتخاب کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.opencodeBilling":
    "ارائه‌دهنده مدل درخواست را به دلیل صورت‌حساب حساب رد کرد. صبر کردن این مشکل را برطرف نمی‌کند. روش پرداخت یا اعتبار به حساب ارائه‌دهنده اضافه کنید یا مدل دیگری انتخاب کنید.\n{detail}",
  "error.provider.opencodeInvalidUpload":
    "ارائه‌دهنده مدل OpenCode یک درخواست بارگذاری نامعتبر گزارش داد. مدل دیگری انتخاب کنید و ادامه دهید. پیش از ایجاد دوباره روتین‌های ذخیره‌شده، آن‌ها را بررسی کنید.\n{detail}",
  "error.provider.opencodeUnreadableContent":
    "این مدل نمی‌تواند فایل یا تصویری را در این چت بخواند. OpenBot یک نشست جدید OpenCode با تاریخچه چت شروع کرد. پیام خود را بدون فایل دوباره ارسال کنید یا مدلی انتخاب کنید که بتواند فایل‌ها را بخواند. اگر این مدل را به یک ارائه‌دهنده سفارشی افزوده‌اید، گزینه «تصاویر» را در بخش «موارد پذیرفته‌شده» تنظیمات آن بردارید.",
  "error.provider.opencodeOutOfMemory":
    "سرور مدل برای این چت با کمبود حافظه مواجه شد. یک چت جدید شروع کنید یا مدل را با طول زمینه کوچک‌تر بارگذاری کنید و همان اندازه پنجره را در تنظیمات ارائه‌دهنده OpenBot وارد کنید.",
  "error.provider.opencodeContextTooSmall":
    "این چت در پنجره زمینه مدل جا نمی‌شود. در Ollama یا LM Studio، مدل را با طول زمینه بزرگ‌تر بارگذاری کنید و همان اندازه پنجره را در تنظیمات ارائه‌دهنده OpenBot وارد کنید، یا مدل بزرگ‌تری انتخاب کنید.",
  "error.provider.customEndpointContextTooSmall":
    "این چت در پنجره زمینه مدل جا نمی‌شود. پنجره زمینه واقعی مدل را در تنظیمات ارائه‌دهنده OpenBot وارد کنید یا مدلی با پنجره بزرگ‌تر انتخاب کنید.",
  "error.provider.opencodeTokensPerMinuteTooSmall":
    "طرح ارائه‌دهنده مدل فقط {limit} توکن در دقیقه می‌پذیرد. این پیام به {requested} توکن نیاز دارد، زیرا دستورالعمل‌ها و ابزارهای عامل را هم شامل می‌شود. صبر کردن یا کوتاه‌تر کردن پیام کمکی نمی‌کند. مدل دیگری یا طرح بزرگ‌تری در حساب ارائه‌دهنده انتخاب کنید.",
  "error.provider.opencodeFreeLimit":
    "مدل‌های رایگان OpenCode به سقف مصرف خود رسیده‌اند. همه مدل‌های رایگان در این سقف شریک‌اند. برای ادامه، یک کلید OpenCode Go در تنظیمات OpenCode بچسبانید یا مدلی از ارائه‌دهنده دیگری انتخاب کنید.",
  "error.provider.opencodeFreeLimitResetMinutes": {
    one: "مدل‌های رایگان OpenCode به سقف مصرف خود رسیده‌اند. همه مدل‌های رایگان در این سقف شریک‌اند و به یک حساب خاص وابسته نیست. این سقف حدود {count} دقیقه دیگر بازنشانی می‌شود. برای ادامه همین حالا، یک کلید OpenCode Go در تنظیمات OpenCode بچسبانید یا مدلی از ارائه‌دهنده دیگری انتخاب کنید.",
    other:
      "مدل‌های رایگان OpenCode به سقف مصرف خود رسیده‌اند. همه مدل‌های رایگان در این سقف شریک‌اند و به یک حساب خاص وابسته نیست. این سقف حدود {count} دقیقه دیگر بازنشانی می‌شود. برای ادامه همین حالا، یک کلید OpenCode Go در تنظیمات OpenCode بچسبانید یا مدلی از ارائه‌دهنده دیگری انتخاب کنید.",
  },
  "error.provider.opencodeFreeLimitResetHours": {
    one: "مدل‌های رایگان OpenCode به سقف مصرف خود رسیده‌اند. همه مدل‌های رایگان در این سقف شریک‌اند و به یک حساب خاص وابسته نیست. این سقف حدود {count} ساعت دیگر بازنشانی می‌شود. برای ادامه همین حالا، یک کلید OpenCode Go در تنظیمات OpenCode بچسبانید یا مدلی از ارائه‌دهنده دیگری انتخاب کنید.",
    other:
      "مدل‌های رایگان OpenCode به سقف مصرف خود رسیده‌اند. همه مدل‌های رایگان در این سقف شریک‌اند و به یک حساب خاص وابسته نیست. این سقف حدود {count} ساعت دیگر بازنشانی می‌شود. برای ادامه همین حالا، یک کلید OpenCode Go در تنظیمات OpenCode بچسبانید یا مدلی از ارائه‌دهنده دیگری انتخاب کنید.",
  },
  "error.provider.opencodeProviderFailed":
    "ارائه‌دهنده مدل در سمت خود دچار خطا شد. اتصال شما علت مشکل نیست. بعداً دوباره تلاش کنید یا مدل دیگری انتخاب کنید.\n{detail}",
  "error.provider.opencodeModelUnavailable":
    "این مدل برای شما در دسترس نیست. مدل دیگری برای این عامل انتخاب کنید.\n{detail}",
  "error.provider.opencodeRequestNotFound":
    "ارائه‌دهنده مدل نتوانست این مدل یا آدرس درخواست را پیدا کند. مدل دیگری انتخاب کنید و پیام خود را دوباره ارسال کنید.\n{detail}",
  "error.provider.opencodeIncompleteReply":
    "پاسخ مدل ناقص ماند یا معتبر نبود. پیام خود را دوباره ارسال کنید یا مدل دیگری انتخاب کنید.\n{detail}",
  "error.provider.opencodeOutputLimit":
    "پاسخ مدل 3 بار طولانی‌تر از سقف خروجی آن بود، بنابراین نوبت متوقف شد. سطح استدلال پایین‌تری یا مدل دیگری انتخاب کنید، سپس پیام خود را دوباره ارسال کنید.",
  "error.provider.opencodeOutputLimitEndpoint":
    "پاسخ مدل 3 بار طولانی‌تر از سقف خروجی آن بود، بنابراین نوبت متوقف شد. در تنظیمات، بخش «ارائه‌دهنده سفارشی» را باز کنید، روی «ویرایش» این نقطه پایانی بزنید و «حداکثر خروجی» بزرگ‌تری برای این مدل تنظیم کنید، یا سطح استدلال پایین‌تری یا مدل دیگری انتخاب کنید.",
  "error.provider.opencodeOutputLimitEndpointNoLowerEffort":
    "پاسخ مدل 3 بار طولانی‌تر از سقف خروجی آن بود، بنابراین نوبت متوقف شد. در تنظیمات، بخش «ارائه‌دهنده سفارشی» را باز کنید، روی «ویرایش» این نقطه پایانی بزنید و «حداکثر خروجی» بزرگ‌تری برای این مدل تنظیم کنید، یا مدل دیگری انتخاب کنید.",
  "error.provider.opencodeOutputLimitNoLowerEffort":
    "پاسخ مدل 3 بار طولانی‌تر از سقف خروجی آن بود، بنابراین نوبت متوقف شد. مدل دیگری انتخاب کنید، سپس پیام خود را دوباره ارسال کنید.",
  "error.provider.opencodeContextFull":
    "این چت پنجره زمینه مدل را پر کرد، بنابراین جایی برای پاسخ باقی نماند. زمینه را فشرده کنید یا یک چت جدید شروع کنید، سپس پیام خود را دوباره ارسال کنید.",
  "error.provider.opencodeReasoningOverlap":
    "OpenCode نتوانست استدلال این مدل را در این سطح استدلال بخواند. سطح استدلال پایین‌تری یا مدل دیگری انتخاب کنید، سپس پیام خود را دوباره ارسال کنید.",
  "error.provider.opencodeModelNotServed":
    "ارائه‌دهنده مدل اکنون این مدل را به حساب شما ارائه نمی‌دهد. مدل دیگری انتخاب کنید، سپس پیام خود را دوباره ارسال کنید.",
  "error.provider.opencodeToolFormatRefused":
    "این مدل نمی‌تواند قالب ورودی یکی از ابزارهای برنامه‌های شما را بخواند، بنابراین این عامل پاسخ نداد. مدل دیگری انتخاب کنید یا برنامه‌ها را یکی‌یکی در فروشگاه > برنامه‌ها غیرفعال کنید و پیام خود را دوباره ارسال کنید. ممکن است این ابزار از یک سرور MCP در تنظیمات شخصی OpenCode شما آمده باشد.",
  "error.provider.opencodeSafetyBlocked":
    "ارائه‌دهنده مدل این پیام را به دلیل قوانین ایمنی خود مسدود کرد. درخواست خود را با کلمات دیگری دوباره ارسال کنید. اگر پیام‌های بعدی شما هم مسدود شدند، چت جدیدی شروع کنید یا مدل دیگری انتخاب کنید.",
  "error.provider.opencodeNetwork":
    "OpenCode نتوانست به ارائه‌دهنده مدل متصل شود. اتصال شبکه رایانه‌ای را که OpenBot اجرا می‌شود بررسی کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.opencodeConnectionClosed":
    "ارائه‌دهنده مدل پیش از پاسخ دادن اتصال را بست. این اتفاق در چت‌های بسیار طولانی بیشتر می‌افتد. چند دقیقه صبر کنید و پیام خود را دوباره ارسال کنید. اگر دوباره ناموفق بود، چت جدیدی شروع کنید یا یک مدل پشتیبان در تنظیمات عامل اضافه کنید.\n{detail}",
  "error.provider.codexStateBusy":
    "ChatGPT پس از راه‌اندازی قبلی هنوز در حال آماده‌سازی تاریخچه محلی خود است. چند دقیقه صبر کنید و دوباره تلاش کنید.",
  "error.provider.codexWorkspaceMissing":
    "{provider} فضای کاری را که انتخاب کردید نپذیرفت. دوباره وارد شوید و حساب شخصی یا فضای کار دیگری انتخاب کنید.",
  "error.provider.codexThreadInUse":
    "برنامه دیگری از Codex این چت را باز کرده است، مانند برنامه دسکتاپ Codex، یا Codex CLI یا افزونه یک IDE. در هر لحظه فقط یک برنامه می‌تواند در یک چت Codex بنویسد. چت را در آن برنامه ببندید و پیام خود را دوباره ارسال کنید.",
  "error.provider.codexHistoryBusy":
    "Codex مشغول ذخیره تاریخچه چت خود بود، بنابراین این پیام شروع نشد. لحظه‌ای صبر کنید و پیام خود را دوباره ارسال کنید. اگر این مشکل زیاد رخ می‌دهد، اجازه دهید هم‌زمان عامل‌های Codex کمتری کار کنند.",
  "error.provider.codexManagedPolicyRefused":
    "سیاست Codex سازمان شما اجازه دسترسی‌هایی را که این عامل استفاده می‌کند نمی‌دهد. از مدیر خود بخواهید سیاست را تغییر دهد یا ارائه‌دهنده دیگری برای این عامل انتخاب کنید.",
  "error.provider.realtimeLimitZero":
    "Linux ارائه‌دهنده را متوقف کرد، زیرا سقف پردازنده بلادرنگ OpenBot برابر با 0 است. این محدودیت از سیستم شما می‌آید. سرویس rtkit (`rtkit-daemon`) را نصب و اجرا کنید، دستور `systemctl --user restart xdg-desktop-portal` را اجرا کنید، سپس OpenBot را راه‌اندازی مجدد کنید. راه‌اندازی مجدد xdg-desktop-portal به‌تنهایی در نبود rtkit کمکی نمی‌کند.",
  "error.provider.cpuUnsupported":
    "پردازنده این رایانه نمی‌تواند این ارائه‌دهنده را اجرا کند. از ارائه‌دهنده دیگری استفاده کنید.",
  "error.provider.programNotAllowed":
    "این رایانه به OpenBot اجازه نمی‌دهد برنامه‌ها را از پوشه داده‌هایش اجرا کند. از مدیر این رایانه بخواهید این اجازه را بدهد.",
  "error.provider.programRefused":
    "سیستم‌عامل این رایانه نمی‌تواند این ارائه‌دهنده را اجرا کند. از ارائه‌دهنده دیگری استفاده کنید.",
  "error.provider.programRefusedUpdate":
    "سیستم‌عامل این رایانه نمی‌تواند نسخه جدید {provider} را اجرا کند. OpenBot از نسخه فعلی استفاده می‌کند.",
  "error.provider.largeMemoryPages":
    "این ارائه‌دهنده نمی‌تواند روی این کرنل Linux اجرا شود، زیرا کرنل از صفحات حافظه بزرگ‌تر از 4 KiB استفاده می‌کند (مانند Raspberry Pi 5 یا Asahi Linux). از کرنلی با صفحات 4 KiB یا از ارائه‌دهنده دیگری استفاده کنید.",
  "error.provider.ipv6Missing":
    "این ارائه‌دهنده به IPv6 نیاز دارد و IPv6 روی این رایانه خاموش است. IPv6 را روشن کنید و دوباره تلاش کنید. در WSL، عبارت ipv6.disable=1 را از .wslconfig حذف کنید و دستور wsl --shutdown را اجرا کنید.",
  "error.provider.windowsBlocked":
    "تنظیمات امنیتی Windows، مانند Smart App Control، مانع اجرای این ارائه‌دهنده شدند. از ارائه‌دهنده دیگری استفاده کنید.",
  "error.provider.windowsBlockedStart":
    "ممکن است Windows یا یک برنامه امنیتی روی رایانه‌ای که OpenBot اجرا می‌شود، مانند Smart App Control یا آنتی‌ویروس، مانع اجرای {provider} شده باشد. دوباره تلاش کنید. اگر دوباره ناموفق بود، از ارائه‌دهنده دیگری استفاده کنید.",
  "error.provider.windowsBlockedUpdate":
    "Windows یا یک برنامه امنیتی روی این رایانه، مانند Smart App Control یا آنتی‌ویروس، فایلی از نسخه جدید {provider} را مسدود کرد. OpenBot از نسخه فعلی استفاده می‌کند.",
  "error.provider.opencodeDatabaseNewer":
    "OpenCode نتوانست پایگاه داده خود را باز کند، زیرا نسخه جدیدتری از OpenCode آن را تغییر داده است. OpenCode را به نسخه 2 یا جدیدتر به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.provider.grokDefaultModelNotAllowed":
    "Grok اجرا نشد، زیرا تنظیم allowed_models در پیکربندی آن شامل مدل پیش‌فرضش نیست. مدل پیش‌فرض را به allowed_models اضافه کنید یا allowed_models را بردارید، سپس دوباره تلاش کنید.",
  "error.provider.hermesContextTooSmall":
    "Hermes اجرا نشد، زیرا پنجره زمینه مدل پیش‌فرض آن از 64,000 توکن مورد نیاز Hermes کوچک‌تر است. در Ollama، یا LM Studio یا سرور محلی دیگری، مدل را با طول زمینه بزرگ‌تر بارگذاری کنید، یا مدل پیش‌فرض دیگری در Hermes انتخاب کنید، سپس دوباره تلاش کنید.",
  "error.provider.opencodeNoAnswer":
    "مدل OpenCode نوبت را بدون پاسخ به پایان رساند. دوباره تلاش کنید یا مدل دیگری انتخاب کنید.",
  "error.provider.opencodeSubagentNoAnswer": "عامل فرعی بدون پاسخ متوقف شد. از عامل بخواهید آن را دوباره اجرا کند.",
  "error.provider.opencodeReasoningWithoutAnswer":
    "مدل OpenCode پس از استدلال خود نوبت را بدون پاسخ به پایان رساند. دوباره تلاش کنید یا مدل دیگری انتخاب کنید.",
  "error.provider.opencodeToolCallsAsText":
    "مدل OpenCode اقدامات خود را به‌صورت متن نوشت و آن‌ها را انجام نداد. دوباره تلاش کنید یا مدل دیگری انتخاب کنید.",
  "error.provider.acpNoAnswer":
    "{provider} نوبت را بدون پاسخ به پایان رساند. پیام را دوباره ارسال کنید یا چت جدیدی شروع کنید.",
  "error.provider.teammateResultsNoAnswer":
    "{provider} نتایج را از هم‌تیمی‌های خود دریافت کرد، سپس نوبت را بدون پاسخ به پایان رساند. از عامل بخواهید ادامه دهد.",
  "error.provider.noAnswerAfterSteps":
    "{provider} چند مرحله را انجام داد، سپس نوبت را بدون پاسخ به پایان رساند. پیش از ارسال دوباره همان درخواست، از عامل بپرسید چه کاری انجام داده است.",
  "error.provider.stepsWithoutAnswer":
    "{provider} چند مرحله را انجام داد اما پاسخی نداد. پیش از تلاش دوباره، از عامل بپرسید چه کاری انجام داده است.",
  "error.provider.routineNoReport":
    "{provider} چند مرحله را انجام داد اما گزارشی ارسال نکرد. پیش از اجرای دوباره روتین، این اجرا را باز کنید تا ببینید عامل چه کاری انجام داده است.",
  "error.provider.acpRefusedNoReason": "{provider} بدون پاسخ متوقف شد. پیام را دوباره ارسال کنید.",
  "error.provider.channelNoAnswer":
    "{provider} نوبت را بدون پاسخ به پایان رساند. در کانال، برای اجرای دوباره کار روی «ادامه» بزنید یا برای سپردن آن به عضو دیگری روی «واگذاری مجدد» بزنید.",
  "error.provider.channelStepsWithoutAnswer":
    "{provider} چند مرحله را انجام داد اما پاسخی نداد. زدن «ادامه» ممکن است این مراحل را تکرار کند.",
  "error.provider.acpProcessStopped": "{provider} پیش از پاسخ دادن متوقف شد. پیام را دوباره ارسال کنید.",
  "error.provider.acpProcessStoppedWithOutput":
    "{provider} پیش از پاسخ دادن متوقف شد. پیام را دوباره ارسال کنید. خروجی آن: {detail}",
  "error.provider.lowMemoryStopped":
    "{provider} در حالی متوقف شد که حافظه این سرور کم بود. اجازه دهید هم‌زمان عامل‌های کمتری کار کنند و پیام را دوباره ارسال کنید.",
  "error.provider.lowMemoryStoppedHosted":
    "{provider} در حالی متوقف شد که حافظه این سرور کم بود. اجازه دهید هم‌زمان عامل‌های کمتری کار کنند و پیام را دوباره ارسال کنید. طرح بزرگ‌تر حافظه بیشتری در اختیار سرور قرار می‌دهد.",
  "error.provider.lowMemoryStoppedComputer":
    "{provider} در حالی متوقف شد که حافظه این رایانه کم بود. اجازه دهید هم‌زمان عامل‌های کمتری کار کنند و پیام را دوباره ارسال کنید.",
  "error.provider.chatgptPageFailed": "OpenBot نتوانست صفحه اتصال ChatGPT را باز کند.",
  "error.provider.noneReady": "هیچ ارائه‌دهنده عاملی آماده نیست.",
  "error.provider.claudeTurnActive": "پیش از تازه‌سازی زمینه Claude، صبر کنید نوبت فعال آن به پایان برسد.",
  "error.provider.codexLoginRequired": "Codex به ورود با اشتراک ChatGPT نیاز دارد. دستور `codex login` را اجرا کنید.",
  "error.provider.cliUpdateFailed": "OpenBot نتوانست CLI مربوط به {provider} را به‌روزرسانی کند. {reason}",
  "error.provider.tryAgain": "دوباره تلاش کنید.",
  "error.provider.noAgentProcess": "{provider} هیچ فرایند فعالی برای این عامل ندارد.",
  "error.provider.stoppedBeforeAgentProcess": "{provider} پیش از شروع فرایند عامل متوقف شد.",
  "error.provider.archiveUnreadable": "آرشیو محیط اجرا قابل خواندن نیست یا از قالب پشتیبانی‌نشده‌ای استفاده می‌کند.",
  "error.provider.antigravityMissing": "Gemini دانلود نشده است. برای ادامه، آن را در OpenBot دانلود کنید.",
  "error.provider.antigravityNotStarted": "سرور Gemini پیدا شد، اما خواندن نسخه آن ممکن نیست.",
  "error.provider.antigravityOverrideInvalid":
    "سرور Gemini در OPENBOT_ANTIGRAVITY_PATH موجود نیست یا قابل اجرا نیست. مسیر را اصلاح کنید یا متغیر را بردارید، سپس OpenBot را راه‌اندازی مجدد کنید.",
  "error.provider.antigravityVersionUnreadable": "خواندن نسخه سرور Gemini ممکن نشد.",
  "error.provider.antigravitySignIn": "برای استفاده از Gemini با Google وارد شوید.",
  "error.provider.antigravityModelAtCapacity":
    "Google اکنون ظرفیت آزادی برای این مدل Gemini ندارد. سهمیه طرح شما علت این مشکل نیست. چند دقیقه دیگر دوباره تلاش کنید یا مدل دیگری انتخاب کنید.\n{detail}",
  "error.provider.antigravityRateLimited":
    "Gemini درخواست را رد کرد، زیرا محدودیت نرخ درخواست یا سهمیه طرح به پایان رسیده است. چند دقیقه صبر کنید یا مدل دیگری انتخاب کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.antigravityQuotaReached":
    "Google اعلام کرد که یکی از سقف‌های مصرف Gemini به پایان رسیده است. این محدودیت ممکن است فقط برای یک مدل باشد، بنابراین صفحه مصرف طرح شما می‌تواند باقی‌مانده بیشتری نشان دهد. مدل Gemini دیگری انتخاب کنید یا منتظر بازنشانی بمانید.\n{detail}",
  "error.provider.antigravityQuotaLocked":
    "Google گروهی از مدل‌های طرح شما را تا زمان بازنشانی محدودیت متوقف کرده است. ممکن است مدل Gemini دیگری هم همین محدودیت را داشته باشد. منتظر بازنشانی بمانید یا مدلی از ارائه‌دهنده دیگری انتخاب کنید.\n{detail}",
  "error.provider.antigravityModelUnavailable":
    "Gemini اکنون نمی‌تواند از این مدل استفاده کند. مدل دیگری انتخاب کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.antigravityServiceFailure":
    "سرویس Gemini مربوط به Google درخواست را کامل نکرد. چند دقیقه دیگر دوباره تلاش کنید.\n{detail}",
  "error.provider.antigravitySignInRefused":
    "Google ورود به Gemini را برای این درخواست نپذیرفت. پیام خود را دوباره ارسال کنید. اگر خطا ادامه داشت، Gemini را در تنظیمات دوباره متصل کنید.\n{detail}",
  "error.provider.antigravityToolFormatRefused":
    "Gemini نمی‌تواند قالب ورودی یکی از ابزارهای برنامه‌های شما را بخواند، بنابراین این عامل پاسخ نداد. در فروشگاه > برنامه‌ها، برنامه‌ها را یکی‌یکی غیرفعال کنید و پیام خود را دوباره ارسال کنید، یا مدلی از ارائه‌دهنده دیگری انتخاب کنید.",
  "error.provider.antigravityRequestRejected":
    "Gemini این درخواست را رد کرد. مدل دیگری انتخاب کنید و پیام خود را دوباره ارسال کنید. اگر دوباره ناموفق بود، چت جدیدی شروع کنید.\n{detail}",
  "error.provider.antigravityNetwork": "Gemini اتصال خود را از دست داد. پیام خود را دوباره ارسال کنید. ({cause})",
  "error.provider.antigravitySessionRejected":
    "Gemini این درخواست را بدون ذکر دلیل رد کرد. OpenBot یک نشست جدید Gemini با تاریخچه چت شروع کرد. دوباره تلاش کنید. اگر خطا ادامه داشت، مدل دیگری انتخاب کنید.",
  "error.provider.antigravityHistoryUnreadable":
    "Gemini نتوانست تاریخچه ذخیره‌شده این چت را بخواند. OpenBot یک نشست جدید Gemini با تاریخچه چت شروع کرد. پیام خود را دوباره ارسال کنید.",
  "error.provider.acpTurnStuck":
    "{provider} نوبت قبلی خود را به پایان نرساند، بنابراین این پیام را نپذیرفت. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. پیام خود را دوباره ارسال کنید.",
  "error.provider.antigravityLicenseRefused":
    "Google اعلام کرد که حساب شما مجوز استفاده از این مدل را ندارد. مدل دیگری انتخاب کنید و پیام خود را دوباره ارسال کنید.\n{detail}",
  "error.provider.antigravityLocationUnsupported":
    "Google اجازه نمی‌دهد Gemini از موقعیت شبکه رایانه‌ای که این عامل روی آن اجرا می‌شود کار کند. از Gemini روی رایانه دیگری استفاده کنید یا ارائه‌دهنده دیگری برای این عامل انتخاب کنید.\n{detail}",
  "error.provider.antigravityTurnStopped":
    "Gemini به دلیل یک خطا متوقف شد. پیام خود را دوباره ارسال کنید. اگر دوباره متوقف شد، مدل یا ارائه‌دهنده دیگری انتخاب کنید.",
  "error.provider.antigravityConnectionLost":
    "Gemini اتصال به عامل خود را از دست داد و متوقف شد. برای ادامه، پیامی ارسال کنید.",
  "error.provider.grokServiceFailure":
    "سرویس Grok مشغول است یا دچار خطا شده است. چند دقیقه دیگر دوباره تلاش کنید یا مدل دیگری انتخاب کنید.",
  "error.provider.grokConnectionFailed":
    "Grok نمی‌تواند به سرویس خود متصل شود. اتصال اینترنت خود را بررسی کنید و پیام را دوباره ارسال کنید.",
  "error.provider.grokRefused":
    "مدل Grok این درخواست را رد کرد. درخواست را تغییر دهید یا مدل دیگری برای این عامل انتخاب کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.antigravityRemoteWindowsSignIn":
    "روی میزبان Windows، سرویس Gemini صفحه Google را روی خود میزبان باز می‌کند. Gemini را روی رایانه میزبان متصل کنید.",
  "error.provider.cursorArchivePath": "آرشیو Cursor دارای فایل غیرمنتظره‌ای است.",
  "error.provider.cursorChecksum": "مقدار کنترلی محیط اجرای Cursor مطابقت ندارد.",
  "error.provider.cursorReleaseShape": "نسخه منتشرشده Cursor ساختار غیرمنتظره‌ای دارد.",
  "error.provider.cursorMissing": "Cursor دانلود نشده است. برای ادامه، آن را در OpenBot دانلود کنید.",
  "error.provider.cursorNotStarted": "عامل Cursor پیدا شد، اما خواندن نسخه آن ممکن نیست.",
  "error.provider.cursorVersionUnreadable": "خواندن نسخه عامل Cursor ممکن نشد.",
  "error.provider.cursorSignIn": "برای استفاده از Cursor، با Cursor وارد شوید یا CURSOR_API_KEY را تنظیم کنید.",
  "error.provider.cursorSignInUnusable":
    "Cursor نتوانست با اطلاعات ورود شما به سرور خود متصل شود. اتصال اینترنت خود را بررسی کنید و دوباره وارد Cursor شوید.",
  "error.provider.copilotAccountRefused":
    "GitHub به این حساب اجازه استفاده از Copilot CLI را نمی‌دهد. ورود دوباره کمکی نمی‌کند. از مدیر سازمان GitHub خود بخواهید سیاست Copilot CLI را فعال کند یا طرح Copilot خود را بررسی کنید.",
  "error.provider.cursorNoModels":
    "Cursor فهرست مدل‌های خود را ارسال نکرد. برای ورود دوباره به Cursor، «اتصال» را انتخاب کنید. اگر این پیام همچنان نمایش داده می‌شود، بررسی کنید که طرح Cursor شما شامل مدل‌ها باشد.",
  "error.provider.geminiNoModels":
    "Gemini فهرست مدل‌های خود را ارسال نکرد. برای ورود دوباره با Google، «اتصال» را انتخاب کنید. اگر این پیام همچنان نمایش داده می‌شود، بررسی کنید که حساب Google شما بتواند از Gemini استفاده کند.",
  "error.provider.geminiModelsVerifyAccount":
    "Google باید پیش از استفاده Gemini از این حساب Google، آن را تأیید کند. با این حساب وارد برنامه Google Antigravity شوید و مراحل تأیید را کامل کنید، سپس «اتصال» را انتخاب کنید.",
  "error.provider.geminiModelsAccountRefused":
    "Google به این حساب Google اجازه استفاده از Gemini را نمی‌دهد. ورود دوباره با این حساب کمکی نمی‌کند. «اتصال» را انتخاب کنید و با حساب Google دیگری وارد شوید.",
  "error.provider.clineArchivePath": "آرشیو Cline دارای مسیر غیرمنتظره‌ای است.",
  "error.provider.clinePackageMismatch": "بسته Cline با کاتالوگ محیط اجرا مطابقت ندارد.",
  "error.provider.clineChecksum": "مقدار کنترلی محیط اجرای Cline مطابقت ندارد.",
  "error.provider.clineLicenseChecksum": "مقدار کنترلی مجوز Cline مطابقت ندارد.",
  "error.provider.clineMissing": "Cline دانلود نشده است. برای ادامه، آن را در OpenBot دانلود کنید.",
  "error.provider.clineOutdated":
    "نسخه Cline CLI {version} بیش از حد قدیمی است. OpenBot به نسخه 3.0.68 یا جدیدتر نیاز دارد.",
  "error.provider.clineNotStarted": "Cline اجرا نشد. دستور `cline --version` را در یک ترمینال اجرا کنید.",
  "error.provider.clineVersionUnreadable": "خواندن نسخه Cline CLI ممکن نشد.",
  "error.provider.clineSignIn": "برای استفاده از Cline، با Cline وارد شوید یا CLINE_API_KEY را تنظیم کنید.",
  "error.provider.kimiArchivePath": "آرشیو Kimi دارای مسیر غیرمنتظره‌ای است.",
  "error.provider.kimiChecksum": "مقدار کنترلی محیط اجرای Kimi مطابقت ندارد.",
  "error.provider.kimiLicenseChecksum": "مقدار کنترلی مجوز Kimi مطابقت ندارد.",
  "error.provider.kimiMissing": "Kimi دانلود نشده است. برای ادامه، آن را در OpenBot دانلود کنید.",
  "error.provider.kimiOutdated":
    "نسخه Kimi CLI {version} بیش از حد قدیمی است. OpenBot به نسخه 1.52.0 یا جدیدتر نیاز دارد.",
  "error.provider.kimiNotStarted": "Kimi اجرا نشد. دستور `kimi --version` را در یک ترمینال اجرا کنید.",
  "error.provider.kimiNeedsGit":
    "Kimi اجرا نشد، زیرا به Git for Windows نیاز دارد. Git for Windows را از gitforwindows.org روی رایانه‌ای که OpenBot اجرا می‌شود نصب کنید، سپس دوباره تلاش کنید.",
  "error.provider.kimiVersionUnreadable": "خواندن نسخه Kimi CLI ممکن نشد.",
  "error.provider.kimiSignIn": "برای استفاده از Kimi، با Kimi Code وارد شوید.",
  "error.provider.kimiAccessDenied":
    "Kimi دسترسی را رد کرد (HTTP 403). بررسی کنید که آیا طرح شما شامل Kimi Code و مدل انتخاب‌شده هست یا نه.",
  "error.provider.kimiRejectedRequest":
    "Kimi درخواست را رد کرد (HTTP {status}). پیش از تلاش دوباره، مدل، فایل‌ها و برنامه‌های متصل را بررسی کنید.",
  "error.provider.devinSignIn": "برای استفاده از Devin، با Devin وارد شوید.",
  "error.provider.copilotSignIn":
    "برای استفاده از GitHub Copilot، با GitHub وارد شوید یا COPILOT_GITHUB_TOKEN را تنظیم کنید.",
  "error.provider.mistralSignIn": "برای استفاده از Mistral، با Mistral وارد شوید یا MISTRAL_API_KEY را تنظیم کنید.",
  "error.provider.hermesMissing": "Hermes Agent نصب نشده است. آن را نصب کنید و دوباره تلاش کنید.",
  "error.provider.hermesNotStarted": "Hermes Agent اجرا نشد. دستور `hermes --version` را در یک ترمینال اجرا کنید.",
  "error.provider.hermesOutdated":
    "نسخه Hermes Agent {version} نمی‌تواند در Windows به OpenBot متصل شود. دستور `hermes update` را در ترمینال اجرا کنید تا به نسخه 0.23.6 یا جدیدتر به‌روزرسانی شود، سپس OpenBot را راه‌اندازی مجدد کنید.",
  "error.provider.hermesVersionUnreadable": "خواندن نسخه Hermes Agent ممکن نشد.",
  "error.provider.hermesSignIn":
    "برای استفاده از Hermes، با Nous Portal وارد شوید یا دستور `hermes setup` را در ترمینال اجرا کنید.",
  "error.provider.hermesImageRejected":
    "مدل نتوانست از تصویری در این چت استفاده کند. تصویر کوچک‌تری بفرستید یا از فایل دیگری استفاده کنید.",
  "error.provider.hermesRequestInvalid":
    "مدل قالب درخواست Hermes را رد کرد. چت جدیدی شروع کنید یا مدل دیگری انتخاب کنید.",
  "error.provider.hermesTurnFailed":
    "Hermes نتوانست این نوبت را کامل کند. اگر پاسخ آن در بالا دلیلی ذکر کرده، مطابق آن عمل کنید. در غیر این صورت، پیام خود را دوباره ارسال کنید یا مدل دیگری برای این عامل انتخاب کنید.",
  "error.provider.hermesProviderFailed":
    "Hermes نتوانست این نوبت را کامل کند، زیرا ارائه‌دهنده مدل آن خطا برگرداند. مطابق پیام زیر از ارائه‌دهنده عمل کنید یا مدل دیگری برای این عامل انتخاب کنید، سپس پیام خود را دوباره ارسال کنید.\n{detail}",
  "error.provider.hermesRefused":
    "Hermes این پیام را پیش از شروع رد کرد. آن را دوباره ارسال کنید. اگر Hermes همه پیام‌ها را رد می‌کند، OpenBot را روی رایانه‌ای که این عامل اجرا می‌شود راه‌اندازی مجدد کنید.",
  "error.provider.hermesConnectionLost":
    "Hermes در حین پردازش این پیام اتصال خود را از دست داد، بنابراین مشخص نیست کار تمام شده یا نه. پیش از ارسال دوباره پیام، بررسی کنید عامل چه کاری انجام داده است.",
  "error.provider.hermesModelSwitchFailed":
    "Hermes نتوانست به آن مدل تغییر کند. نام مدل و ارائه‌دهنده را در پیام خود بررسی کنید یا مدلی را برای این عامل از انتخابگر مدل برگزینید.",
  "error.provider.copilotThinkingRejected":
    "GitHub Copilot نتوانست از این مدل استفاده کند: مدل تنظیم تفکر خود را نپذیرفت. مدل دیگری برای این عامل انتخاب کنید و پیام خود را دوباره ارسال کنید.",
  "error.provider.copilotAnswerIncomplete":
    "مدل پیش از تکمیل پاسخ متوقف شد. پیام خود را دوباره ارسال کنید یا مدل دیگری برای این عامل انتخاب کنید.",
  "error.provider.usageLimitReached": "حساب به سقف مصرف خود رسیده است.",
  "error.provider.claudeContextFull":
    "این چت برای Claude بیش از حد طولانی شد. OpenBot یک نشست جدید Claude Code با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.claudeCompactionStopped":
    "Claude این چت را چند بار فشرده کرد، اما همچنان بیش از حد پر باقی ماند. پیام بعدی شما یک نشست تازه Claude در اینجا شروع می‌کند. ممکن است عامل جزئیات را فراموش کند، بنابراین موارد مهم را تکرار کنید. اگر این مشکل دوباره رخ داد و مدل اجازه می‌دهد، اندازه بزرگ‌تری برای «فشرده‌سازی چت‌ها در» در تنظیمات سرور > ارائه‌دهندگان انتخاب کنید.",
  "error.provider.codexContextFull":
    "این چت برای {provider} بیش از حد طولانی شد. OpenBot یک نشست جدید {provider} با تاریخچه اخیر چت شروع کرد. پیام خود را دوباره ارسال کنید. اگر این پیام دوباره نمایش داده شد، تنظیمات عامل را باز کنید و یک چت جدید شروع کنید.",
  "error.provider.codexContextRestarted":
    "این چت برای {provider} بیش از حد طولانی شد. OpenBot یک نشست جدید {provider} با تاریخچه اخیر چت شروع کرد و پیام شما را دوباره ارسال کرد.",
  "error.provider.codexCompactionRefused":
    "{provider} از فشرده‌سازی این چت خودداری کرد. OpenBot یک نشست جدید {provider} با تاریخچه اخیر چت شروع کرد. ممکن است عامل جزئیات قدیمی‌تر را فراموش کند. پیام خود را دوباره ارسال کنید. اگر این پیام دوباره نمایش داده شد، چت جدیدی شروع کنید.",
  "error.provider.codexCompactionRestarted":
    "{provider} از فشرده‌سازی این چت خودداری کرد. OpenBot یک نشست جدید {provider} با تاریخچه اخیر چت شروع کرد و پیام شما را دوباره ارسال کرد. ممکن است عامل جزئیات قدیمی‌تر را فراموش کند.",
  "error.provider.claudeApiKeyNoCredit":
    "موجودی اعتبار کلید API مربوط به Anthropic بیش از حد کم است. طرح Claude هزینه درخواست‌های ارسال‌شده با کلید API را پرداخت نمی‌کند. در Anthropic Console اعتبار اضافه کنید، یا در تنظیمات وارد Claude شوید و حساب Claude را در منوی مدل عامل انتخاب کنید.",
  "error.provider.claudeAccountNoCredit":
    "موجودی اعتبار حساب Claude شما بیش از حد کم است. برخی درخواست‌ها، مانند حالت سریع، حتی زمانی که طرح Claude شما هنوز سهمیه دارد از اعتبار مصرف استفاده می‌کنند. در حساب Claude خود اعتبار مصرف اضافه کنید یا مدل دیگری از منوی مدل عامل انتخاب کنید.",
  "error.provider.claudeSpendLimitReached":
    "سازمان Claude شما سقف هزینه‌ای برای حساب Claude شما تعیین کرده و به آن رسیده‌اید. از مدیر سازمان Claude خود بخواهید آن را افزایش دهد. برای ادامه همین حالا، می‌توانید مدلی از ارائه‌دهنده یا حساب Claude دیگری را در منوی مدل عامل انتخاب کنید.",
  "error.provider.claudeEnvTokenRefused":
    "Claude توکن ورود موجود در CLAUDE_CODE_OAUTH_TOKEN را رد کرد. ورود دوباره آن را جایگزین نمی‌کند. این متغیر را در محیط سیستم یا تنظیمات Claude Code رایانه‌ای که OpenBot اجرا می‌شود بردارید یا جایگزین کنید، سپس OpenBot را راه‌اندازی مجدد کنید.",
  "error.provider.claudeEnvTokenRefusedSetting":
    "Claude توکن ورود موجود در CLAUDE_CODE_OAUTH_TOKEN را در بخش «محیط» تنظیمات Claude رد کرد. ورود دوباره آن را جایگزین نمی‌کند. این متغیر را از آنجا بردارید یا جایگزین کنید، سپس پیام خود را دوباره ارسال کنید.",
  "error.provider.codexWorkspaceNoCredit":
    "اعتبار فضای کار ChatGPT شما به پایان رسیده است. این اعتبار متعلق به ChatGPT است، نه OpenBot. در حساب ChatGPT خود به فضای کار اعتبار اضافه کنید یا مدل دیگری از منوی مدل عامل انتخاب کنید.",
  "error.provider.codexWorkspaceMemberNoCredit":
    "اعتبار فضای کار ChatGPT شما به پایان رسیده است. این اعتبار متعلق به ChatGPT است، نه OpenBot. از مالک فضای کار ChatGPT بخواهید اعتبار اضافه کند یا مدل دیگری از منوی مدل عامل انتخاب کنید.",
  "error.provider.claudeExternalApiKeyRefused":
    "Claude Code به‌جای طرح Claude شما از یک کلید API نامعتبر Anthropic استفاده می‌کند. کلید را از تنظیمات Claude Code یا متغیرهای محیطی بردارید، سپس OpenBot را راه‌اندازی مجدد کنید.",
  "error.provider.claudeCustomEndpointBilling":
    "Claude Code درخواست‌ها را به‌جای Anthropic به {host} می‌فرستد: تنظیمات Claude Code یا متغیرهای محیطی این آدرس API را تنظیم کرده‌اند. {host} درخواست را به دلیل موجودی حساب رد کرد، نه به دلیل طرح Claude شما. حساب {host} خود را شارژ کنید یا مدل دیگری از منوی مدل عامل انتخاب کنید.\n{detail}",
  "error.provider.claudeCustomEndpointAccountBilling":
    "حساب Claude این عامل از {host} استفاده می‌کند که درخواست را به دلیل موجودی حساب رد کرد. آن را در آنجا شارژ کنید یا حساب Claude دیگری از منوی مدل انتخاب کنید. حساب‌ها را در ارائه‌دهندگان > Claude اضافه کنید.\n{detail}",
  "error.provider.claudeServiceBlocked":
    "سرویس Claude این درخواست را مسدود کرد. این مشکل معمولاً کوتاه‌مدت و از سمت Claude است، نه از حساب شما. چند دقیقه دیگر پیام را دوباره ارسال کنید.",
  "error.provider.foreignReasoning":
    "{provider} استدلال قبلی این چت را نپذیرفت، زیرا حساب یا کلید API دیگری آن را دریافت کرده بود. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.pinnedReasoning":
    "{provider} نتوانست این چت را به ارائه‌دهنده مدلی که در تنظیمات {provider} مجاز کرده‌اید ارسال کند، زیرا فقط ارائه‌دهنده‌ای که استدلال قبلی این چت را تولید کرده می‌تواند آن را بخواند. برای شروع یک نشست جدید {provider} با تاریخچه چت، پیام خود را دوباره ارسال کنید.",
  "error.provider.blankHistoryText":
    "مدل این چت را نپذیرفت، زیرا تاریخچه ذخیره‌شده آن دارای یک پیام خالی است. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.duplicateToolResult":
    "مدل این چت را نپذیرفت، زیرا تاریخچه ذخیره‌شده آن دارای دو نتیجه برای یک فراخوانی ابزار است. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.codexHistoryItemMissing":
    "Codex نتوانست این چت را ادامه دهد، زیرا یکی از موارد تاریخچه ذخیره‌شده آن وجود ندارد. OpenBot یک نشست جدید Codex با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.codexHistoryStepIncomplete":
    "Codex نتوانست این چت را ادامه دهد، زیرا یکی از مراحل تاریخچه ذخیره‌شده آن ناقص است. پیام بعدی شما به یک نشست جدید Codex با تاریخچه چت ارسال می‌شود. دوباره تلاش کنید.",
  "error.provider.codexRequestRefused":
    "{provider} درخواست این چت را بدون ذکر دلیل رد کرد. این مشکل ممکن است در چت‌های طولانی با تصاویر زیاد رخ دهد. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.codexSafetyBlocked":
    "{provider} این پیام را به دلیل قوانین ایمنی خود مسدود کرد: {reason} عامل اکنون این پیام را نمی‌بیند، بنابراین مانع پیام‌های بعدی شما نمی‌شود. درخواست خود را با کلمات دیگری دوباره ارسال کنید.",
  "error.provider.codexSafetyBlockedKept":
    "{provider} این پیام را به دلیل قوانین ایمنی خود مسدود کرد: {reason} اگر {provider} پیام‌های بعدی شما را هم مسدود کرد، چت جدیدی شروع کنید.",
  "error.provider.codexChatStopped":
    "{provider} این چت را جهت احتیاط متوقف کرد: {reason} تغییر کلمات یا مدل دیگر ممکن است کمکی نکند. برای ادامه با همین عامل، چت جدیدی شروع کنید.",
  "error.provider.codexConversationStopped":
    "{provider} این گفت‌وگو را جهت احتیاط متوقف کرد: {reason} تغییر کلمات یا مدل دیگر ممکن است کمکی نکند. برای ادامه، از یک رشته فرعی جدید استفاده کنید یا گفت‌وگوی جدیدی در تنظیمات کانال شروع کنید.",
  "error.provider.codexLinkedChatStopped":
    "{provider} این چت متصل را جهت احتیاط متوقف کرد: {reason} تغییر کلمات یا مدل دیگر ممکن است کمکی نکند. برای ادامه در اینجا، ارائه‌دهنده دیگری برای عامل انتخاب کنید.",
  "error.provider.claudeSafetyBlocked":
    "{provider} این پیام را به دلیل قوانین ایمنی خود مسدود کرد. عامل اکنون این پیام را نمی‌بیند، بنابراین مانع پیام‌های بعدی شما نمی‌شود. درخواست خود را با کلمات دیگری دوباره ارسال کنید.",
  "error.provider.claudeSafetyBlockedKept":
    "{provider} این پیام را به دلیل قوانین ایمنی خود مسدود کرد. اگر {provider} پیام‌های بعدی شما را هم مسدود کرد، چت جدیدی شروع کنید.",
  "error.provider.claudeSafetyBlockedDroppedAdvice":
    "{provider} این پیام را به دلیل قوانین ایمنی خود مسدود کرد. عامل دیگر این پیام را نمی‌بیند. درخواست خود را با کلمات دیگری دوباره ارسال کنید. اگر {provider} پیام‌های بعدی شما را هم مسدود کرد، چت جدیدی شروع کنید.",
  "error.provider.claudeSafetyBlockedKeptAdvice":
    "{provider} این پیام را به دلیل قوانین ایمنی خود مسدود کرد. درخواست خود را با کلمات دیگری دوباره ارسال کنید. اگر {provider} پیام‌های بعدی شما را هم مسدود کرد، چت جدیدی شروع کنید.",
  "error.provider.claudeSafetyBlockedThreadAdvice":
    "{provider} این پیام را به دلیل قوانین ایمنی خود مسدود کرد. درخواست خود را با کلمات دیگری دوباره ارسال کنید. اگر {provider} پیام‌های بعدی شما را هم مسدود کرد، از یک رشته فرعی جدید استفاده کنید یا گفت‌وگوی جدیدی در تنظیمات کانال شروع کنید.",
  "error.provider.claudeSafetyBlockedLinkedChatAdvice":
    "{provider} این پیام را به دلیل قوانین ایمنی خود مسدود کرد. درخواست خود را با کلمات دیگری دوباره ارسال کنید. اگر {provider} پیام‌های بعدی شما را هم مسدود کرد، ارائه‌دهنده دیگری برای عامل انتخاب کنید.",
  "error.provider.codexAudioRefused":
    "این مدل نمی‌تواند صدا را بشنود، بنابراین فایل صوتی این چت را نپذیرفت. OpenBot یک نشست جدید Codex با تاریخچه چت شروع کرد. برای ادامه، درخواست خود را دوباره ارسال کنید و از عامل بخواهید بدون صدا کار کند. برای بررسی صدا، مدلی را که توانایی شنیدن صدا دارد از منوی مدل عامل انتخاب کنید.",
  "error.provider.codexAudioUnreadable":
    "مدل نتوانست صدای این چت را بخواند. OpenBot یک نشست جدید Codex با تاریخچه چت شروع کرد. دوباره تلاش کنید. اگر فایل صوتی ارسال کرده‌اید، فایل دیگری بفرستید.",
  "error.provider.codexAccountSettingsUnreadable":
    "Codex نتوانست تنظیمات حساب ChatGPT شما را بارگذاری کند، بنابراین عامل متوقف شد. دوباره تلاش کنید. اگر دوباره متوقف شد، برای ChatGPT در تنظیمات سرور > ارائه‌دهندگان گزینه «اتصال دوباره» را انتخاب کنید.",
  "error.provider.imageTooSmall":
    "مدل تصویری را در این چت نپذیرفت، زیرا تصویر بیش از حد کوچک است. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.imageTooLarge":
    "مدل تصویری را در این چت نپذیرفت، زیرا تصویر بیش از حد بزرگ است. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.imageCountLimit":
    "مدل این چت را نپذیرفت، زیرا تعداد تصاویر آن بیش از حد زیاد است. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.imageCountLimitRepeated":
    "مدل دوباره این چت را نپذیرفت: تعداد تصاویر آن بیش از حد زیاد است. یک کار تصاویر بیشتری نسبت به ظرفیت پذیرش این مدل باز می‌کند، بنابراین نشست جدید کمکی نمی‌کند. «چت جدید» را انتخاب کنید و از عامل بخواهید در هر مرحله تصاویر کمتری باز کند، یا مدلی انتخاب کنید که تصاویر بیشتری بپذیرد.",
  "error.provider.imageUnreadable":
    "مدل نتوانست تصویری را در این چت بخواند. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید. اگر تصویری ارسال کرده‌اید، تصویر دیگری بفرستید.",
  "error.provider.mediaUnreadable":
    "مدل نتوانست فایلی را در این چت بخواند. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید. اگر تصویر یا فایلی ارسال کرده‌اید، فایل دیگری بفرستید. اگر خطا ادامه داشت، مدل دیگری انتخاب کنید.",
  "error.provider.requestTooLarge":
    "این چت برای ارسال به مدل بیش از حد بزرگ شد. تصاویر داخل چت معمولاً باعث این مشکل می‌شوند. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.opencodeSessionRejected":
    "OpenCode درخواست را بدون ذکر دلیل رد کرد. این مشکل ممکن است در چت‌های طولانی یا پس از تغییر مدل رخ دهد. OpenBot یک نشست جدید OpenCode با تاریخچه چت شروع کرد. دوباره تلاش کنید. اگر خطا ادامه داشت، مدل دیگری یا سطح استدلال پایین‌تری انتخاب کنید.",
  "error.provider.opencodeRequestRefused":
    "ارائه‌دهنده مدل این چت را رد کرد. OpenBot یک نشست جدید OpenCode با تاریخچه چت شروع کرد. اگر این خطا دوباره نمایش داده شد، پیام خود را در یک رشته جدید ارسال کنید یا مدل دیگری انتخاب کنید.\n{detail}",
  "error.provider.opencodeInputRefused":
    "مدل محتوای این چت را بدون ذکر دلیل رد کرد. فایلی در چت، مانند PDF یا تصویر، ممکن است باعث این مشکل باشد. OpenBot یک نشست جدید OpenCode با تاریخچه چت شروع کرد. پیام خود را بدون فایل دوباره ارسال کنید یا مدل دیگری انتخاب کنید.",
  "error.provider.opencodeImageRequestCancelled":
    "ارائه‌دهنده مدل درخواست حاوی تصویر شما را بدون ذکر دلیل متوقف کرد. OpenBot این چت را بدون تصویر ادامه می‌دهد. پیام خود را بدون تصویر دوباره ارسال کنید یا مدلی انتخاب کنید که بتواند تصاویر را بخواند.",
  "error.provider.opencodeCompactionFailed":
    "مدل نتوانست این چت طولانی را خلاصه کند تا فضای پنجره زمینه آن باز شود. OpenBot یک نشست جدید OpenCode با تاریخچه چت شروع کرد. دوباره تلاش کنید. اگر خطا ادامه داشت، مدل قوی‌تری انتخاب کنید.",
  "error.provider.museMcpStartupFault":
    "Muse Code نتوانست یک سرور MCP را راه‌اندازی کند و MCP را در این نشست مسدود کرد. OpenBot یک نشست جدید Muse Code با تاریخچه چت شروع کرد. دوباره تلاش کنید. اگر خطا ادامه داشت، کنترل رایانه یا سرور MCP ناموفق را برای این عامل غیرفعال کنید.",
  "error.provider.claudeSessionMissing":
    "Claude Code نتوانست نشست ذخیره‌شده این چت را پیدا کند. OpenBot یک نشست جدید Claude Code با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.claudeMcpHistoryRefused":
    "مدل نتوانست یکی از فراخوانی‌های قبلی ابزار را در این چت بخواند. OpenBot یک نشست جدید Claude Code با تاریخچه چت شروع کرد. دوباره تلاش کنید. اگر خطا ادامه داشت، مدل دیگری انتخاب کنید.",
  "error.provider.opencodeSessionMissing":
    "OpenCode نتوانست نشست ذخیره‌شده این چت را پیدا کند. OpenBot یک نشست جدید OpenCode با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.sessionTurnLimit":
    "سرویس مدل فقط تعداد مشخصی نوبت در هر نشست اجازه می‌دهد و این چت به آن سقف رسیده است. OpenBot یک نشست جدید {provider} با تاریخچه چت شروع کرد. دوباره تلاش کنید.",
  "error.provider.grokSignIn": "برای استفاده از Grok، دستور `grok login` را اجرا کنید یا XAI_API_KEY را تنظیم کنید.",
  "error.provider.acpSignInNoStart":
    "ارائه‌دهنده اجرا نشد، بنابراین ورود نتوانست آغاز شود. دوباره تلاش کنید یا OpenBot را راه‌اندازی مجدد کنید.",
  "error.provider.acpSignInTimedOut": "مهلت زمان ورود به پایان رسید.",
  "error.provider.acpSignInStopped": "ورود پیش از تکمیل متوقف شد.",
  "error.provider.geminiNoBrowserUseCode":
    "این رایانه مرورگری برای ورود به Google ندارد. گزینه «ورود با کد» را انتخاب کنید، لینک را روی هر دستگاهی باز کنید و کد را بچسبانید.",
  "error.provider.geminiOtherDeviceUseCode":
    "Gemini فقط روی رایانه‌ای که اجرا می‌شود می‌تواند صفحه ورود خود را نمایش دهد. گزینه «ورود با کد» را انتخاب کنید، لینک را روی هر دستگاهی باز کنید و کد را بچسبانید.",
  "error.provider.geminiOtherDeviceAccount":
    "Gemini فقط روی رایانه‌ای که اجرا می‌شود می‌تواند صفحه ورود خود را نمایش دهد. گزینه «افزودن حساب با کد» را انتخاب کنید، لینک را روی هر دستگاهی باز کنید و کد را بچسبانید.",
  "error.provider.geminiBrowserUnavailable":
    "Gemini نتوانست صفحه ورود را باز کند. یک مرورگر و xdg-utils را نصب کنید، سپس از یک نشست دسکتاپ روی این میزبان متصل شوید. سروری بدون محیط دسکتاپ نمی‌تواند این ورود را کامل کند.",
  "error.provider.geminiBrowserOpenFailed":
    "Gemini نتوانست صفحه ورود را در مرورگر شما باز کند. مرورگر پیش‌فرض خود را بررسی کنید و دوباره متصل شوید.",
  "error.provider.acpSignInFailed": "فرایند ورود کامل نشد.",
  "error.provider.acpSignInFailedReason": "فرایند ورود کامل نشد: {reason}",
  "error.provider.acpSignInNetwork":
    "فرایند ورود نتوانست به سرور ارائه‌دهنده دسترسی پیدا کند. اتصال شبکه و تنظیمات DNS رایانه‌ای را که OpenBot روی آن اجرا می‌شود بررسی کنید، سپس دوباره تلاش کنید.",
  "error.provider.cursorBrowserOpenFailed":
    "Cursor نتوانست صفحه ورود را در مرورگر شما باز کند. برای باز کردن صفحه از طریق OpenBot گزینه «ورود با کد» را انتخاب کنید، یا با کلید API مربوط به Cursor متصل شوید.",
  "error.provider.cursorSignInUnfinished":
    "ورود به Cursor به پایان نرسید. دوباره تلاش کنید. اگر دوباره ناموفق بود، مطمئن شوید VPN یا آنتی‌ویروس، Cursor را روی این رایانه مسدود نکرده است.",
  "error.provider.acpSignOutFailed": "فرایند خروج کامل نشد.",
  "error.provider.acpSignOutFailedReason": "فرایند خروج کامل نشد: {reason}",
  "error.provider.acpSignInMethodMissing":
    "این ارائه‌دهنده این روش ورود را روی این رایانه ارائه نمی‌دهد. ارائه‌دهنده را به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.provider.httpsSignInLinkOnly": "فقط لینک‌های ورود HTTPS می‌توانند در مرورگر باز شوند.",
  "error.provider.geminiKeyRefused":
    "Gemini کلید API ذخیره‌شده را رد کرد. کلید را در تنظیمات جایگزین کنید یا بردارید، سپس دوباره متصل شوید.",
  "error.provider.geminiKeyRateLimited":
    "Gemini درخواست را رد کرد، زیرا کلید API ذخیره‌شده Gemini شما به محدودیت نرخ درخواست یا سهمیه خود رسیده است. این کلید به‌جای طرح Google شما استفاده می‌شود. چند دقیقه صبر کنید یا مدل دیگری انتخاب کنید، سپس دوباره تلاش کنید. برای استفاده از طرح Google خود، کلید را در تنظیمات بردارید.\n{detail}",
  "error.provider.geminiKeyQuotaZero":
    "کلید API ذخیره‌شده Gemini شما سهمیه‌ای برای این مدل ندارد. این کلید به‌جای طرح Google شما استفاده می‌شود. مدل دیگری انتخاب کنید یا برای استفاده از طرح Google خود، کلید را در تنظیمات بردارید.\n{detail}",
  "error.provider.geminiAccountSettingsUnreadable":
    "Gemini نمی‌تواند فایل تنظیمات این حساب را باز کند، بنابراین نمی‌تواند وارد شود. این حساب را بردارید و دوباره اضافه کنید.",
  "error.provider.geminiSettingsUnreadable":
    "Gemini نمی‌تواند فایل تنظیمات خود را روی این رایانه باز کند، بنابراین نمی‌تواند وارد شود. برنامه‌های دیگری را که از Gemini استفاده می‌کنند ببندید، سپس OpenBot را ببندید و دوباره باز کنید.",
  "error.provider.geminiAccountDisabled":
    "Google این حساب Google را برای Gemini غیرفعال کرده است. این مسدودسازی روی حساب است، نه روی پیام شما. مدلی از ارائه‌دهنده دیگری انتخاب کنید یا از Google بخواهید حساب را دوباره فعال کند: {link}",
  "error.provider.geminiVerificationRequired":
    "Google باید پیش از پاسخ دادن Gemini، حساب شما را تأیید کند. حساب Google خود را در مرورگر تأیید کنید، سپس پیام خود را دوباره ارسال کنید.",
  "error.provider.geminiSignInVerifyAccount":
    "Google باید پیش از استفاده Gemini از این حساب Google، آن را تأیید کند. در اولین تب Antigravity در مرورگر خود روی «تأیید» بزنید و مراحل Google را کامل کنید، سپس دوباره تلاش کنید.",
  "error.provider.geminiSignInAccountRefused":
    "Google به این حساب Google اجازه استفاده از Gemini را نمی‌دهد. اولین تب Antigravity در مرورگر شما دلیل آن را نشان می‌دهد. مشکل را در آن صفحه برطرف کنید یا از حساب Google دیگری استفاده کنید، سپس دوباره تلاش کنید.",
  "error.provider.geminiSignInCheckUnreachable":
    "Gemini نتوانست برای بررسی ورود به Google دسترسی پیدا کند. اتصال شبکه رایانه‌ای را که OpenBot روی آن اجرا می‌شود و در صورت استفاده، VPN یا پروکسی آن را بررسی کنید، سپس دوباره تلاش کنید.",
  "error.provider.geminiSignInGoogleUnreachable":
    "Google ورود را پذیرفت، اما پس از آن Gemini نتوانست به Google دسترسی پیدا کند. اتصال شبکه رایانه‌ای را که OpenBot روی آن اجرا می‌شود و در صورت استفاده، پروکسی آن را بررسی کنید، سپس دوباره تلاش کنید.",
  "error.provider.geminiSignInSetupFailed":
    "Google ورود را پذیرفت، اما نتوانست Gemini را برای این حساب راه‌اندازی کند. بعداً دوباره تلاش کنید.",
  "error.provider.keyProviderRefused":
    "{provider} کلید API ذخیره‌شده را رد کرد. کلید را در تنظیمات جایگزین کنید یا بردارید، سپس دوباره تلاش کنید.",
  "error.provider.keyProviderNoBalance":
    "حساب {provider} مربوط به کلید API ذخیره‌شده موجودی ندارد. به حساب اعتبار اضافه کنید، سپس دوباره تلاش کنید.",
  "error.provider.keyProviderLowCredit":
    "حساب {provider} مربوط به کلید API ذخیره‌شده اعتبار کافی برای پاسخ از این مدل ندارد. به حساب اعتبار اضافه کنید یا مدل دیگری انتخاب کنید، سپس دوباره تلاش کنید.",
  "error.provider.modelServiceRefused":
    "سرویس مدل درخواست را رد کرد. مدل دیگری انتخاب کنید یا دسترسی خود به این مدل را در سرویس بررسی کنید.",
  "error.provider.modelServiceRefusedReason":
    "سرویس مدل درخواست را رد کرد: {reason}. مدل دیگری انتخاب کنید یا دسترسی خود به این مدل را در سرویس بررسی کنید.",
  "error.provider.openrouterGuardrailBlocked":
    "محافظ تزریق پرامپت OpenRouter این درخواست را مسدود کرد. کلید شما درست کار می‌کند. در openrouter.ai، گزینه Prompt injection detection را روی Flag یا Off بگذارید. متن مسدودشده در این چت یا رشته باقی می‌ماند. اگر نمی‌توانید این تنظیم را تغییر دهید، در یک چت یا رشته جدید ادامه دهید.",
  "error.provider.openrouterGuardrailBlockedPatterns":
    "محافظ تزریق پرامپت OpenRouter این درخواست را مسدود کرد. کلید شما درست کار می‌کند. در openrouter.ai، گزینه Prompt injection detection را روی Flag یا Off بگذارید. متن مسدودشده در این چت یا رشته باقی می‌ماند. اگر نمی‌توانید این تنظیم را تغییر دهید، در یک چت یا رشته جدید ادامه دهید.\nالگوها: {patterns}",
  "error.provider.messageTooLarge":
    "OpenBot فرایند {provider} را متوقف کرد، زیرا پیامی بزرگ‌تر از {limit} MB ارسال کرد.",
  "error.provider.customAgentIdInvalid":
    "شناسه عامل باید شامل حروف کوچک انگلیسی، رقم‌ها یا `-` باشد و نمی‌تواند شناسه یکی از ارائه‌دهندگان داخلی باشد.",
  "error.provider.customAgentEnvInvalid":
    "نام متغیر باید شامل حروف، رقم‌ها یا `_` باشد و با رقم شروع نشود. از هر نام فقط یک بار استفاده کنید؛ حداکثر 16 نام.",
  "error.provider.customAgentUsagePromptInvalid": "دستور مصرف باید یک خط و حداکثر 256 کاراکتر باشد.",
  "error.provider.customAgentCommandInvalid":
    "دستور باید یک مسیر کامل، مسیری که با ~/ شروع می‌شود، یا نام یک دستور بدون فاصله باشد.",
  "error.provider.customAgentArgsInvalid": "آرگومان نمی‌تواند شامل شکست خط باشد. حداکثر از 32 آرگومان استفاده کنید.",
  "error.provider.customAgentWindowsScript":
    "دستور .cmd یا .bat در آرگومان‌های خود فقط می‌تواند حروف، اعداد و - _ . , : = @ + / \\ را بپذیرد.",
  "error.provider.customAgentNotFound": "OpenBot نتوانست {command} را پیدا کند. مسیر کامل دستور را وارد کنید.",
  "error.provider.customAgentProgramMissing":
    "OpenBot نتوانست برنامه {agent} را پیدا کند. در تنظیمات سرور > ارائه‌دهندگان، آن را دوباره از رجیستری ACP نصب کنید یا دستور آن را در «عامل‌های سفارشی» تغییر دهید.",
  "error.provider.customAgentCheckTimedOut": "عامل ظرف 20 ثانیه پاسخ نداد.",
  "error.provider.customAgentCheckStopped": "عامل پیش از پاسخ دادن متوقف شد.",
  "error.provider.customAgentProtocolVersion":
    "عامل از نسخه {version} پروتکل ACP استفاده می‌کند. OpenBot از نسخه 1 استفاده می‌کند.",
  "error.provider.customAgentCheckFailed": "عامل به‌عنوان یک عامل ACP پاسخ نداد.",
  "error.provider.customAgentRequestRefused":
    "{agent} درخواست نشست ارسالی از OpenBot را نپذیرفت. {agent} را به‌روزرسانی کنید یا دستور آن را در «عامل‌های سفارشی» تغییر دهید.",
  "error.provider.customAgentRemoveBusy": "پیش از برداشتن این عامل سفارشی، صبر کنید نوبت فعال و صف به پایان برسند.",
  "error.provider.customAgentNone": "هیچ عامل سفارشی ذخیره نشده است.",
  "error.provider.customAgentsUnavailable":
    "این سرور نمی‌تواند عامل‌های سفارشی خود را تغییر دهد. OpenBot را روی آن به‌روزرسانی کنید.",
  "error.provider.customAgentMissing": "این عامل سفارشی اکنون ذخیره نشده است. مدل دیگری انتخاب کنید.",
  "error.provider.customAgentSignIn": "با دستور خود عامل وارد شوید، سپس دوباره تلاش کنید.",
  "error.provider.customAgentsReadOnly":
    "عامل‌های سفارشی ذخیره‌شده توسط نسخه جدیدتری از OpenBot نوشته شده‌اند یا فایل قابل خواندن نیست. برای تغییر آن‌ها، OpenBot را به‌روزرسانی کنید.",
  "error.provider.customAgentNoSecureStorage":
    "این رایانه حافظه امنی ندارد، بنابراین مقادیر محیطی قابل ذخیره نیستند. آن‌ها را بردارید و دوباره تلاش کنید.",
  "error.provider.customAgentNotSaved": "این عامل سفارشی ذخیره نشده است. فهرست را تازه‌سازی کنید و دوباره تلاش کنید.",
  "error.provider.customAgentWorkspaceOnly":
    "{reason}. گزینه «فقط فضای کار» مانع این کار می‌شود. «دسترسی کامل» را امتحان کنید.",
  "error.provider.qoderSessionFolder":
    "گزینه «فقط فضای کار» مانع ذخیره نشست Qoder شد. در تنظیمات عامل > پوشه‌ها > افزودن پوشه…، فقط «~/{home}/projects/{folder}» را انتخاب یا وارد کنید. تنها اگر به Qoder اعتماد دارید، «دسترسی کامل» را امتحان کنید.",
  "error.provider.qoderSessionBlocked":
    "گزینه «فقط فضای کار» مانع ذخیره نشست Qoder شد. در تنظیمات عامل > پوشه‌ها > افزودن پوشه…، فقط پوشه همین پروژه در «~/{home}/projects» را انتخاب یا وارد کنید. تنها اگر به Qoder اعتماد دارید، «دسترسی کامل» را امتحان کنید.",
  "error.provider.customAgentModelsNotListed": "{agent} فهرست مدل‌های خود را نمایش نداد. {reason}",
  "error.provider.customAgentTooMany": "می‌توانید حداکثر {count} عامل سفارشی ذخیره کنید.",
  "error.provider.customAgentEnvValueMissing": "مقداری برای {name} وارد کنید.",
  "error.provider.off": "{provider} در OpenBot غیرفعال است. ابتدا آن را در تنظیمات ارائه‌دهنده فعال کنید.",
  "error.provider.inUse":
    "یک عامل از {provider} استفاده می‌کند. پیش از غیرفعال کردن این ارائه‌دهنده، مدل آن را تغییر دهید.",
  "error.provider.useBusy": "صبر کنید بررسی یا ورود ارائه‌دهنده به پایان برسد، سپس دوباره تلاش کنید.",
  "error.provider.useSettingsReadOnly":
    "تنظیمات ذخیره‌شده ارائه‌دهنده قابل خواندن نیستند. پیش از تغییر آن‌ها، OpenBot را به‌روزرسانی کنید.",
  "error.provider.useChangeFailed": "OpenBot نتوانست تنظیم ارائه‌دهنده را تغییر دهد.",
  "error.provider.accountsUnsupported": "{provider} فقط می‌تواند یک حساب داشته باشد.",
  "error.provider.accountPoolUnsupported":
    "{provider} نمی‌تواند عامل‌ها را میان حساب‌ها به اشتراک بگذارد. حساب هر عامل را جداگانه انتخاب کنید.",
  "error.provider.accountNeedsConnection": "پیش از افزودن حساب دیگر، {provider} را متصل کنید.",
  "error.provider.usageResetUnsupported": "{provider} نمی‌تواند سقف‌های مصرف را بازنشانی کند.",
  "error.provider.signOutUnsupported": "OpenBot نمی‌تواند اتصال ورود به {provider} را قطع کند.",
  "error.provider.usageResetNotConnected": "پیش از بازنشانی مصرف این حساب {provider}، دوباره وارد آن شوید.",
  "error.provider.accountLimit": "{provider} می‌تواند حداکثر {limit} حساب داشته باشد.",
  "error.provider.accountNotFound": "این حساب {provider} روی این رایانه وجود ندارد. تازه‌سازی کنید و دوباره تلاش کنید.",
  "error.provider.accountAlreadyAdded": "این حساب {provider} از قبل متصل است.",
  "error.provider.accountAlreadyAddedFromBrowser":
    "Google با حساب {provider} وارد شد که از قبل متصل است. Google از حسابی استفاده می‌کند که در مرورگر وب شما وارد شده است. برای افزودن حساب دیگر، «افزودن حساب با کد» را انتخاب کنید و سپس حساب مورد نظر را در صفحه Google برگزینید.",
  "error.provider.accountNeedsSignIn":
    "این حساب {provider} از قبل در فهرست است ({account})، اما نیاز به ورود دوباره دارد. برای آن در تنظیمات سرور > ارائه‌دهندگان گزینه «ورود دوباره» را انتخاب کنید.",
  "error.provider.accountNeedsSignInFromBrowser":
    "Google با حساب {provider} وارد شد که از قبل در فهرست است ({account}) اما نیاز به ورود دوباره دارد. برای آن گزینه «ورود دوباره» را انتخاب کنید. برای افزودن حساب دیگر، «افزودن حساب با کد» را انتخاب کنید و سپس حساب مورد نظر را در صفحه Google برگزینید.",
  "error.provider.claudeAccountAlreadyAdded":
    "این حساب Claude از قبل متصل است. برای افزودن حساب Claude دیگری، در مرورگر خود از وب‌سایت Claude خارج شوید و سپس حساب را دوباره اضافه کنید.",
  "error.provider.codexWorkspaceAlreadyAdded":
    "فضای کار {provider} با نام «{workspace}» از قبل متصل است. برای افزودن فضای کار دیگری، دوباره روی «افزودن حساب» بزنید و فضای کار دیگر را در صفحه ورود انتخاب کنید. اگر صفحه درخواست انتخاب فضای کار نمی‌کند، ابتدا در مرورگر خود از chatgpt.com خارج شوید.",
  "error.provider.codexAccountAlreadyAdded":
    "این حساب {provider} از قبل متصل است. برای افزودن فضای کار دیگری، دوباره روی «افزودن حساب» بزنید و فضای کار دیگر را در صفحه ورود انتخاب کنید. اگر صفحه درخواست انتخاب فضای کار نمی‌کند، ابتدا در مرورگر خود از chatgpt.com خارج شوید.",
  "error.provider.accountDefault": "اولین حساب {provider} قابل برداشتن نیست.",
  "error.provider.accountUsesKey":
    "این حساب {provider} از کلید API ذخیره‌شده استفاده می‌کند و ورودی ندارد. کلید را در تنظیمات سرور > ارائه‌دهندگان تغییر دهید.",
  "error.provider.accountNeedsKey":
    "حساب‌های بعدی {provider} پس از حساب اول از کلید API استفاده می‌کنند. OpenBot را روی این دستگاه به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.provider.accountKeyRefused": "{provider} این کلید API را نپذیرفت. کلید را بررسی کنید و دوباره تلاش کنید.",
  "error.provider.accountKeyUnreachable":
    "OpenBot نتوانست برای بررسی کلید API به {provider} دسترسی پیدا کند. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.",
  "error.provider.accountKeySignedOut":
    "{provider} دیگر کلید API این حساب را نمی‌پذیرد. کلید جدیدی به حساب اختصاص دهید.",
  "error.provider.accountInUse": "یک عامل روی این حساب در حال کار است. پس از توقف عامل دوباره تلاش کنید.",
  "error.provider.accountsReadOnly":
    "حساب‌های ذخیره‌شده ارائه‌دهنده قابل خواندن نیستند. پیش از تغییر آن‌ها، OpenBot را به‌روزرسانی کنید.",
  "error.provider.accountSignedOut": "این حساب {provider} خارج شده است. دوباره وارد شوید.",
  "error.provider.poolSignedOut": "حساب 1 از {provider} خارج شده است. {reason}",
  "error.provider.poolSignedOutNamed": "حساب {provider} به نام «{account}» خارج شده است. {reason}",
  "error.provider.poolLeftOut":
    "همه حساب‌های دیگر از مجموعه حساب‌ها خارج شده‌اند. در تنظیمات سرور > ارائه‌دهندگان دوباره وارد شوید یا حسابی را به مجموعه برگردانید.",
  "error.provider.poolLimited":
    "همه حساب‌های دیگر به سقف مصرف خود رسیده‌اند. در تنظیمات سرور > ارائه‌دهندگان دوباره وارد شوید یا صبر کنید یکی از سقف‌ها بازنشانی شود و پیام را دوباره ارسال کنید.",
  "error.provider.poolLimitedUntil":
    "همه حساب‌های دیگر به سقف مصرف خود رسیده‌اند. در تنظیمات سرور > ارائه‌دهندگان دوباره وارد شوید یا پس از {time} پیام را دوباره ارسال کنید.",
  "error.provider.poolLeftOutOrLimited":
    "حساب‌های دیگر از مجموعه خارج شده‌اند یا به سقف مصرف خود رسیده‌اند. در تنظیمات سرور > ارائه‌دهندگان دوباره وارد شوید یا حسابی را به مجموعه برگردانید.",
  "error.provider.poolNoneReady":
    "هیچ حساب دیگری در مجموعه آماده نیست. در تنظیمات سرور > ارائه‌دهندگان دوباره وارد شوید یا حساب‌ها را بررسی کنید.",
  "error.provider.workflowChatClaudeKey":
    "اعتبار ورود Claude شما منقضی شده است. دوباره وارد شوید یا از کلید API خود استفاده کنید: در تنظیمات سرور > ارائه‌دهندگان، برای حساب خارج‌شده Claude گزینه «قطع اتصال» را انتخاب کنید. سپس همه عامل‌های روی آن حساب از کلید استفاده می‌کنند.",
  "error.provider.sessionSettingUnavailable": "این تنظیم در نشست فعلی ارائه‌دهنده در دسترس نیست.",
  "error.provider.sessionSettingInvalid": "این مقدار برای تنظیم مورد نظر در دسترس نیست.",
  "error.provider.sessionSettingsBusy": "پیش از تغییر تنظیم نشست، صبر کنید نوبت فعلی به پایان برسد.",
  "error.provider.sessionSettingsTimedOut": "نشست عامل به‌موقع پاسخ نداد. دوباره تلاش کنید.",
  "error.provider.piOutdated":
    "نسخه Pi {version} بیش از حد قدیمی است. برای پشتیبانی بومی از RPC و MCP، نسخه 1.1.0 یا جدیدتر Pi را نصب کنید.",
  "error.provider.nativeMissing": "CLI مربوط به {provider} نصب نشده است. آن را در تنظیمات دانلود کنید.",
  "error.provider.nativeNotStarted":
    "OpenBot نسخه {provider} نصب‌شده شما را پیدا کرد، اما اجرا نشد. {provider} را به‌روزرسانی یا دوباره نصب کنید، سپس دوباره تلاش کنید.",
  "error.provider.nativeManagedNotStarted":
    "{provider} روی رایانه‌ای که این سرور را اجرا می‌کند شروع نشد. OpenBot را روی آن رایانه راه‌اندازی مجدد کنید. اگر باز هم اجرا نشد، «راهنما > گزارش مشکل» را انتخاب کنید.",
  "error.provider.nativeVersionUnreadable": "خواندن نسخه CLI مربوط به {provider} ممکن نشد.",
  "error.provider.piSessionBusy": "صبر کنید نوبت فعلی Pi به پایان برسد.",
  "error.provider.acpSessionBusy":
    "{provider} هنوز در حال پایان دادن به یک نوبت متوقف‌شده است. لحظه‌ای دیگر دوباره تلاش کنید.",
  "error.provider.acpSettingsConflict":
    "{provider} هنگام اعمال تنظیمات توسط OpenBot این چت را تغییر داد. دوباره تلاش کنید.",
  "error.provider.acpSessionStale":
    "{provider} نتوانست آخرین نسخه این چت را بارگذاری کند. پیام خود را دوباره ارسال کنید.",
  "error.provider.acpModelNotOffered":
    "{provider} اکنون {model} را ارائه نمی‌دهد. مدل دیگری برای این عامل انتخاب کنید، سپس دوباره تلاش کنید.",
  "error.provider.acpModelNotFound":
    "{provider} نتوانست مدل {model} را پیدا کند. مدل دیگری برای این عامل انتخاب کنید و پیام خود را دوباره ارسال کنید.\n{detail}",
  "error.provider.acpModelNotFoundUnnamed":
    "{provider} نتوانست مدل این عامل را پیدا کند. مدل دیگری برای این عامل انتخاب کنید و پیام خود را دوباره ارسال کنید.\n{detail}",
  "error.provider.piStopped": "Pi در حال اجرا نیست. Pi را متصل کنید و دوباره تلاش کنید.",
  "error.provider.piStartTimeout":
    "راه‌اندازی {provider} بیش از حد طول کشید. برای تلاش دوباره، {provider} را راه‌اندازی مجدد کنید.",
  "error.provider.piSessionMissing": "فایل نشست Pi روی این رایانه در دسترس نیست.",
  "error.provider.piResumeCancelled": "Pi ازسرگیری نشست را لغو کرد. دوباره تلاش کنید.",
  "error.provider.piSessionIdentity": "Pi نشست دیگری برگرداند. نشست ذخیره‌شده جایگزین نشد.",
  "error.provider.piExtensionFailed":
    "Pi متوقف شد، زیرا نتوانست یک افزونه را بارگذاری کند. این افزونه را بردارید یا به‌روزرسانی کنید، سپس دوباره تلاش کنید. {detail}",
  "error.provider.piWorkspaceOnlyBlocked":
    "Pi متوقف شد، زیرا «فقط فضای کار» یکی از فایل‌های مورد استفاده آن را مسدود کرده است. «دسترسی کامل» را امتحان کنید.",
  "error.provider.piThreadStopped":
    "Pi پیش از پایان این نوبت به‌طور غیرمنتظره‌ای متوقف شد. برای ادامه، پیامی ارسال کنید.",
  "error.provider.piSummaryRefused":
    "مدل نتوانست این چت را خلاصه کند، بنابراین چت تغییری نکرد. مدل دیگری در تنظیمات عامل انتخاب کنید یا چت جدیدی شروع کنید.",
  "error.provider.piModelInvalid": "مدلی از Pi را انتخاب کنید که نام ارائه‌دهنده آن هم شامل شود.",
  "error.provider.piNetwork":
    "OpenBot نتوانست به ارائه‌دهنده مدل متصل شود. اتصال شبکه رایانه‌ای را که OpenBot اجرا می‌شود بررسی کنید، سپس دوباره تلاش کنید.\n{detail}",
  "error.provider.piToolInvalid": "ابزار نتیجه نامعتبری برگرداند.",
  "error.provider.piSignIn": "در Pi روی رایانه میزبان از دستور /login استفاده کنید. پس از تکمیل ورود، Pi را ببندید.",
  "error.provider.piSetup":
    "Pi هنوز هیچ مدلی ندارد. بخش ارائه‌دهندگان (یا در سرورها، تنظیمات سرور > ارائه‌دهندگان) را باز کنید، وارد «ارائه‌دهنده سفارشی» شوید، روی «افزودن» بزنید و «اجرا روی» را روی Pi تنظیم کنید. روی سرور، مالک یا مدیر این کار را در برنامه دسکتاپ یا وب انجام می‌دهد. همچنین می‌توانید در Pi روی رایانه میزبان از دستور /login استفاده کنید. پس از تکمیل ورود، Pi را ببندید.",
  "error.provider.museBusy": "نشست Muse Code مشغول است.",
  "error.provider.museStopped": "کلاینت Muse Code در حال اجرا نیست.",
  "error.provider.museUnexpectedProvider": "Muse Code ارائه‌دهنده مدل غیرمنتظره‌ای برگرداند.",
  "error.provider.museNoActiveTurn": "Muse Code نوبت فعالی برای هدایت ندارد.",
  "error.provider.museInvalidProtocol": "Muse Code پاسخ پروتکل نامعتبری برگرداند.",
  "error.provider.museNativeWindows": "Muse Code در Windows به یک فایل اجرایی بومی نیاز دارد.",
  "error.provider.museStartTimeout": "مهلت مقداردهی اولیه Muse Code به پایان رسید.",
  "error.provider.museStartStopped": "Muse Code در حین مقداردهی اولیه متوقف شد.",
  "error.provider.museProtocolVersion": "نسخه پروتکل Muse Code پشتیبانی نمی‌شود.",
  "error.provider.museHistoryRequired": "Muse Code باید تاریخچه نشست را نگه دارد.",
  "error.provider.museRequestUnsupported": "درخواست سرور Muse Code پشتیبانی نمی‌شود.",
  "error.provider.museConnectionFailed":
    "اتصال به Muse Code ناموفق بود. برای بازیابی تاریخچه ذخیره‌شده گفت‌وگو، آن را ادامه دهید.",
  "error.provider.museChatStopped": "Muse Code در حین این پاسخ متوقف شد. پیام خود را دوباره ارسال کنید.",
  "error.provider.museSessionInUse":
    "Muse Code هنوز این چت را از راه‌اندازی قبلی باز نگه داشته است، بنابراین اکنون نمی‌تواند آن را ادامه دهد. 1 دقیقه صبر کنید و پیام خود را دوباره ارسال کنید. اگر مشکل حل نشد، OpenBot را روی رایانه‌ای که این عامل اجرا می‌شود راه‌اندازی مجدد کنید.",
  "error.provider.museUnknownSession": "نشست Muse Code ناشناخته است.",
  "error.provider.museInvalidToolResult": "نتیجه ابزار OpenBot نامعتبر است.",
  "error.provider.museMcpRequired": "Muse Code باید از سرورهای MCP نشست پشتیبانی کند.",
  "error.provider.museSessionMismatch": "Muse Code نشست دیگری برگرداند.",
  "error.provider.museCompactRejected": "Muse Code فشرده‌سازی را نپذیرفت.",
  "error.provider.museTurnMismatch": "Muse Code نوبت دیگری برگرداند.",
  "error.provider.museHistoryMismatch": "تاریخچه Muse Code با نشست دیگری تداخل پیدا کرد.",
  "error.provider.museRecoveryFailed": "Muse Code نتوانست رویدادهای ازدست‌رفته را بازیابی کند.",
  "error.provider.museHistoryStalled": "نشانگر تاریخچه Muse Code جلو نرفت.",
  "error.provider.museApprovalUnavailable": "Muse Code این پاسخ تأیید را ارائه نداد.",
  "error.provider.museHistoryOwner": "تاریخچه Muse Code متعلق به نشست دیگری است.",
  "error.provider.museHistoryMissing": "Muse Code تاریخچه نشست را برنگرداند.",
  "error.provider.museEmptyInput": "Muse Code به متن یا تصویر نیاز دارد.",
  "error.provider.museMethodUnsupported": "Muse Code از {method} پشتیبانی نمی‌کند.",
  "error.provider.museTurnFailed": "نوبت Muse Code ناموفق بود.",
  "error.provider.museModelUnavailable":
    "Muse Code نمی‌تواند از این مدل استفاده کند. ممکن است Muse Code در کشوری که این عامل اجرا می‌شود در دسترس نباشد، یا این حساب به مدل دسترسی نداشته باشد. مدل دیگری انتخاب کنید و دوباره تلاش کنید.\n{detail}",
  "error.provider.museSavedKeyFailed":
    "Muse Code نتوانست این درخواست را کامل کند. Muse Code به‌جای ورود شما از کلید API ذخیره‌شده Meta استفاده می‌کند. کلید را جایگزین کنید یا برای استفاده از ورود خود، آن را در تنظیمات بردارید.\n{detail}",
  "error.provider.museProfileUnsupported":
    "Muse Code بدون دسترسی به ابزارهای خارجی نمی‌تواند نمایه بسازد. برای ساخت نمایه از ارائه‌دهنده دیگری استفاده کنید و سپس Muse Code را برای عامل انتخاب کنید.",
  "error.provider.museAuthUnverified":
    "احراز هویت Muse تأیید نشده است. روی رایانه میزبان متصل شوید یا یک کلید API مربوط به Meta تنظیم کنید.",
  "error.provider.museSignIn": "برای ادامه، روی رایانه میزبان وارد Muse شوید.",
  "error.provider.inceptionSignIn": "برای ادامه، یک کلید API مربوط به Inception اضافه کنید.",
  "error.provider.deepseekSignIn": "برای ادامه، یک کلید API مربوط به DeepSeek اضافه کنید.",
  "error.provider.openrouterKeyLimit":
    "این درخواست از سقف هزینه کلید API ذخیره‌شده OpenRouter بیشتر است. سقف را در صفحه Keys در OpenRouter بررسی کنید.",
  "error.provider.openrouterInFlightBudget":
    "درخواست‌های فعال شما به سقف هزینه موقت OpenRouter رسیده‌اند. لحظه‌ای صبر کنید و دوباره تلاش کنید.",
  "error.provider.openrouterCreditLimit":
    "OpenRouter این درخواست را رد کرد. در OpenRouter، سقف کلید API را در بخش Keys و موجودی را در بخش Credits بررسی کنید. همچنین می‌توانید مدل ارزان‌تری را امتحان کنید.",
  "error.provider.openrouterSignIn": "برای ادامه، یک کلید API مربوط به OpenRouter اضافه کنید.",
  "error.provider.terminalLoginFailed":
    "ترمینال ورود باز نشد. CLI ارائه‌دهنده را روی این میزبان باز کنید و در آنجا وارد شوید، سپس ارائه‌دهندگان را تازه‌سازی کنید.",
  "error.provider.nativeArchiveInvalid": "فایل دانلودشده ارائه‌دهنده حاوی نصب معتبری نیست.",
  "error.provider.nativeChecksum": "نصب ارائه‌دهنده در بررسی یکپارچگی رد شد.",
  "error.provider.registryUnavailable": "رجیستری ACP در دسترس نیست. دوباره تلاش کنید.",
  "error.provider.registryInvalid": "رجیستری ACP داده نامعتبری برگرداند.",
  "error.provider.registryMissing": "این عامل در رجیستری ACP وجود ندارد.",
  "error.provider.registryBusy": "نصب این عامل هم‌اکنون در حال انجام است.",
  "error.provider.registryCancelled": "نصب عامل لغو شد.",
  "error.provider.registryPrerequisite": "پیش از نصب این عامل، {tool} را روی میزبان نصب کنید.",
  "error.provider.registryBindingChanged": "عامل سفارشی در حین نصب تغییر کرد. دوباره تلاش کنید.",
  "error.provider.registryInstallFailed": "نصب عامل ناموفق بود. نصب قبلی بدون تغییر باقی ماند.",
  "error.provider.hermesInstallFailed": "Hermes Agent نصب نشد. دوباره تلاش کنید یا از راهنمای نصب استفاده کنید.",
  "error.provider.hermesNeedsGitCurl": "Hermes Agent به git و curl نیاز دارد. آن‌ها را نصب کنید و دوباره تلاش کنید.",
  "error.provider.registryRemoveBusy": "پیش از برداشتن عامل، صبر کنید نصب آن و کارهای فعال ACP به پایان برسند.",
} as const satisfies PartialTranslation<typeof source>;
