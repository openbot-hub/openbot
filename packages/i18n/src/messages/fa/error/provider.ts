import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/provider";

export const messages = {
  "error.provider.mcpConfig":
    "OpenBot نتوانست سرورهای MCP را در پیکربندی Codex ثبت کند. بررسی کنید که Codex config.toml معتبر و قابل نوشتن باشد، سپس OpenBot را مجددا راه‌اندازی کنید.",
  "error.provider.computerUseConfig":
    "OpenBot نتوانست استفاده از رایانه را در پیکربندی Codex ثبت کند. بررسی کنید که Codex config.toml معتبر و قابل نوشتن باشد، سپس OpenBot را مجددا راه‌اندازی کنید. می‌توانید استفاده از رایانه را در تنظیمات هم تیمی خاموش کنید تا بدون آن ادامه دهید.",
  "error.provider.codexUnresponsive": "Codex دیگر پاسخ نمی‌دهد، بنابراین OpenBot به فرآیند خود پایان داد.",
  "error.provider.acpUnresponsive": "{provider} به موقع پاسخ نداد، بنابراین OpenBot به روند خود پایان داد.",
  "error.provider.acpSignInLost":
    "{provider} ورود به سیستم خود را از دست داد، بنابراین OpenBot به فرآیند خود پایان داد. دوباره پیام خود را ارسال کنید",
  "error.provider.acpRefusedUntilRestart":
    "{provider} یک پیام را رد کرد، بنابراین OpenBot به فرآیند خود پایان داد. دوباره پیام خود را ارسال کنید",
  "error.provider.acpServerLost": "{provider} اتصال خود را قطع کرد. دوباره پیام خود را ارسال کنید",
  "error.provider.acpServerLostEnded": "{provider} اتصال خود را از دست داد، بنابراین OpenBot به فرآیند خود پایان داد.",
  "error.provider.acpSettingsTimedOut": "{provider} به موقع جواب نداد. یک لحظه دیگر دوباره امتحان کنید.",
  "error.provider.acpPlanUsedUp":
    "{provider} می گوید که طرح شما تمام شده است. مدل دیگری را انتخاب کنید یا طرح {provider} خود را ارتقا دهید.",
  "error.provider.acpMcpNotLoaded":
    "{provider} ابزارهای OpenBot را بارگیری نکرده است، بنابراین این عامل نمی‌تواند از آنها استفاده کند یا به هم تیمی‌های خود دسترسی پیدا کند. خط مشی تیم {provider} می تواند سرورهای محلی MCP را مسدود کند. از سرپرست تیم خود بخواهید به آنها اجازه دهد، سپس دوباره امتحان کنید.",
  "error.provider.acpToolsNotLoaded":
    "{provider} این پیام را بدون ابزارهای OpenBot اجرا کرد، بنابراین عامل نمی‌تواند به هم تیمی‌های خود دسترسی پیدا کند، از مرورگر استفاده کند یا فایل‌ها را ضمیمه کند. دوباره امتحان کنید.",
  "error.provider.acpOwnMcpServerFailed":
    "{provider} نتوانست سرور MCP {name} را راه‌اندازی کند، بنابراین پاسخ متوقف شد. این سرور در تنظیمات {provider} خودتان است، نه در OpenBot. سرور را حذف کنید یا آن را تعمیر کنید، سپس یک چت جدید را شروع کنید.",
  "error.provider.endpointsReadOnly":
    "نقاط پایانی ذخیره شده توسط نسخه جدیدتر OpenBot نوشته شده است، یا فایل قابل خواندن نیست. OpenBot را به‌روز کنید تا آنها را تغییر دهید.",
  "error.provider.endpointNoSecureStorage":
    "این رایانه ذخیره‌سازی امنی ندارد، بنابراین کلید API یا هدر را نمی‌توان ذخیره کرد. آنها را حذف کنید یا از نقطه پایانی استفاده کنید که نیازی به اعتبارنامه ندارد.",
  "error.provider.endpointDuplicate":
    "یک نقطه پایانی با این شناسه ارائه دهنده قبلاً ذخیره شده است. ابتدا آن را حذف کنید یا از شناسه دیگری استفاده کنید.",
  "error.provider.endpointNotSaved": "این نقطه پایانی ذخیره نشده است. لیست را بازخوانی کنید و دوباره امتحان کنید.",
  "error.provider.endpointKeyForNewAddress":
    "آدرس یک میزبان یا پورت جدید دارد. دوباره کلید API و هدرها را وارد کنید تا ذخیره شده‌ها به آن نروند.",
  "error.provider.endpointSecretUnreadable":
    "این رایانه نمی‌تواند کلید و سرصفحه‌های ذخیره شده API را بخواند. دوباره کلید API و هدرها را وارد کنید تا هیچ کدام از بین نرود.",
  "error.provider.discoveryTimeout": "{host} به موقع جواب نداد.",
  "error.provider.discoveryUnreachable": "OpenBot نمی‌تواند به {host} متصل شود.",
  "error.provider.discoveryRedirect": "{host} یک تغییر مسیر ارسال کرد. آدرس نهایی سرور را وارد کنید.",
  "error.provider.discoveryRefused": "{host} این درخواست را رد کرد. کلید API و هدرها را بررسی کنید.",
  "error.provider.discoveryHttp": "{host} با HTTP {status} پاسخ داد.",
  "error.provider.discoveryTooLarge": "لیست مدل از {host} بسیار بزرگ است.",
  "error.provider.discoveryInvalid": "{host} لیست مدل‌های سازگار با OpenAI ارسال نکرد.",
  "error.provider.detectionSettingsReadOnly":
    "تنظیمات تشخیص توسط نسخه جدیدتر OpenBot نوشته شده است، یا فایل قابل خواندن نیست. OpenBot را به‌روز کنید تا آنها را تغییر دهید.",
  "error.provider.detectionEntryInvalid":
    "یک آدرس باید http:// یا https:// URL بدون رمز عبور باشد و یک پوشه باید یک مسیر مطلق باشد.",
  "error.provider.detectionEntriesTooMany": "آدرس‌ها یا پوشه‌ها خیلی زیاد است.",
  "error.provider.credentialFileUnreadable": "فایل اعتبار ارائه دهنده قابل خواندن نیست.",
  "error.provider.credentialFileTooLarge": "فایل اعتبار ارائه دهنده بسیار بزرگ است.",
  "error.provider.environmentNameInvalid":
    "{name} نام متغیر معتبری نیست. از حروف، ارقام و _ استفاده کنید و با یک رقم شروع نکنید.",
  "error.provider.environmentNameReserved":
    "OpenBot {name} را برای این ارائه دهنده تنظیم می کند. این متغیر را حذف کنید.",
  "error.provider.environmentNameDuplicate": "{name} بیش از یک بار در لیست قرار دارد.",
  "error.provider.environmentValueTooLong": "مقدار {name} خیلی طولانی است.",
  "error.provider.environmentTooMany": "یک ارائه دهنده می تواند حداکثر متغیرهای {limit} را داشته باشد.",
  "error.provider.environmentSecretsTooLarge":
    "مقادیر حساس با هم خیلی طولانی هستند. مقادیر کوتاه تر یا کمتر از آنها را ذخیره کنید.",
  "error.provider.archiveSpecialFile": "آرشیو زمان اجرا حاوی یک لینک یا فایل خاص است.",
  "error.provider.archiveUnsafePath": "آرشیو زمان اجرا حاوی یک مسیر ناامن است.",
  "error.provider.runtimeSpecialFile": "زمان اجرا حاوی یک لینک یا فایل خاص است.",
  "error.provider.codexArchivePath": "بایگانی Codex مسیر غیرمنتظره ای دارد.",
  "error.provider.codexVersionUnexpected": "نسخه زمان اجرا غیرمنتظره Codex.",
  "error.provider.claudeArchivePath": "بایگانی Claude مسیر غیرمنتظره ای دارد.",
  "error.provider.claudePackageMismatch": "بسته Claude با کاتالوگ زمان اجرا مطابقت ندارد.",
  "error.provider.claudeChecksum": "عدم تطابق جمع کنترلی زمان اجرا Claude.",
  "error.provider.claudeLicenseChecksum": "عدم تطابق جمع کنترل مجوز Claude.",
  "error.provider.opencodeArchivePath": "بایگانی OpenCode مسیر غیرمنتظره ای دارد.",
  "error.provider.opencodePackageMismatch": "بسته OpenCode با کاتالوگ زمان اجرا مطابقت ندارد.",
  "error.provider.opencodeChecksum": "عدم تطابق جمع کنترلی زمان اجرا OpenCode.",
  "error.provider.opencodeLicenseChecksum": "عدم تطابق جمع کنترل مجوز OpenCode.",
  "error.provider.grokChecksum": "عدم تطابق جمع کنترلی زمان اجرا Grok.",
  "error.provider.grokLicenseChecksum": "عدم تطابق جمع کنترل مجوز Grok.",
  "error.provider.grokNoticesChecksum": "Grok متوجه عدم تطابق جمع چک می شود.",
  "error.provider.bunArchivePath": "بایگانی Bun یک مسیر غیرمنتظره دارد.",
  "error.provider.bunPackageMismatch": "بسته Bun با کاتالوگ زمان اجرا مطابقت ندارد.",
  "error.provider.bunChecksum": "عدم تطابق جمع کنترلی زمان اجرا.",
  "error.provider.bunLicenseChecksum": "عدم تطابق مجموع چک مجوز Bun.",
  "error.provider.bunxDamaged": "برنامه مدیریت بسته Bun گم شده یا آسیب دیده است.",
  "error.provider.releaseSourcesUnreachable":
    "OpenBot نتوانست به منابع انتشار ارائه دهنده دسترسی پیدا کند. اتصال را بررسی کنید و دوباره امتحان کنید.",
  "error.provider.runtimesUnsupported": "زمان اجرای ارائه دهنده در این پلتفرم در دسترس نیست.",
  "error.provider.closing": "OpenBot در حال بسته شدن است.",
  "error.provider.removeWhileOn": "ارائه دهنده را قبل از حذف دانلود آن خاموش کنید.",
  "error.provider.removeWhileDownloading": "صبر کنید تا دانلود به پایان برسد، سپس آن را حذف کنید.",
  "error.provider.removeIncomplete":
    "یک برنامه از برخی از فایل‌های این CLI استفاده می کند. آن را ببندید، سپس دوباره امتحان کنید.",
  "error.provider.removeDownloadsFailed": "دانلودهای CLI از {providers} حذف نشد.",
  "error.provider.cliOverride": "قبل از به‌روزرسانی در OpenBot، نادیده گرفتن مسیر صریح CLI را حذف کنید.",
  "error.provider.runtimeUpdateIncomplete": "به‌روز رسانی زمان اجرا کامل نشد.",
  "error.provider.downloadHttp": "دانلود زمان اجرا با HTTP {status} ناموفق بود.",
  "error.provider.downloadNoData": "دانلود در زمان اجرا هیچ داده ای برگرداند.",
  "error.provider.downloadStalled":
    "دانلود متوقف شد زیرا برای یک دقیقه هیچ داده ای دریافت نشد. اتصال اینترنت را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.provider.downloadUnreachable":
    "یک فایل زمان اجرا دانلود نشد. اتصال اینترنت را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.provider.downloadSize": "دانلود زمان اجرا دارای اندازه غیرمنتظره ای است.",
  "error.provider.downloadIntegrity": "دانلود زمان اجرا بررسی یکپارچگی آن انجام نشد.",
  "error.provider.runtimeReplacing": "زمان اجرا نمی‌تواند نصب شود زیرا نمونه دیگری در حال جایگزینی آن است.",
  "error.provider.runtimeFilesInUse":
    "زمان اجرا نمی‌تواند نصب شود زیرا برنامه دیگری فایل‌های خود را باز کرده است. آن را ببندید و دوباره امتحان کنید.",
  "error.provider.runtimeInstallFailed":
    "دانلود کامل شد، اما OpenBot نتوانست فایل‌ها را نصب کند. نرم‌افزار آنتی ویروس یا برنامه دیگری می تواند آنها را مسدود کند. دوباره امتحان کنید.",
  "error.provider.runtimeSetupFailed": "OpenBot نتوانست راه‌اندازی را تمام کند. دوباره امتحان کنید.",
  "error.provider.metadataHttp": "دانلود ابرداده زمان اجرا با HTTP {status} انجام نشد.",
  "error.provider.metadataIntegrity": "ابرداده زمان اجرا بررسی یکپارچگی خود را انجام نداد.",
  "error.provider.diskSpace": "فضای دیسک آزاد کافی برای این ارائه دهنده وجود ندارد.",
  "error.provider.unexpectedVersion": "زمان اجرا ارائه دهنده یک نسخه غیرمنتظره را برگرداند.",
  "error.provider.metadataNoData": "دانلود ابرداده در زمان اجرا هیچ داده ای برگرداند.",
  "error.provider.metadataTooLarge": "ابرداده زمان اجرا خیلی بزرگ است.",
  "error.provider.requestFailed": "OpenBot نتوانست {url} را دانلود کند. {reason}",
  "error.provider.installRecordMismatch": "رکورد نصب زمان اجرا مطابقت ندارد.",
  "error.provider.runtimeChecksum": "عدم تطابق جمع کنترلی زمان اجرا ارائه دهنده.",
  "error.provider.codexReleaseShape": "نسخه Codex شکل غیرمنتظره ای دارد.",
  "error.provider.codexReleaseNoDownload": "نسخه Codex هیچ بارگیری قابل تأییدی برای این رایانه ندارد.",
  "error.provider.claudeReleaseShape": "نسخه Claude شکل غیرمنتظره ای دارد.",
  "error.provider.grokReleaseVersion": "نسخه Grok نسخه غیرمنتظره ای دارد.",
  "error.provider.blockedListShape": "لیست نسخه مسدود شده دارای شکل غیرمنتظره ای است.",
  "error.provider.releaseNoDownload": "نسخه {name} دانلود قابل تاییدی ندارد.",
  "error.provider.releaseSizeUnknown": "دانلود نسخه هیچ اندازه مشخصی ندارد.",
  "error.provider.releaseMetadataNotObject": "فراداده انتشار یک شی JSON نیست.",
  "error.provider.releaseCheckHttp": "بررسی انتشار با HTTP {status} ناموفق بود.",
  "error.provider.releaseMetadataTooLarge": "فراداده انتشار خیلی بزرگ است.",
  "error.provider.idInvalid": "شناسه ارائه‌دهنده باید حروف کوچک، ارقام، `-` یا `_` باشد.",
  "error.provider.baseUrlInvalid": "پایه URL URL نیست.",
  "error.provider.baseUrlProtocol": "پایه URL باید با http:// یا https://. شروع شود",
  "error.provider.baseUrlCredentials":
    "پایه URL نباید نام کاربری یا رمز عبور داشته باشد. اعتبارنامه را در یک هدر قرار دهید.",
  "error.provider.modelsRequired": "حداقل یک مدل مورد نیاز است.",
  "error.provider.modelsTooMany": "مدل‌های زیادی وجود دارد.",
  "error.provider.modelIdCharacter": "شناسه مدل دارای یک کاراکتر غیرقابل استفاده است.",
  "error.provider.modelIdDuplicate": "دو مدل دارای شناسه یکسان هستند.",
  "error.provider.contextWindowInvalid": "پنجره زمینه یک مدل باید تعداد کامل توکن از {min} تا {max} باشد.",
  "error.provider.maxOutputInvalid": "حداکثر خروجی یک مدل باید تعداد کامل توکن از {min} تا {max} باشد.",
  "error.provider.maxOutputAboveWindow": "حداکثر خروجی یک مدل باید کمتر از پنجره زمینه آن باشد.",
  "error.provider.reasoningEffortsInvalid": "تلاش‌های استدلالی یک مدل معتبر نیست.",
  "error.provider.inputsInvalid": "انواع ورودی مدل معتبر نیست.",
  "error.provider.headersTooMany": "سرصفحه‌ها خیلی زیاد است.",
  "error.provider.headerNameCharacter": "نام سرصفحه دارای کاراکتری است که HTTP اجازه نمی‌دهد.",
  "error.provider.headerNameTooLong": "نام سرصفحه خیلی طولانی است.",
  "error.provider.headerNameDuplicate": "دو هدر هم نام دارند.",
  "error.provider.headerValueInvalid": "مقدار سرصفحه وجود ندارد یا خیلی طولانی است.",
  "error.provider.headerValueMissing": "هدر {name} به یک مقدار نیاز دارد.",
  "error.provider.apiKeyTooLong": "کلید API خیلی طولانی است.",
  "error.provider.localOnly": "ارائه دهندگان را فقط می توان در رایانه ای که عامل‌ها را اجرا می کند تغییر داد.",
  "error.provider.keyRequired": "یک کلید ارائه دهنده مورد نیاز است.",
  "error.provider.keyTooLong": "کلید ارائه دهنده خیلی طولانی است.",
  "error.provider.keyInvalidCharacters":
    "کلید ارائه دهنده شامل یک فاصله یا یک کاراکتر است که یک کلید نمی‌تواند حاوی آن باشد.",
  "error.provider.noModel": "ارائه دهنده انتخاب شده مدل در دسترس ندارد.",
  "error.provider.noModelNamed": "{provider} مدلی در دسترس ندارد.",
  "error.provider.acpModelsNotLoaded": "{provider} نتوانست مدل‌های خود را بارگیری کند. دوباره پیام خود را ارسال کنید",
  "error.provider.acpNoModels": "ACP CLI هیچ مدل ACP را تبلیغ نکرده است. OpenBot مدل بازگشتی را حدس نمی‌زند.",
  "error.provider.endpointRemoveBusy": "قبل از حذف این نقطه پایانی، منتظر بمانید تا نوبت و صف فعال تمام شود.",
  "error.provider.codexOutdated": "Codex CLI {version} خیلی قدیمی است. OpenBot به 0.156.0 یا جدیدتر نیاز دارد.",
  "error.provider.codexNotStarted": "Codex CLI پیدا شد اما راه‌اندازی نشد.",
  "error.provider.codexNotStartedHint":
    "Codex CLI پیدا شد اما راه‌اندازی نشد. `codex --version` را در ترمینال جدید اجرا کنید.",
  "error.provider.codexManagedNotStarted": "ChatGPT دانلود شد اما راه‌اندازی نشد. آن را دوباره در OpenBot دانلود کنید.",
  "error.provider.codexMissing": "ChatGPT دانلود نمی‌شود. برای ادامه آن را در OpenBot دانلود کنید.",
  "error.provider.claudeOutdated": "کد Claude {version} خیلی قدیمی است. OpenBot به 2.1.232 یا جدیدتر نیاز دارد.",
  "error.provider.claudeNotStarted": "Claude CLI پیدا شد اما راه‌اندازی نشد.",
  "error.provider.claudeNotStartedHint":
    "Claude CLI پیدا شد اما راه‌اندازی نشد. `claude --version` را در ترمینال جدید اجرا کنید.",
  "error.provider.claudeManagedNotStarted": "Claude دانلود شد اما راه‌اندازی نشد. آن را دوباره در OpenBot دانلود کنید.",
  "error.provider.claudeMissing": "Claude دانلود نمی‌شود. برای ادامه آن را در OpenBot دانلود کنید.",
  "error.provider.grokOutdated": "Grok CLI {version} خیلی قدیمی است. OpenBot به نسخه 1.0.5 یا جدیدتر نیاز دارد.",
  "error.provider.grokNotStarted": "Grok CLI پیدا شد اما راه‌اندازی نشد.",
  "error.provider.grokNotStartedHint":
    "Grok CLI پیدا شد اما راه‌اندازی نشد. `grok --version` را در ترمینال جدید اجرا کنید.",
  "error.provider.grokMissing": "Grok دانلود نمی‌شود. برای ادامه آن را در OpenBot دانلود کنید.",
  "error.provider.opencodeNotStarted": "OpenCode نمی‌تواند راه‌اندازی شود. `opencode --version` را در ترمینال اجرا کنید.",
  "error.provider.opencodeMissing": "OpenCode دانلود نمی‌شود. برای ادامه آن را در OpenBot دانلود کنید.",
  "error.provider.codexVersionUnreadable": "قادر به خواندن نسخه Codex CLI نیست.",
  "error.provider.claudeVersionUnreadable": "قادر به خواندن نسخه Claude CLI نیست.",
  "error.provider.grokVersionUnreadable": "قادر به خواندن نسخه Grok CLI نیست.",
  "error.provider.opencodeVersionUnreadable": "قادر به خواندن نسخه OpenCode CLI نیست.",
  "error.provider.bunVersionUnreadable": "قادر به خواندن نسخه Bun زمان اجرا نیست.",
  "error.provider.connectBeforeProfile": "قبل از ایجاد نمایه، ارائه دهنده انتخابی را وصل کنید.",
  "error.provider.cliNotReady": "{provider} CLI آماده یا وارد نشده است.",
  "error.provider.cliTimedOut":
    "{provider} به موقع جواب نداد. ممکن است کامپیوتر مشغول باشد. OpenBot دوباره تلاش خواهد کرد.",
  "error.provider.cliTimedOutRefresh":
    "{provider} به موقع جواب نداد. ممکن است کامپیوتر مشغول باشد. ارائه دهندگان را تازه کنید تا دوباره امتحان کنید.",
  "error.provider.stoppedBeforeStart": "{provider} قبل از شروع این پیام متوقف شد. دوباره پیام را ارسال کنید.",
  "error.provider.sessionStartTimedOut":
    "{provider} چت جدیدی را به موقع باز نکرد، بنابراین این پیام شروع نشد. در رایانه ای که OpenBot را اجرا می کند، Providers را باز کنید، {provider} را انتخاب کنید و روی Restart کلیک کنید. سپس دوباره امتحان کنید.",
  "error.provider.sessionResumeTimedOut":
    "{provider} این چت را به موقع باز نکرد، بنابراین این پیام شروع نشد. در رایانه ای که OpenBot را اجرا می کند، Providers را باز کنید، {provider} را انتخاب کنید و روی Restart کلیک کنید. سپس دوباره امتحان کنید.",
  "error.provider.acpSessionOpenTimedOut":
    "{provider} این چت را به موقع باز نکرد، بنابراین این پیام شروع نشد. دوباره پیام را ارسال کنید.",
  "error.provider.serviceUnreachable":
    "{provider} نمی‌تواند به سرویس خود متصل شود. اتصال اینترنت خود را بررسی کنید. OpenBot دوباره تلاش خواهد کرد.",
  "error.provider.serviceUnreachableRefresh":
    "{provider} نمی‌تواند به سرویس خود متصل شود. اتصال اینترنت خود را بررسی کنید، سپس ارائه دهندگان را تازه سازی کنید.",
  "error.provider.serviceUnreachableTryAgain":
    "{provider} نمی‌تواند به سرویس خود متصل شود. اتصال اینترنت خود را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.provider.acpStartTimedOut": "شروع {provider} در {seconds} s به پایان نرسید. ممکن است کامپیوتر مشغول باشد.",
  "error.provider.acpModelsTimedOut":
    "{provider} مدل‌های خود را در {seconds} s لیست نکرده است. ممکن است کامپیوتر مشغول باشد.",
  "error.provider.startStopped":
    "{provider} چندین بار متوالی شروع نشد، بنابراین OpenBot تلاش نکرد. ارائه دهندگان را تازه کنید تا دوباره امتحان کنید.",
  "error.provider.startPaused":
    "{provider} چندین بار متوالی شروع نشد. OpenBot با پیام یا روال بعدی دوباره امتحان می کند. برای امتحان اکنون، ارائه‌دهندگان را تازه‌سازی کنید.",
  "error.provider.tempDiskSpace":
    "{provider} برای شروع به حداقل 1 گیگابایت فضای دیسک رایگان نیاز دارد. فضا را آزاد کنید، سپس ارائه دهندگان را تازه کنید.",
  "error.provider.noCodeSignIn": "{provider} را نمی توان با کد وارد کرد.",
  "error.provider.codeLoginNoLink": "ارائه دهنده پیوند ورود به سیستم را نشان نداد. دوباره امتحان کنید.",
  "error.provider.hostSignInEnded": "{provider} ورود به سیستم را تمام نکرد. دوباره امتحان کنید.",
  "error.provider.codeLoginNotWaiting": "هیچ ورود به سیستمی منتظر کد نیست. ورود به سیستم را دوباره شروع کنید.",
  "error.provider.codeLoginBadCode": "کدی را که صفحه ورود به سیستم نشان می دهد جایگذاری کنید.",
  "error.provider.codeLoginRefused": "ارائه دهنده کد را نپذیرفت. ورود به سیستم را دوباره شروع کنید.",
  "error.provider.codeLoginUnsupported":
    "این سرور نمی‌تواند با یک کد جایگذاری شده وارد سیستم شود. در رایانه سرور، در مرورگر آن وارد شوید.",
  "error.provider.claudeLoginNotSaved":
    "Claude نتوانست ورود به سیستم خود را در Mac ذخیره کند. مک را که OpenBot اجرا می کند مجددا راه‌اندازی کنید، سپس Claude را دوباره وصل کنید.",
  "error.provider.cliBusyRetry": "{provider} CLI روی چرخش کار می کند. صبر کنید تا تمام شود، سپس دوباره امتحان کنید.",
  "error.provider.cliSigningIn":
    "{provider} CLI در حال ورود به سیستم است. ورود به سیستم را تمام کنید یا لغو کنید، سپس به‌روزرسانی کنید.",
  "error.provider.cliBusyUpdate": "{provider} CLI روی چرخش کار می کند. صبر کنید تا تمام شود، سپس آپدیت کنید.",
  "error.provider.cliSelectFailed": "OpenBot نتوانست CLI مدیریت شده نصب شده را انتخاب کند.",
  "error.provider.noAuthenticatedAccount": "{provider} حساب احراز هویت شده را برنگرداند.",
  "error.provider.codexModelProvider":
    "Codex در این رایانه از ارائه‌دهنده مدل دیگری استفاده می‌کند و آن ارائه‌دهنده از ورود به سیستم ChatGPT یا کلید OpenAI API استفاده نمی‌کند. عامل‌ها ChatGPT اکنون می توانند از آن ارائه دهنده استفاده کنند. برای استفاده از حساب ChatGPT خود، ارائه دهنده مدل Codex را به OpenAI برگردانید.",
  "error.provider.signInExpired": "ورود به سیستم {provider} شما منقضی شده است. برای ادامه دوباره وارد سیستم شوید.",
  "error.provider.cliActivateFailed": "OpenBot نتوانست CLI مدیریت شده را فعال کند.",
  "error.provider.noMainlandChinaSignIn": "{provider} هیچ ورود به سیستم اصلی چین ندارد.",
  "error.provider.cliNewVersionNotStarted": "نسخه جدید شروع نشد.",
  "error.provider.cliBusyReconnect": "{provider} CLI روی چرخش کار می کند. صبر کنید تا تمام شود، سپس دوباره وصل شوید.",
  "error.provider.cliBusySignOut": "{provider} CLI روی چرخش کار می کند. صبر کنید تا تمام شود، سپس اتصال را قطع کنید.",
  "error.provider.opencodeCredentialsRejected":
    "ارائه دهنده مدل کلید API را رد کرد. کلید OpenCode را در تنظیمات یا کلید ارائه دهنده را با `opencode auth login` رفع کنید. سپس دوباره امتحان کنید یا مدل دیگری را انتخاب کنید. \n {detail}",
  "error.provider.opencodeAuthRequired":
    'OpenCode هیچ ورود به سیستم ارائه دهنده مدل "{provider}" ندارد. مدلی را با برچسب Free انتخاب کنید یا ارائه دهنده را وصل کنید: یک کلید OpenCode Go را در تنظیمات OpenCode قرار دهید یا `opencode auth login` را در ترمینال اجرا کنید. سپس دوباره امتحان کنید.',
  "error.provider.opencodeAuthRequiredUnknown":
    "OpenCode هیچ ورود به سیستم ارائه دهنده این مدل ندارد. مدلی با برچسب Free انتخاب کنید، یا ارائه دهنده را وصل کنید: یک کلید OpenCode Go را در تنظیمات OpenCode قرار دهید، یا `opencode auth login` را در ترمینال اجرا کنید. سپس دوباره امتحان کنید.",
  "error.provider.opencodeProviderRefused":
    'ارائه دهنده مدل "{provider}" این درخواست را رد کرد. OpenCode یک کلید برای این ارائه دهنده دارد، بنابراین دلیل آن می تواند شبکه شما باشد: برخی از ارائه دهندگان VPN، پروکسی‌ها یا برخی کشورها را مسدود می کنند. VPN را خاموش کنید یا از شبکه دیگری استفاده کنید، سپس دوباره امتحان کنید. اگر خطا ادامه یابد، کلید می تواند نادرست باشد: `opencode auth login` را در ترمینال اجرا کنید و دوباره کلید را وارد کنید.',
  "error.provider.opencodeProviderKeyRefused":
    'ارائه دهنده مدل "{provider}" کلید API را که OpenCode برای آن در نظر گرفته است رد کرد. `opencode auth login` را در ترمینال اجرا کنید و کلید صحیح این ارائه دهنده را وارد کنید. سپس دوباره امتحان کنید.',
  "error.provider.opencodeFreeModelRefused":
    "OpenCode این مدل رایگان را رد کرد. برخی از مدل‌های رایگان در هر کشوری در دسترس نیستند. مدل دیگری را با برچسب Free انتخاب کنید، یا یک کلید OpenCode Go را در تنظیمات OpenCode قرار دهید و یک مدل OpenCode Go را انتخاب کنید.",
  "error.provider.customEndpointKeyRefused":
    'نقطه پایانی "{provider}" کلید یا سرصفحه‌های API خود را رد کرد. آنها را دوباره در تنظیمات سرور → ارائه دهندگان وارد کنید، سپس دوباره امتحان کنید.',
  "error.provider.customEndpointAccessRefused":
    'نقطه پایانی "{provider}" درخواست را رد کرد. ممکن است کلید یا هدرهای API آن اشتباه باشد یا حساب کاربری آن نتواند از این مدل استفاده کند. آنها را در تنظیمات سرور → ارائه دهندگان بررسی کنید یا مدل دیگری را انتخاب کنید. سپس دوباره امتحان کنید.',
  "error.provider.customEndpointKeyMissing":
    'نقطه پایانی "{provider}" به یک کلید API نیاز دارد. کلید را در تنظیمات سرور → ارائه دهندگان اضافه کنید، سپس دوباره امتحان کنید.',
  "error.provider.customEndpointEffortRefused":
    'نقطه پایانی "{provider}" تلاش استدلال این مدل را رد کرد. در تنظیمات سرور → ارائه دهندگان، "{provider}" را ویرایش کنید. در قسمت تلاش‌ها، فقط تلاش‌هایی را که این مدل می‌پذیرد نگه دارید یا بدون استدلال را انتخاب کنید. سپس دوباره امتحان کنید.',
  "error.provider.customEndpointNotFound":
    'OpenBot نمی‌تواند {host}، آدرس نقطه پایانی "{provider}" را پیدا کند. Base URL آن را در تنظیمات سرور → ارائه دهندگان بررسی کنید. اگر آدرس صحیح است، اتصال شبکه رایانه‌ای که OpenBot را اجرا می‌کند بررسی کنید. سپس دوباره امتحان کنید. \n {detail}',
  "error.provider.customEndpointRefused":
    'نقطه پایانی "{provider}" در {host} اتصال را نپذیرفت یا آن را بسته است. مطمئن شوید که سرور آن اجرا می شود و فایروال یا پروکسی آن را مسدود نمی‌کند. سپس دوباره امتحان کنید. \n {detail}',
  "error.provider.customEndpointCertificate":
    'گواهی امنیتی نقطه پایانی "{provider}" در {host} در رایانه ای که OpenBot را اجرا می کند قابل اعتماد نیست. در تنظیمات سرور ← ارائه دهندگان، از آدرسی با گواهی قابل اعتماد استفاده کنید یا گواهی را به آن رایانه اضافه کنید. سپس دوباره امتحان کنید. \n {detail}',
  "error.provider.customEndpointUnreachable":
    'OpenBot نمی‌تواند به نقطه پایانی "{provider}" در {host} متصل شود. پایه URL آن را در تنظیمات سرور → ارائه دهندگان و اتصال شبکه رایانه ای که OpenBot را اجرا می کند بررسی کنید. سپس دوباره امتحان کنید. \n {detail}',
  "error.provider.opencodeKeyExpired":
    "کلید OpenCode API شما منقضی شده است. یک کلید جدید در کنسول OpenCode ایجاد کنید، آن را در تنظیمات OpenCode قرار دهید، سپس دوباره امتحان کنید.",
  "error.provider.opencodeKeyRefused":
    "OpenCode Go کلید ذخیره شده API شما را رد کرد. کلید ممکن است منقضی شده باشد. یک کلید جدید در کنسول OpenCode ایجاد کنید، آن را در تنظیمات OpenCode قرار دهید، سپس دوباره امتحان کنید.",
  "error.provider.opencodeOwnGoKeyRefused":
    "OpenCode از کلیدی که در OpenBot ذخیره کرده اید استفاده نکرده است. از یک کلید دیگر OpenCode Go استفاده کرد که OpenCode خودش آن را نگه می دارد و OpenCode Go آن کلید را رد کرد. برای حذف آن کلید، `opencode auth logout opencode-go` را در ترمینال رایانه ای که عامل را اجرا می کند، اجرا کنید و کلید را انتخاب کنید. سپس دوباره امتحان کنید.",
  "error.provider.opencodeGoRequestRefused":
    "OpenCode Go این درخواست را رد کرد. کلید API جدید این مشکل را برطرف نمی‌کند. طرح OpenCode Go شما ممکن است فعال نباشد یا OpenCode Go ممکن است شبکه شما را مسدود کند: برخی از سرویس‌ها VPN ها، پروکسی‌ها یا برخی کشورها را مسدود می کنند. مطمئن شوید که طرح شما در کنسول OpenCode فعال است یا VPN را خاموش کنید، سپس دوباره امتحان کنید. همچنین می توانید مدل متفاوتی را انتخاب کنید.",
  "error.provider.opencodeServiceFailure":
    "OpenCode نتوانست این چرخش را تکمیل کند زیرا سرویس محلی آن ناموفق بود. دوباره امتحان کنید. اگر خطا ادامه داشت، OpenCode را دوباره در تنظیمات وصل کنید.",
  "error.provider.opencodeStorageFailure":
    "OpenCode نتوانست این نوبت را در حافظه خود ذخیره کند، بنابراین چرخش متوقف شد. دوباره پیام خود را ارسال کنید اگر این اتفاق اغلب رخ می دهد، اجازه دهید تعداد کمتری از عوامل OpenCode به‌طور همزمان کار کنند و مطمئن شوید که دیسک فضای خالی دارد.",
  "error.provider.opencodeEventTooLarge":
    "OpenCode متوقف شد زیرا یک عامل فایلی را باز کرد که برای آن خیلی بزرگ است. این کار تمام عوامل OpenCode را به‌طور همزمان متوقف کرد. دوباره پیام خود را ارسال کنید به عامل‌ها خود بگویید فایل‌های بزرگتر از حدود 7 مگابایت را باز نکنند.",
  "error.provider.opencodeStillStarting": "بارگیری OpenCode به موقع تمام نشد. OpenBot دوباره تلاش خواهد کرد.",
  "error.provider.opencodeRateLimited":
    "ارائه‌دهنده مدل درخواست را به دلیل محدودیت نرخ آن رد کرد. چند دقیقه صبر کنید یا مدل دیگری را انتخاب کنید، سپس دوباره امتحان کنید. \n {detail}",
  "error.provider.opencodeBilling":
    "ارائه‌دهنده مدل به دلیل صورت‌حساب حساب، درخواست را رد کرد. انتظار این را حل نمی‌کند. روش پرداخت یا وجوهی را در حساب ارائه‌دهنده اضافه کنید یا مدل دیگری را انتخاب کنید. \n {detail}",
  "error.provider.opencodeInvalidUpload":
    "ارائه دهنده مدل OpenCode درخواست آپلود نامعتبری را گزارش کرد. مدل دیگری را انتخاب کنید و ادامه دهید. قبل از ایجاد دوباره روال‌های ذخیره شده، آنها را بررسی کنید. \n {detail}",
  "error.provider.opencodeUnreadableContent":
    "این مدل نمی‌تواند یک فایل یا تصویر را در این چت بخواند. OpenBot یک جلسه جدید OpenCode را با سابقه چت آغاز کرد. پیام خود را دوباره بدون فایل ارسال کنید یا مدلی را انتخاب کنید که بتواند فایل‌ها را بخواند. اگر این مدل را به یک ارائه دهنده سفارشی اضافه کرده اید، Images را در Accepts در تنظیمات آن پاک کنید.",
  "error.provider.opencodeOutOfMemory":
    "حافظه سرور مدل برای این چت تمام شد. یک گپ جدید را شروع کنید یا مدل را با طول زمینه کمتر بارگیری کنید و همان پنجره را در تنظیمات ارائه دهنده OpenBot وارد کنید.",
  "error.provider.opencodeContextTooSmall":
    "این چت در پنجره زمینه مدل قرار نمی‌گیرد. در Ollama یا LM Studio، مدل را با طول زمینه بزرگتر بارگیری کنید و همان پنجره را در تنظیمات ارائه دهنده OpenBot وارد کنید. یا یک مدل بزرگتر انتخاب کنید.",
  "error.provider.opencodeTokensPerMinuteTooSmall":
    "طرح ارائه‌دهنده مدل فقط توکن‌های {limit} را در دقیقه می‌پذیرد. این پیام به توکن‌های {requested} نیاز دارد، زیرا حاوی دستورالعمل‌ها و ابزارهای عامل نیز می باشد. انتظار یا پیام کوتاه تر کمکی نمی‌کند. مدل دیگری یا طرح بزرگتری را در حساب ارائه دهنده انتخاب کنید.",
  "error.provider.opencodeFreeLimit":
    "مدل‌های رایگان OpenCode به محدودیت استفاده رسیده‌اند. همه مدل‌های رایگان این محدودیت را دارند. برای ادامه، یک کلید OpenCode Go را در تنظیمات OpenCode جای‌گذاری کنید یا مدلی را از ارائه‌دهنده دیگری انتخاب کنید.",
  "error.provider.opencodeProviderFailed":
    "ارائه دهنده مدل در سمت خود شکست خورد. ارتباط شما دلیل نیست. بعداً دوباره امتحان کنید یا مدل دیگری را انتخاب کنید. \n {detail}",
  "error.provider.opencodeModelUnavailable":
    "این مدل در دسترس شما نیست. مدل متفاوتی را برای این عامل انتخاب کنید. \n {detail}",
  "error.provider.opencodeIncompleteReply":
    "پاسخ مدل قطع شد یا معتبر نبود. دوباره پیام خود را ارسال کنید یا مدل دیگری را انتخاب کنید. \n {detail}",
  "error.provider.opencodeOutputLimit":
    "پاسخ مدل سه بار بیشتر از حد خروجی آن بود، بنابراین چرخش متوقف شد. تلاش کمتر یا مدل دیگری را انتخاب کنید، سپس دوباره پیام خود را ارسال کنید.",
  "error.provider.opencodeOutputLimitEndpoint":
    "پاسخ مدل سه بار بیشتر از حد خروجی آن بود، بنابراین چرخش متوقف شد. در تنظیمات، ارائه دهنده سفارشی را باز کنید، روی Edit در این نقطه پایانی کلیک کنید و یک خروجی Max بزرگتر برای این مدل تنظیم کنید. یا تلاش کمتر یا مدل دیگری را انتخاب کنید.",
  "error.provider.opencodeReasoningOverlap":
    "OpenCode نتوانست استدلال این مدل را در این تلاش بخواند. تلاش کمتر یا مدل دیگری را انتخاب کنید، سپس دوباره پیام خود را ارسال کنید.",
  "error.provider.opencodeModelNotServed":
    "ارائه دهنده مدل اکنون این مدل را به حساب شما ارائه نمی‌دهد. مدل دیگری را انتخاب کنید، سپس دوباره پیام خود را ارسال کنید.",
  "error.provider.opencodeSafetyBlocked":
    "ارائه دهنده مدل این پیام را به دلیل قوانین ایمنی آن مسدود کرده است. درخواست خود را دوباره با کلمات مختلف ارسال کنید. اگر پیام‌های بعدی شما را نیز مسدود می‌کند، یک چت جدید شروع کنید یا مدل دیگری را انتخاب کنید.",
  "error.provider.opencodeNetwork":
    "OpenCode نمی‌تواند به ارائه دهنده مدل متصل شود. اتصال شبکه کامپیوتری که OpenBot را اجرا می کند بررسی کنید، سپس دوباره امتحان کنید. \n {detail}",
  "error.provider.codexStateBusy":
    "ChatGPT هنوز در حال آماده سازی تاریخ محلی خود پس از شروع زودتر است. چند دقیقه صبر کنید، سپس دوباره امتحان کنید.",
  "error.provider.codexWorkspaceMissing":
    "{provider} فضای کاری را که انتخاب کردید قبول نکرد. دوباره وارد شوید و حساب شخصی یا فضای کاری دیگری را انتخاب کنید.",
  "error.provider.codexThreadInUse":
    "یکی دیگر از برنامه‌های Codex این چت را باز دارد، مانند برنامه دسکتاپ Codex، Codex CLI یا یک برنامه افزودنی IDE. فقط یک برنامه در هر زمان می تواند در یک چت Codex بنویسد. چت را در آن برنامه ببندید، سپس دوباره پیام خود را ارسال کنید.",
  "error.provider.realtimeLimitZero":
    "Linux ارائه دهنده را متوقف کرد زیرا OpenBot دارای محدودیت CPU بلادرنگ 0 است. این محدودیت از سیستم شما می آید. rtkit (`rtkit-daemon`) را نصب و راه‌اندازی کنید، `systemctl --user restart xdg-desktop-portal` را اجرا کنید، سپس OpenBot را مجددا راه‌اندازی کنید. راه‌اندازی مجدد xdg-desktop-portal به تنهایی کمکی نمی‌کند در حالی که rtkit وجود ندارد.",
  "error.provider.cpuUnsupported":
    "پردازنده این رایانه نمی‌تواند این ارائه دهنده را اجرا کند. از ارائه دهنده دیگری استفاده کنید.",
  "error.provider.largeMemoryPages":
    "این ارائه دهنده نمی‌تواند روی این هسته Linux اجرا شود، زیرا هسته از صفحات حافظه بزرگتر از 4 کیلو بایت استفاده می کند، مانند Raspberry Pi 5 یا Asahi Linux. از هسته ای با صفحات 4 کیلوبایتی یا ارائه دهنده دیگری استفاده کنید.",
  "error.provider.ipv6Missing":
    "این ارائه دهنده به IPv6 نیاز دارد و IPv6 در این رایانه خاموش است. IPv6 را روشن کنید، سپس دوباره امتحان کنید. در WSL، ipv6.disable=1 را از wslconfig. حذف کنید و wsl --shutdown را اجرا کنید.",
  "error.provider.windowsBlocked":
    "تنظیمات امنیتی Windows، مانند Smart App Control، راه‌اندازی این ارائه دهنده را متوقف کرد. از ارائه دهنده دیگری استفاده کنید.",
  "error.provider.opencodeDatabaseNewer":
    "OpenCode نتوانست پایگاه داده خود را باز کند زیرا نسخه جدیدتر OpenCode آن را تغییر داده است. OpenCode را به نسخه 2 یا جدیدتر به‌روز کنید، سپس دوباره امتحان کنید.",
  "error.provider.grokDefaultModelNotAllowed":
    "Grok شروع نشد زیرا تنظیمات allow_models در پیکربندی آن شامل مدل پیش‌فرض آن نمی‌شود. مدل پیش‌فرض را به allow_models اضافه کنید، یا allow_models را حذف کنید، سپس دوباره امتحان کنید.",
  "error.provider.opencodeNoAnswer":
    "مدل OpenCode بدون پاسخ به چرخش پایان داد. دوباره امتحان کنید یا مدل دیگری را انتخاب کنید.",
  "error.provider.opencodeReasoningWithoutAnswer":
    "مدل OpenCode پس از استدلال خود به چرخش پایان داد، بدون پاسخ. دوباره امتحان کنید یا مدل دیگری را انتخاب کنید.",
  "error.provider.opencodeToolCallsAsText":
    "مدل OpenCode اقدامات خود را به صورت متن نوشت و انجام نداد. دوباره امتحان کنید یا مدل دیگری را انتخاب کنید.",
  "error.provider.acpNoAnswer":
    "{provider} نوبت را بدون پاسخ به پایان رساند. دوباره پیام را ارسال کنید یا یک چت جدید شروع کنید.",
  "error.provider.teammateResultsNoAnswer":
    "{provider} نتایج را از هم تیمی‌های خود دریافت کرد، سپس نوبت را بدون پاسخ به پایان رساند. از عامل بخواهید ادامه دهد.",
  "error.provider.noAnswerAfterSteps":
    "{provider} مراحلی را انجام داد، سپس نوبت را بدون پاسخ به پایان رساند. قبل از ارسال مجدد همان درخواست، از عامل بپرسید که چه کاری انجام داده است.",
  "error.provider.stepsWithoutAnswer":
    "{provider} مراحلی را انجام داد اما جواب نداد. قبل از اینکه دوباره امتحان کنید، از عامل بپرسید که چه کار کرده است.",
  "error.provider.acpRefusedNoReason": "{provider} بدون پاسخ متوقف شد. دوباره پیام را ارسال کنید.",
  "error.provider.channelNoAnswer":
    "{provider} نوبت را بدون پاسخ به پایان رساند. در کانال، روی Continue کلیک کنید تا کار دوباره اجرا شود، یا دوباره اختصاص دهید تا آن را به عضو دیگری بدهید.",
  "error.provider.acpProcessStopped": "{provider} قبل از اینکه جواب دهد متوقف شد. دوباره پیام را ارسال کنید.",
  "error.provider.acpProcessStoppedWithOutput":
    "{provider} قبل از اینکه جواب دهد متوقف شد. دوباره پیام را ارسال کنید. نوشت: {detail}",
  "error.provider.lowMemoryStopped":
    "{provider} زمانی که حافظه این سرور کم بود متوقف شد. بگذارید عامل‌ها کمتری همزمان کار کنند، سپس دوباره پیام را ارسال کنید.",
  "error.provider.lowMemoryStoppedHosted":
    "{provider} زمانی که حافظه این سرور کم بود متوقف شد. بگذارید عامل‌ها کمتری همزمان کار کنند، سپس دوباره پیام را ارسال کنید. یک طرح بزرگتر به سرور حافظه بیشتری می دهد.",
  "error.provider.chatgptPageFailed": "OpenBot نتوانست صفحه اتصال ChatGPT را باز کند.",
  "error.provider.noneReady": "هیچ ارائه دهنده ای آماده نیست.",
  "error.provider.claudeTurnActive": "قبل از بازخوانی متن آن، منتظر چرخش فعال Claude باشید.",
  "error.provider.codexLoginRequired": "Codex به ورود اشتراک ChatGPT نیاز دارد. `codex login` را اجرا کنید.",
  "error.provider.cliUpdateFailed": "OpenBot نتوانست {provider} CLI را به‌روز کند. {reason}",
  "error.provider.tryAgain": "دوباره امتحان کنید.",
  "error.provider.noAgentProcess": "{provider} هیچ فرآیندی برای این عامل در حال اجرا ندارد.",
  "error.provider.stoppedBeforeAgentProcess": "{provider} قبل از شروع فرآیند عامل متوقف شد.",
  "error.provider.archiveUnreadable": "بایگانی زمان اجرا قابل خواندن نیست یا از فرمت پشتیبانی نشده استفاده می کند.",
  "error.provider.antigravityMissing": "Gemini دانلود نمی‌شود. برای ادامه آن را در OpenBot دانلود کنید.",
  "error.provider.antigravityNotStarted": "سرور Gemini پیدا شد، اما نسخه آن قابل خواندن نیست.",
  "error.provider.antigravityOverrideInvalid":
    "سرور Gemini در OPENBOT_ANTIGRAVITY_PATH وجود ندارد یا قابل اجرا نیست. مسیر را اصلاح کنید یا متغیر را حذف کنید، سپس OpenBot را مجددا راه‌اندازی کنید.",
  "error.provider.antigravityVersionUnreadable": "خواندن نسخه سرور Gemini امکان پذیر نیست.",
  "error.provider.antigravitySignIn": "برای استفاده از Gemini با Google وارد شوید.",
  "error.provider.antigravityModelAtCapacity":
    "Google اکنون ظرفیت رایگانی برای این مدل Gemini ندارد. سهمیه طرح شما علت نیست. چند دقیقه دیگر دوباره امتحان کنید یا مدل دیگری را انتخاب کنید. \n {detail}",
  "error.provider.antigravityRateLimited":
    "Gemini درخواست را رد کرد زیرا به محدودیت نرخ یا سهمیه طرح رسیده است. چند دقیقه صبر کنید یا مدل دیگری را انتخاب کنید، سپس دوباره امتحان کنید. \n {detail}",
  "error.provider.antigravityQuotaReached":
    "Google می گوید به محدودیت استفاده از Gemini رسیده است. محدودیت می تواند برای یک مدل باشد، بنابراین صفحه استفاده از طرح شما می تواند تعداد بیشتری را در سمت چپ نشان دهد. مدل Gemini دیگری را انتخاب کنید یا منتظر تنظیم مجدد باشید. \n {detail}",
  "error.provider.antigravityQuotaLocked":
    "Google گروهی از مدل‌ها را تا زمانی که محدودیت بازنشانی شود متوقف کرد. مدل دیگری از Gemini می تواند همین محدودیت را داشته باشد. منتظر تنظیم مجدد باشید یا مدلی را از ارائه دهنده دیگری انتخاب کنید. \n {detail}",
  "error.provider.antigravityModelUnavailable":
    "Gemini اکنون نمی‌تواند از این مدل استفاده کند. مدل دیگری را انتخاب کنید، سپس دوباره امتحان کنید. \n {detail}",
  "error.provider.antigravityServiceFailure":
    "سرویس Gemini Google درخواست را تکمیل نکرد. چند دقیقه دیگر دوباره امتحان کنید. \n {detail}",
  "error.provider.antigravitySignInRefused":
    "Google ورود به سیستم Gemini را برای این درخواست نپذیرفت. دوباره پیام خود را ارسال کنید اگر خطا ادامه داشت، Gemini را دوباره در تنظیمات وصل کنید. \n {detail}",
  "error.provider.antigravityToolFormatRefused":
    "Gemini نمی‌تواند قالب ورودی ابزار را از یکی از برنامه‌های شما بخواند، بنابراین این عامل پاسخ نداد. در Marketplace، Apps، هر بار یک برنامه را خاموش کنید و دوباره پیام خود را ارسال کنید، یا مدلی را از ارائه دهنده دیگری انتخاب کنید.",
  "error.provider.antigravityRequestRejected":
    "Gemini این درخواست را رد کرد. مدل دیگری را انتخاب کنید، سپس دوباره پیام خود را ارسال کنید. اگر دوباره شکست خورد، یک چت جدید را شروع کنید. \n {detail}",
  "error.provider.antigravityNetwork":
    "Gemini اتصال خود را به Google قطع کرد. دوباره پیام خود را ارسال کنید ( {cause} )",
  "error.provider.antigravitySessionRejected":
    "Gemini این درخواست را رد کرد و دلیل آن را اعلام نکرد. یک مورد در تاریخچه چت می تواند باعث این مشکل شود، مانند تصویری که عامل باز کرده است. OpenBot یک جلسه جدید Gemini را با سابقه چت آغاز کرد. دوباره امتحان کنید. اگر خطا ادامه داشت، مدل دیگری را انتخاب کنید.",
  "error.provider.antigravityHistoryUnreadable":
    "Gemini نتوانست تاریخچه ذخیره شده این گپ را بخواند. OpenBot یک جلسه جدید Gemini را با سابقه چت آغاز کرد. دوباره پیام خود را ارسال کنید",
  "error.provider.acpTurnStuck":
    "{provider} به نوبت قبلی خود پایان نداد، بنابراین این پیام را نپذیرفت. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره پیام خود را ارسال کنید",
  "error.provider.antigravityLicenseRefused":
    "Google می گوید که حساب شما مجوز استفاده از این مدل را ندارد. مدل دیگری را انتخاب کنید، سپس دوباره پیام خود را ارسال کنید. \n {detail}",
  "error.provider.antigravityLocationUnsupported":
    "Google اجازه نمی‌دهد Gemini از محل شبکه رایانه ای که این عامل را اجرا می کند کار کند. از Gemini در رایانه دیگری استفاده کنید یا ارائه دهنده دیگری را برای این عامل انتخاب کنید. \n {detail}",
  "error.provider.antigravityTurnStopped":
    "Gemini به دلیل یک خطا متوقف شد. دوباره پیام خود را ارسال کنید اگر دوباره متوقف شد، مدل یا ارائه دهنده دیگری را انتخاب کنید.",
  "error.provider.antigravityConnectionLost": "Gemini اتصال به عامل خود را قطع کرد و متوقف شد. برای ادامه پیام دهید.",
  "error.provider.grokServiceFailure":
    "سرویس Grok مشغول است یا دارای خطا است. چند دقیقه دیگر دوباره امتحان کنید یا مدل دیگری را انتخاب کنید.",
  "error.provider.grokConnectionFailed":
    "Grok نمی‌تواند به سرویس خود متصل شود. اتصال اینترنت خود را بررسی کنید، سپس دوباره پیام را ارسال کنید.",
  "error.provider.grokRefused":
    "مدل Grok این درخواست را رد کرد. درخواست را تغییر دهید یا مدل دیگری را برای این عامل انتخاب کنید، سپس دوباره امتحان کنید. \n {detail}",
  "error.provider.antigravityRemoteWindowsSignIn":
    "در یک میزبان Windows، Gemini صفحه Google را در خود میزبان باز می کند. Gemini را روی کامپیوتر میزبان وصل کنید.",
  "error.provider.cursorArchivePath": "بایگانی Cursor دارای یک فایل غیرمنتظره است.",
  "error.provider.cursorChecksum": "عدم تطابق جمع کنترلی زمان اجرا Cursor.",
  "error.provider.cursorReleaseShape": "نسخه Cursor شکل غیرمنتظره ای دارد.",
  "error.provider.cursorMissing": "Cursor دانلود نمی‌شود. برای ادامه آن را در OpenBot دانلود کنید.",
  "error.provider.cursorNotStarted": "عامل Cursor پیدا شد، اما نسخه آن قابل خواندن نیست.",
  "error.provider.cursorVersionUnreadable": "خواندن نسخه عامل Cursor امکان پذیر نیست.",
  "error.provider.cursorSignIn": "با Cursor وارد شوید یا CURSOR_API_KEY را برای استفاده از Cursor تنظیم کنید.",
  "error.provider.cursorSignInUnusable":
    "Cursor نتوانست با ورود شما به سرور خود وصل شود. اتصال اینترنت خود را بررسی کنید، سپس دوباره وارد Cursor شوید.",
  "error.provider.copilotAccountRefused":
    "GitHub اجازه نمی‌دهد این حساب از Copilot CLI استفاده کند. ورود مجدد به سیستم کمکی نمی‌کند. از سرپرست سازمان GitHub خود بخواهید خط مشی Copilot CLI را روشن کند یا طرح Copilot شما را بررسی کند.",
  "error.provider.cursorNoModels":
    "Cursor لیست مدل‌های خود را ارسال نکرده است. برای ورود مجدد به Cursor گزینه Connect را انتخاب کنید. اگر این پیام باقی ماند، بررسی کنید که طرح Cursor شما شامل مدل‌هایی باشد.",
  "error.provider.geminiNoModels":
    "Gemini لیست مدل‌های خود را ارسال نکرده است. برای ورود مجدد با Google گزینه Connect را انتخاب کنید. اگر این پیام باقی ماند، بررسی کنید که حساب Google شما بتواند از Gemini استفاده کند.",
  "error.provider.clineArchivePath": "بایگانی Cline یک مسیر غیرمنتظره دارد.",
  "error.provider.clinePackageMismatch": "بسته Cline با کاتالوگ زمان اجرا مطابقت ندارد.",
  "error.provider.clineChecksum": "عدم تطابق جمع کنترلی زمان اجرا Cline.",
  "error.provider.clineLicenseChecksum": "عدم تطابق مجموع بررسی مجوز Cline.",
  "error.provider.clineMissing": "Cline دانلود نمی‌شود. برای ادامه آن را در OpenBot دانلود کنید.",
  "error.provider.clineOutdated": "Cline CLI {version} خیلی قدیمی است. OpenBot به نسخه 3.0.68 یا جدیدتر نیاز دارد.",
  "error.provider.clineNotStarted": "Cline نتوانست شروع کند. `cline --version` را در ترمینال اجرا کنید.",
  "error.provider.clineVersionUnreadable": "قادر به خواندن نسخه Cline CLI نیست.",
  "error.provider.clineSignIn": "با Cline وارد شوید یا CLINE_API_KEY را برای استفاده از Cline تنظیم کنید.",
  "error.provider.kimiArchivePath": "بایگانی Kimi مسیر غیرمنتظره ای دارد.",
  "error.provider.kimiChecksum": "عدم تطابق جمع کنترلی زمان اجرا Kimi.",
  "error.provider.kimiLicenseChecksum": "عدم تطابق جمع کنترل مجوز Kimi.",
  "error.provider.kimiMissing": "Kimi دانلود نمی‌شود. برای ادامه آن را در OpenBot دانلود کنید.",
  "error.provider.kimiOutdated": "Kimi CLI {version} خیلی قدیمی است. OpenBot به 1.52.0 یا جدیدتر نیاز دارد.",
  "error.provider.kimiNotStarted": 'Kimi نمی‌تواند راه‌اندازی شود. "kimi --version" را در یک ترمینال اجرا کنید.',
  "error.provider.kimiVersionUnreadable": "قادر به خواندن نسخه Kimi CLI نیست.",
  "error.provider.kimiSignIn": "برای استفاده از کیمی با Kimi Code وارد شوید.",
  "error.provider.kimiAccessDenied":
    "Kimi دسترسی را رد کرد (HTTP 403). بررسی کنید که آیا طرح شما شامل کد Kimi و مدل انتخاب شده است یا خیر.",
  "error.provider.kimiRejectedRequest":
    "Kimi درخواست را رد کرد (HTTP {status}). قبل از اینکه دوباره امتحان کنید، مدل، فایل‌ها و برنامه‌های متصل را بررسی کنید.",
  "error.provider.devinSignIn": "برای استفاده از Devin با Devin وارد شوید.",
  "error.provider.copilotSignIn":
    "با GitHub وارد شوید یا COPILOT_GITHUB_TOKEN را برای استفاده از GitHub Copilot تنظیم کنید.",
  "error.provider.mistralSignIn": "با Mistral وارد شوید یا MISTRAL_API_KEY را برای استفاده از Mistral تنظیم کنید.",
  "error.provider.hermesMissing": "Hermes Agent نصب نشده است. آن را نصب کنید، سپس دوباره امتحان کنید.",
  "error.provider.hermesNotStarted":
    'عامل Hermes نمی‌تواند راه‌اندازی شود. "hermes --version" را در یک ترمینال اجرا کنید.',
  "error.provider.hermesVersionUnreadable": "قادر به خواندن نسخه Hermes Agent نیست.",
  "error.provider.hermesSignIn":
    "برای استفاده از Hermes با Nous Portal وارد شوید، یا «hermes setup» را در ترمینال اجرا کنید.",
  "error.provider.hermesImageRejected":
    "مدل نمی‌تواند از تصویری در این چت استفاده کند. یک تصویر کوچکتر ارسال کنید یا از فایل دیگری استفاده کنید.",
  "error.provider.hermesRequestInvalid":
    "مدل فرمت درخواست Hermes را رد کرد. یک چت جدید شروع کنید یا مدل دیگری را انتخاب کنید.",
  "error.provider.hermesTurnFailed":
    "Hermes نتوانست این نوبت را تمام کند. اگر پاسخ آن دلیل می آورد، همان کاری را که می گوید انجام دهید. اگر نه، سرور MCP این عامل ممکن است در دسترس نباشد: آن را در Marketplace، Apps بررسی کنید، سپس دوباره پیام خود را ارسال کنید.",
  "error.provider.hermesProviderFailed":
    "Hermes نتوانست این نوبت را تمام کند زیرا ارائه دهنده مدل آن خطایی را برگردانده است. آنچه را که پیام ارائه دهنده زیر می گوید انجام دهید، یا مدل دیگری را برای این عامل انتخاب کنید، سپس دوباره پیام خود را ارسال کنید. \n {detail}",
  "error.provider.hermesRefused":
    "Hermes این پیام را قبل از شروع رد کرد. دوباره بفرست اگر Hermes هر پیامی را رد کرد، OpenBot را در رایانه ای که این عامل را اجرا می کند، راه‌اندازی مجدد کنید.",
  "error.provider.hermesConnectionLost":
    "Hermes در طول این پیام اتصال خود را قطع کرد، بنابراین نمی داند که آیا کار به پایان رسیده است یا خیر. قبل از ارسال مجدد پیام، بررسی کنید که عامل چه کاری انجام داده است.",
  "error.provider.hermesModelSwitchFailed":
    "Hermes نمی‌تواند به آن مدل تغییر کند. نام مدل و ارائه دهنده را در پیام خود بررسی کنید یا مدلی را برای این عامل در انتخابگر مدل انتخاب کنید.",
  "error.provider.copilotThinkingRejected":
    "GitHub Copilot نمی توانست از این مدل استفاده کند: مدل تنظیمات تفکر خود را قبول نکرد. مدل دیگری را برای این عامل انتخاب کنید، سپس دوباره پیام خود را ارسال کنید.",
  "error.provider.copilotAnswerIncomplete":
    "مدل قبل از کامل شدن پاسخ متوقف شد. دوباره پیام خود را ارسال کنید یا مدل دیگری را برای این عامل انتخاب کنید.",
  "error.provider.usageLimitReached": "حساب به حد مجاز استفاده خود رسیده است.",
  "error.provider.claudeContextFull":
    "این گپ برای Claude خیلی طولانی شد. OpenBot یک جلسه کد Claude جدید را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.codexContextFull":
    "این گپ برای {provider} خیلی طولانی شد. OpenBot یک جلسه جدید {provider} را با سابقه چت اخیر آغاز کرد. دوباره پیام خود را ارسال کنید اگر این پیام برگشت، تنظیمات عامل را باز کنید و یک چت جدید شروع کنید.",
  "error.provider.codexContextRestarted":
    "این گپ برای {provider} خیلی طولانی شد. OpenBot یک جلسه {provider} جدید با سابقه چت اخیر شروع کرد و دوباره پیام شما را ارسال کرد.",
  "error.provider.claudeApiKeyNoCredit":
    "موجودی اعتبار کلید Anthropic API بسیار کم است. طرح Claude برای درخواست‌ها با کلید API هزینه ای پرداخت نمی‌کند. اعتبار را در کنسول Anthropic اضافه کنید یا در تنظیمات به Claude وارد شوید و حساب Claude را در منوی مدل عامل انتخاب کنید.",
  "error.provider.claudeAccountNoCredit":
    "موجودی اعتبار حساب Claude شما بسیار کم است. برخی از درخواست‌ها، مانند حالت سریع، زمانی که برنامه Claude شما باقی مانده است، از اعتبار استفاده استفاده می‌کنند. اعتبار استفاده را در حساب Claude خود اضافه کنید یا مدل دیگری را در منوی مدل عامل انتخاب کنید.",
  "error.provider.claudeExternalApiKeyRefused":
    "کد Claude به جای طرح Claude شما از یک کلید Anthropic API استفاده می کند که معتبر نیست. کلید را از تنظیمات کد Claude یا متغیرهای محیطی بردارید، سپس OpenBot را مجددا راه‌اندازی کنید.",
  "error.provider.claudeCustomEndpointBilling":
    "کد Claude درخواست‌ها را به {host} ارسال می‌کند، نه به Anthropic: تنظیمات کد Claude یا متغیرهای محیطی این آدرس API را تنظیم می‌کنند. {host} درخواست را به دلیل موجودی حساب رد کرد، نه به دلیل طرح Claude شما. وجوهی را به حساب {host} خود اضافه کنید یا مدل دیگری را در منوی مدل عامل انتخاب کنید. \n {detail}",
  "error.provider.claudeServiceBlocked":
    "سرویس Claude این درخواست را مسدود کرد. این معمولاً یک مشکل کوتاه در سمت Claude است، نه مشکلی با حساب شما. چند دقیقه دیگر دوباره پیام را ارسال کنید.",
  "error.provider.foreignReasoning":
    "{provider} استدلال قبلی در این چت را نپذیرفت، زیرا حساب دیگری یا کلید API آن را دریافت کرده است. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.blankHistoryText":
    "مدل این چت را نپذیرفت، زیرا تاریخچه ذخیره شده آن دارای یک پیام خالی است. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.codexHistoryItemMissing":
    "Codex نمی‌تواند این گپ را ادامه دهد، زیرا یک مورد در تاریخچه ذخیره شده آن وجود ندارد. OpenBot یک جلسه جدید Codex را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.codexRequestRefused":
    "{provider} درخواست این چت را رد کرد و دلیل آن را اعلام نکرد. این می تواند در یک چت طولانی با بسیاری از تصاویر رخ دهد. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.codexSafetyBlocked":
    "{provider} این پیام را به دلیل قوانین ایمنی آن مسدود کرد: {reason} عامل اکنون این پیام را نمی بیند، بنابراین پیام‌های بعدی شما را متوقف نمی‌کند. درخواست خود را دوباره با کلمات مختلف ارسال کنید.",
  "error.provider.codexSafetyBlockedKept":
    "{provider} این پیام را به دلیل قوانین ایمنی خود مسدود کرد: {reason} اگر {provider} پیام‌های بعدی شما را نیز مسدود کرد، یک چت جدید را شروع کنید.",
  "error.provider.claudeSafetyBlocked":
    "{provider} این پیام را به دلیل قوانین ایمنی آن مسدود کرده است. عامل اکنون این پیام را نمی بیند، بنابراین پیام‌های بعدی شما را متوقف نمی‌کند. درخواست خود را دوباره با کلمات مختلف ارسال کنید.",
  "error.provider.claudeSafetyBlockedKept":
    "{provider} این پیام را به دلیل قوانین ایمنی آن مسدود کرده است. اگر {provider} پیام‌های بعدی شما را نیز مسدود می‌کند، یک چت جدید شروع کنید.",
  "error.provider.codexAudioRefused":
    "این مدل نمی‌تواند به صدا گوش دهد، بنابراین صدا را در این چت قبول نکرد. OpenBot یک جلسه جدید Codex را با سابقه چت آغاز کرد. برای ادامه دوباره درخواست خود را ارسال کنید و از عامل بخواهید بدون صدا کار کند. برای بررسی صدا، مدلی را انتخاب کنید که بتواند در منوی مدل عامل به صدا گوش دهد.",
  "error.provider.codexAudioUnreadable":
    "مدل نمی‌تواند صدا را در این چت بخواند. OpenBot یک جلسه جدید Codex را با سابقه چت آغاز کرد. دوباره امتحان کنید. اگر فایل صوتی ارسال کردید، فایل دیگری را ارسال کنید.",
  "error.provider.codexAccountSettingsUnreadable":
    "Codex نتوانست تنظیمات حساب ChatGPT شما را بارگیری کند، بنابراین عامل متوقف شد. دوباره امتحان کنید. اگر دوباره متوقف شد، Reconnect for ChatGPT را در تنظیمات سرور → ارائه دهندگان انتخاب کنید.",
  "error.provider.imageTooSmall":
    "مدل در این چت تصویری را قبول نکرد زیرا تصویر بسیار کوچک است. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.imageTooLarge":
    "مدل در این چت تصویری را قبول نکرد زیرا تصویر بسیار بزرگ است. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.imageCountLimit":
    "مدل این چت را قبول نکرد زیرا چت تصاویر بسیار زیادی دارد. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.imageCountLimitRepeated":
    "مدل دوباره این چت را قبول نکرد: تصاویر بسیار زیادی دارد. یک کار بیشتر از آنچه این مدل می پذیرد تصاویر را باز می کند، بنابراین یک جلسه جدید کمکی نمی‌کند. گپ جدید را انتخاب کنید و از عامل بخواهید در هر مرحله تصاویر کمتری را باز کند یا مدلی را انتخاب کنید که تصاویر بیشتری را بپذیرد.",
  "error.provider.imageUnreadable":
    "مدل نمی‌تواند تصویری را در این چت بخواند. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره امتحان کنید. اگر تصویری ارسال کردید، عکس دیگری ارسال کنید.",
  "error.provider.requestTooLarge":
    "این گپ برای ارسال به مدل خیلی بزرگ شد. تصاویر در چت اغلب باعث این امر می شوند. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.opencodeSessionRejected":
    "OpenCode این درخواست را رد کرد و دلیل آن را بیان نکرد. این می تواند در یک چت طولانی یا پس از تغییر مدل رخ دهد. OpenBot یک جلسه جدید OpenCode را با سابقه چت آغاز کرد. دوباره امتحان کنید. اگر خطا ادامه داشت، مدل دیگری یا تلاش کمتری را انتخاب کنید.",
  "error.provider.opencodeInputRefused":
    "این مدل محتوای این چت را رد کرد و دلیل آن را اعلام نکرد. یک فایل در چت، مانند یک PDF یا یک تصویر، می تواند باعث این مشکل شود. OpenBot یک جلسه جدید OpenCode را با سابقه چت آغاز کرد. پیام خود را دوباره بدون فایل ارسال کنید یا مدل دیگری را انتخاب کنید.",
  "error.provider.opencodeCompactionFailed":
    "مدل نتوانست این گپ طولانی را خلاصه کند تا در پنجره زمینه خود جا باز کند. OpenBot یک جلسه جدید OpenCode را با سابقه چت آغاز کرد. دوباره امتحان کنید. اگر خطا ادامه داشت، مدل قوی‌تری را انتخاب کنید.",
  "error.provider.museMcpStartupFault":
    "Muse نتوانست سرور MCP را راه‌اندازی کند و MCP را در این جلسه مسدود کرد. OpenBot یک جلسه جدید Muse را با سابقه چت آغاز کرد. دوباره امتحان کنید. اگر خطا ادامه داشت، استفاده از رایانه یا سرور ناموفق MCP را برای این عامل خاموش کنید.",
  "error.provider.claudeSessionMissing":
    "کد Claude نتوانست جلسه ذخیره شده این گپ را پیدا کند. OpenBot یک جلسه کد Claude جدید را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.claudeMcpHistoryRefused":
    "مدل نمی‌تواند تماس ابزار قبلی را در این چت بخواند. OpenBot یک جلسه کد Claude جدید را با سابقه چت آغاز کرد. دوباره امتحان کنید. اگر خطا ادامه داشت، مدل دیگری را انتخاب کنید.",
  "error.provider.opencodeSessionMissing":
    "OpenCode نتوانست جلسه ذخیره شده این گپ را پیدا کند. OpenBot یک جلسه جدید OpenCode را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.sessionTurnLimit":
    "سرویس مدل فقط به تعداد معینی از نوبت در یک جلسه اجازه می دهد و این چت به آن رسید. OpenBot یک جلسه جدید {provider} را با سابقه چت آغاز کرد. دوباره امتحان کنید.",
  "error.provider.grokSignIn": "`grok login` را اجرا کنید یا XAI_API_KEY را برای استفاده از Grok تنظیم کنید.",
  "error.provider.acpSignInNoStart":
    "ارائه‌دهنده شروع نشد، بنابراین ورود به سیستم شروع نشد. دوباره امتحان کنید یا OpenBot را مجددا راه‌اندازی کنید.",
  "error.provider.acpSignInTimedOut": "زمان ورود به سیستم تمام شد.",
  "error.provider.acpSignInStopped": "ورود به سیستم قبل از کامل شدن متوقف شد.",
  "error.provider.geminiNoBrowserUseCode":
    "این رایانه هیچ مرورگری برای ورود به سیستم Google ندارد. ورود با کد را انتخاب کنید، پیوند را در هر دستگاهی باز کنید، سپس کد را جایگذاری کنید.",
  "error.provider.geminiOtherDeviceUseCode":
    "Gemini می تواند صفحه ورود به سیستم خود را فقط در رایانه ای که آن را اجرا می کند نشان دهد. ورود با کد را انتخاب کنید، پیوند را در هر دستگاهی باز کنید، سپس کد را جایگذاری کنید.",
  "error.provider.geminiOtherDeviceAccount":
    "Gemini می تواند صفحه ورود به سیستم خود را فقط در رایانه ای که آن را اجرا می کند نشان دهد. افزودن حساب با کد را انتخاب کنید، پیوند را در هر دستگاهی باز کنید، سپس کد را جایگذاری کنید.",
  "error.provider.geminiBrowserUnavailable":
    "Gemini نتوانست صفحه ورود به سیستم را باز کند. یک مرورگر و xdg-utils نصب کنید، سپس از یک جلسه دسکتاپ در این میزبان متصل شوید. سروری که دسکتاپ ندارد نمی‌تواند این ورود را تکمیل کند.",
  "error.provider.geminiBrowserOpenFailed":
    "Gemini نتوانست صفحه ورود به سیستم را در مرورگر شما باز کند. مرورگر پیش‌فرض خود را بررسی کنید، سپس دوباره متصل شوید.",
  "error.provider.acpSignInFailed": "ورود به سیستم کامل نشد.",
  "error.provider.acpSignInFailedReason": "ورود به سیستم کامل نشد: {reason}",
  "error.provider.acpSignInNetwork":
    "ورود به سیستم نمی‌تواند به سرور ارائه دهنده برسد. اتصال شبکه و تنظیمات DNS رایانه‌ای که OpenBot را اجرا می‌کند بررسی کنید، سپس دوباره امتحان کنید.",
  "error.provider.acpSignOutFailed": "خروج از سیستم کامل نشد.",
  "error.provider.acpSignOutFailedReason": "خروج از سیستم کامل نشد: {reason}",
  "error.provider.acpSignInMethodMissing":
    "این ارائه دهنده این ورود به سیستم را در این رایانه ارائه نمی‌دهد. ارائه دهنده را به‌روز کنید، سپس دوباره امتحان کنید.",
  "error.provider.httpsSignInLinkOnly": "فقط پیوندهای ورود به سیستم HTTPS می توانند در مرورگر باز شوند.",
  "error.provider.geminiKeyRefused":
    "Gemini کلید ذخیره شده API را رد کرد. کلید را در تنظیمات جایگزین یا بردارید، سپس دوباره وصل شوید.",
  "error.provider.geminiKeyRateLimited":
    "Gemini این درخواست را رد کرد زیرا کلید ذخیره شده Gemini API شما به حد مجاز نرخ یا سهمیه آن رسیده است. کلید به جای طرح Google شما استفاده می شود. چند دقیقه صبر کنید یا مدل دیگری را انتخاب کنید، سپس دوباره امتحان کنید. برای استفاده از طرح Google خود، کلید را در تنظیمات بردارید. \n {detail}",
  "error.provider.geminiKeyQuotaZero":
    "کلید ذخیره شده Gemini API شما هیچ سهمیه ای برای این مدل ندارد. کلید به جای طرح Google شما استفاده می شود. مدل دیگری را انتخاب کنید یا کلید را در تنظیمات برای استفاده از طرح Google خود بردارید. \n {detail}",
  "error.provider.geminiAccountSettingsUnreadable":
    "Gemini نمی‌تواند فایل تنظیمات این حساب را باز کند، بنابراین نمی‌تواند وارد شود. این حساب را حذف کرده و دوباره اضافه کنید.",
  "error.provider.geminiSettingsUnreadable":
    "Gemini نمی‌تواند فایل تنظیمات خود را در این رایانه باز کند، بنابراین نمی‌تواند وارد سیستم شود. از سایر برنامه‌هایی که از Gemini استفاده می‌کنند خارج شوید، سپس خارج شده و OpenBot را دوباره باز کنید.",
  "error.provider.geminiVerificationRequired":
    "قبل از اینکه Gemini بتواند پاسخ دهد، Google باید حساب شما را تأیید کند. حساب Google خود را در یک مرورگر تأیید کنید، سپس دوباره پیام خود را ارسال کنید.",
  "error.provider.keyProviderRefused":
    "{provider} کلید ذخیره شده API را رد کرد. کلید را در تنظیمات جایگزین یا حذف کنید، سپس دوباره امتحان کنید.",
  "error.provider.keyProviderNoBalance":
    "حساب {provider} کلید ذخیره شده API موجودی ندارد. اعتبار را به حساب اضافه کنید، سپس دوباره امتحان کنید.",
  "error.provider.keyProviderLowCredit":
    "حساب {provider} کلید ذخیره شده API اعتبار کافی برای پاسخ از این مدل را ندارد. اعتبار را به حساب اضافه کنید، یا مدل دیگری را انتخاب کنید، سپس دوباره امتحان کنید.",
  "error.provider.modelServiceRefused":
    "سرویس مدل این درخواست را رد کرد. مدل دیگری را انتخاب کنید یا دسترسی خود را به این مدل در سرویس بررسی کنید.",
  "error.provider.modelServiceRefusedReason":
    "سرویس مدل این درخواست را رد کرد: {reason}. مدل دیگری را انتخاب کنید یا دسترسی خود را به این مدل در سرویس بررسی کنید.",
  "error.provider.messageTooLarge": "OpenBot {provider} را متوقف کرد زیرا پیامی بزرگتر از {limit} مگابایت ارسال کرد.",
  "error.provider.customAgentIdInvalid":
    "شناسه عامل باید حروف کوچک، ارقام یا `-` باشد و نمی‌تواند شناسه یک ارائه‌دهنده داخلی باشد.",
  "error.provider.customAgentEnvInvalid":
    "نام متغیر باید حروف، رقم یا `_` باشد و با یک رقم شروع نشود. از هر نام یک بار، حداکثر 16 نام استفاده کنید.",
  "error.provider.customAgentUsagePromptInvalid": "یک دستور استفاده باید یک خط از حداکثر 256 کاراکتر باشد.",
  "error.provider.customAgentCommandInvalid":
    "دستور باید یک مسیر کامل باشد، مسیری که با ~/ شروع می شود، یا نام دستوری بدون فاصله باشد.",
  "error.provider.customAgentArgsInvalid":
    "یک آرگومان نمی‌تواند شامل یک شکست خط باشد. حداکثر از 32 آرگومان استفاده کنید.",
  "error.provider.customAgentWindowsScript":
    "یک دستور cmd. یا .bat می تواند فقط حروف، اعداد و - _ را بگیرد. , : = @ + / \\ در آرگومان‌های آن.",
  "error.provider.customAgentNotFound": "OpenBot نمی‌تواند {command} را پیدا کند. مسیر کامل دستور را وارد کنید.",
  "error.provider.customAgentCheckTimedOut": "مامور در 20 ثانیه جواب نداد.",
  "error.provider.customAgentCheckStopped": "مامور قبل از اینکه جواب بدهد متوقف شد.",
  "error.provider.customAgentProtocolVersion":
    "عامل از نسخه ACP {version} استفاده می کند. OpenBot از نسخه 1 استفاده می کند.",
  "error.provider.customAgentCheckFailed": "عامل به عنوان یک عامل ACP پاسخ نداد.",
  "error.provider.customAgentRemoveBusy": "قبل از حذف این عامل سفارشی منتظر بمانید تا نوبت و صف فعال تمام شود.",
  "error.provider.customAgentNone": "هیچ عامل سفارشی ذخیره نمی‌شود.",
  "error.provider.customAgentsUnavailable":
    "این سرور نمی‌تواند عوامل سفارشی خود را تغییر دهد. OpenBot را روی آن به‌روز کنید.",
  "error.provider.customAgentMissing": "این عامل سفارشی در حال حاضر ذخیره نشده است. مدل دیگری را انتخاب کنید.",
  "error.provider.customAgentSignIn": "با دستور خود عامل وارد سیستم شوید، سپس دوباره امتحان کنید.",
  "error.provider.customAgentsReadOnly":
    "عوامل سفارشی ذخیره شده توسط نسخه جدیدتر OpenBot نوشته شده است، یا فایل قابل خواندن نیست. OpenBot را به‌روز کنید تا آنها را تغییر دهید.",
  "error.provider.customAgentNoSecureStorage":
    "این رایانه فضای ذخیره‌سازی امنی ندارد، بنابراین مقادیر محیط را نمی‌توان ذخیره کرد. آنها را بردارید و دوباره امتحان کنید.",
  "error.provider.customAgentNotSaved": "این عامل سفارشی ذخیره نشده است. لیست را بازخوانی کنید و دوباره امتحان کنید.",
  "error.provider.customAgentWorkspaceOnly":
    "{reason} . Workspace فقط این را مسدود می کند. دسترسی کامل را امتحان کنید.",
  "error.provider.customAgentModelsNotListed": "{agent} مدل‌های خود را لیست نکرده است. {reason}",
  "error.provider.customAgentTooMany": "شما می توانید حداکثر نمایندگی‌های سفارشی {count} را ذخیره کنید.",
  "error.provider.customAgentEnvValueMissing": "یک مقدار برای {name} وارد کنید.",
  "error.provider.off": "{provider} در OpenBot خاموش است. ابتدا آن را در تنظیمات ارائه دهنده روشن کنید.",
  "error.provider.inUse":
    "یک عامل از {provider} استفاده می کند. قبل از خاموش کردن این ارائه دهنده، مدل آن را تغییر دهید.",
  "error.provider.useBusy": "منتظر بمانید تا بررسی ارائه دهنده یا ورود به سیستم تمام شود، سپس دوباره امتحان کنید.",
  "error.provider.useSettingsReadOnly":
    "تنظیمات ذخیره شده ارائه دهنده قابل خواندن نیست. قبل از تغییر OpenBot آن‌ها را به‌روز کنید.",
  "error.provider.useChangeFailed": "OpenBot نتوانست تنظیمات ارائه دهنده را تغییر دهد.",
  "error.provider.accountsUnsupported": "{provider} فقط می تواند یک حساب داشته باشد.",
  "error.provider.accountPoolUnsupported":
    "{provider} نمی‌تواند عامل‌ها را در بین حساب‌ها به اشتراک بگذارد. حساب هر عامل را انتخاب کنید.",
  "error.provider.accountNeedsConnection": "قبل از اینکه حساب دیگری اضافه کنید، {provider} را وصل کنید.",
  "error.provider.usageResetUnsupported": "{provider} نمی‌تواند محدودیت‌های استفاده را بازنشانی کند.",
  "error.provider.signOutUnsupported": "OpenBot نمی‌تواند ورود به سیستم {provider} را قطع کند.",
  "error.provider.usageResetNotConnected":
    "قبل از اینکه استفاده از آن را بازنشانی کنید، دوباره به این حساب {provider} وارد شوید.",
  "error.provider.accountLimit": "{provider} می تواند حداکثر حساب‌های {limit} را نگه دارد.",
  "error.provider.accountNotFound": "این حساب {provider} در این رایانه نیست. بازخوانی کنید و دوباره امتحان کنید.",
  "error.provider.accountAlreadyAdded": "این حساب {provider} قبلاً متصل است.",
  "error.provider.accountAlreadyAddedFromBrowser":
    "Google با یک حساب {provider} وارد شده است که قبلاً متصل است. Google از حسابی استفاده می کند که به مرورگر وب شما وارد شده است. برای افزودن حساب دیگر، افزودن حساب با کد را انتخاب کنید، سپس حساب را در صفحه Google انتخاب کنید.",
  "error.provider.accountDefault": "اولین حساب {provider} قابل حذف نیست.",
  "error.provider.accountUsesKey":
    "این حساب {provider} از کلید ذخیره شده API استفاده می کند و ورود به سیستم ندارد. کلید را در تنظیمات سرور → ارائه دهندگان تغییر دهید.",
  "error.provider.accountNeedsKey":
    "یک حساب {provider} بعد از اولین حساب از کلید API استفاده می کند. OpenBot را در این دستگاه به‌روزرسانی کنید، سپس دوباره امتحان کنید.",
  "error.provider.accountKeyRefused":
    "{provider} این کلید API را قبول نکرد. کلید را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.provider.accountKeyUnreachable":
    "OpenBot نتوانست برای بررسی کلید API به {provider} برسد. اتصال اینترنت را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.provider.accountKeySignedOut": "{provider} دیگر کلید API این حساب را نمی پذیرد. به حساب یک کلید جدید بدهید.",
  "error.provider.accountInUse": "یک عامل در این حساب در حال کار است. وقتی عامل متوقف شد دوباره امتحان کنید.",
  "error.provider.accountsReadOnly":
    "حساب‌های ارائه دهنده ذخیره شده قابل خواندن نیستند. قبل از تغییر OpenBot آن‌ها را به‌روز کنید.",
  "error.provider.accountSignedOut": "این حساب {provider} از سیستم خارج شده است. دوباره وارد شوید.",
  "error.provider.sessionSettingUnavailable": "این تنظیم در جلسه ارائه دهنده فعلی موجود نیست.",
  "error.provider.sessionSettingInvalid": "این مقدار برای تنظیم موجود نیست.",
  "error.provider.sessionSettingsBusy": "قبل از تغییر تنظیمات جلسه منتظر بمانید تا نوبت فعلی تمام شود.",
  "error.provider.sessionSettingsTimedOut": "جلسه عامل به موقع جواب نداد. دوباره امتحان کنید.",
  "error.provider.piOutdated":
    "Pi {version} خیلی قدیمی است. Pi 1.1.0 یا جدیدتر را برای پشتیبانی از RPC و MCP نصب کنید.",
  "error.provider.nativeMissing": "{provider} CLI نصب نشده است. آن را در تنظیمات دانلود کنید.",
  "error.provider.nativeNotStarted":
    "OpenBot {provider} را که نصب کردید پیدا کرد، اما شروع نشد. {provider} خود را به‌روزرسانی یا دوباره نصب کنید، سپس دوباره امتحان کنید.",
  "error.provider.nativeManagedNotStarted":
    "{provider} در رایانه ای که این سرور را اجرا می کند شروع نشده است. OpenBot را روی آن کامپیوتر ریستارت کنید. اگر باز هم شروع نشد، Help > Report a problem را انتخاب کنید.",
  "error.provider.nativeVersionUnreadable": "نسخه {provider} CLI قابل خواندن نیست.",
  "error.provider.piSessionBusy": "منتظر بمانید تا چرخش فعلی Pi تمام شود.",
  "error.provider.acpSessionBusy": "{provider} هنوز یک چرخش متوقف شده را تمام می کند. یک لحظه دیگر دوباره امتحان کنید.",
  "error.provider.acpSettingsConflict":
    "{provider} این چت را تغییر داد در حالی که OpenBot تنظیمات آن را اعمال کرد. دوباره امتحان کنید.",
  "error.provider.acpSessionStale":
    "{provider} نتوانست آخرین نسخه این چت را بارگیری کند. دوباره پیام خود را ارسال کنید",
  "error.provider.acpModelNotOffered":
    "{provider} اکنون {model} را ارائه نمی‌دهد. مدل دیگری را برای این عامل انتخاب کنید، سپس دوباره امتحان کنید.",
  "error.provider.piStopped": "پی در حال اجرا نیست. Pi را وصل کنید و دوباره امتحان کنید.",
  "error.provider.piStartTimeout":
    "شروع {provider} خیلی طول کشید. {provider} را مجددا راه‌اندازی کنید تا دوباره امتحان کنید.",
  "error.provider.piSessionMissing": "فایل جلسه Pi در این رایانه در دسترس نیست.",
  "error.provider.piResumeCancelled": "پی رزومه جلسه را لغو کرد. دوباره امتحان کنید.",
  "error.provider.piSessionIdentity": "پی یک جلسه متفاوت را برگرداند. جلسه ذخیره شده جایگزین نشد.",
  "error.provider.piExtensionFailed":
    "Pi متوقف شد زیرا نتوانست یک برنامه افزودنی را بارگیری کند. این برنامه افزودنی را حذف یا به‌روزرسانی کنید، سپس دوباره امتحان کنید. {detail}",
  "error.provider.piThreadStopped":
    "پی قبل از اینکه این پیچ را تمام کند به‌طور غیرمنتظره ای متوقف شد. برای ادامه پیام دهید.",
  "error.provider.piModelInvalid": "مدل Pi را انتخاب کنید که شامل ارائه دهنده آن است.",
  "error.provider.piToolInvalid": "ابزار یک نتیجه نامعتبر برگرداند.",
  "error.provider.piSignIn": "از /login در Pi در رایانه میزبان استفاده کنید. وقتی ورود به سیستم کامل شد، Pi را ببندید.",
  "error.provider.museBusy": "جلسه Muse شلوغ است.",
  "error.provider.museStopped": "مشتری Muse در حال اجرا نیست.",
  "error.provider.museUnexpectedProvider": "Muse یک ارائه دهنده مدل غیرمنتظره را برگرداند.",
  "error.provider.museNoActiveTurn": "میوز هیچ چرخشی فعال برای هدایت ندارد.",
  "error.provider.museInvalidProtocol": "Muse یک پاسخ پروتکل نامعتبر برگرداند.",
  "error.provider.museNotStarted": "میوز شروع نکرد.",
  "error.provider.museNativeWindows": "Muse به یک فایل اجرایی بومی در Windows نیاز دارد.",
  "error.provider.museStartTimeout": "زمان اولیه سازی Muse تمام شد.",
  "error.provider.museStartStopped": "Muse در طول مقداردهی اولیه متوقف شد.",
  "error.provider.museProtocolVersion": "نسخه پروتکل Muse پشتیبانی نشده.",
  "error.provider.museHistoryRequired": "Muse باید سابقه جلسه را حفظ کند.",
  "error.provider.museRequestUnsupported": "درخواست سرور Muse پشتیبانی نشده است.",
  "error.provider.museConnectionFailed":
    "اتصال Muse ناموفق بود. مکالمه را برای بازیابی تاریخچه ذخیره شده آن از سر بگیرید.",
  "error.provider.museChatStopped": "میوز در این پاسخ متوقف شد. دوباره پیام خود را ارسال کنید",
  "error.provider.museUnknownSession": "جلسه Muse ناشناخته.",
  "error.provider.museInvalidToolResult": "نتیجه ابزار OpenBot نامعتبر است.",
  "error.provider.museMcpRequired": "Muse باید از سرورهای session MCP پشتیبانی کند.",
  "error.provider.museSessionMismatch": "میوز جلسه متفاوتی را برگرداند.",
  "error.provider.museCompactRejected": "میوز تراکم را قبول نکرد.",
  "error.provider.museTurnMismatch": "میوز به چرخشی متفاوت بازگشت.",
  "error.provider.museHistoryMismatch": "تاریخچه موزه با جلسات متقاطع.",
  "error.provider.museRecoveryFailed": "میوز نتوانست رویدادهای گمشده را بازیابی کند.",
  "error.provider.museHistoryStalled": "مکان‌نمای تاریخچه موسیقی پیشروی نکرد.",
  "error.provider.museApprovalUnavailable": "Muse این پاسخ تأیید را ارائه نکرد.",
  "error.provider.museHistoryOwner": "تاریخچه Muse متعلق به جلسه دیگری است.",
  "error.provider.museHistoryMissing": "Muse سابقه جلسه را برنگرداند.",
  "error.provider.museEmptyInput": "Muse به متن یا تصویر نیاز دارد.",
  "error.provider.museMethodUnsupported": "Muse از {method} پشتیبانی نمی‌کند.",
  "error.provider.museTurnFailed": "چرخش میوز ناموفق بود.",
  "error.provider.museModelUnavailable":
    "Muse نمی‌تواند از این مدل استفاده کند. ممکن است Muse در کشوری که این عامل اجرا می‌شود در دسترس نباشد، یا این حساب به مدل دسترسی نداشته باشد. مدل دیگری را انتخاب کنید، سپس دوباره امتحان کنید. \n {detail}",
  "error.provider.museSavedKeyFailed":
    "Muse نتوانست این درخواست را تکمیل کند. Muse از کلید Meta API ذخیره شده شما استفاده می کند، نه ورود به سیستم. برای استفاده از ورود به سیستم، کلید را جایگزین کنید یا آن را در تنظیمات بردارید. \n {detail}",
  "error.provider.museProfileUnsupported":
    "Muse بدون دسترسی به ابزارهای خارجی نمی‌تواند نمایه ایجاد کند. از ارائه دهنده دیگری برای تولید نمایه استفاده کنید، سپس Muse را برای عامل انتخاب کنید.",
  "error.provider.museAuthUnverified":
    "احراز هویت Muse تأیید نشده است. به رایانه میزبان متصل شوید یا کلید Meta API را تنظیم کنید.",
  "error.provider.museSignIn": "برای ادامه، در رایانه میزبان وارد Muse شوید.",
  "error.provider.inceptionSignIn": "برای ادامه، یک کلید Inception API اضافه کنید.",
  "error.provider.deepseekSignIn": "برای ادامه، یک کلید DeepSeek API اضافه کنید.",
  "error.provider.openrouterKeyLimit":
    "این درخواست از محدودیت هزینه برای کلید ذخیره شده OpenRouter API بیشتر است. محدودیت صفحه کلیدها در OpenRouter را بررسی کنید.",
  "error.provider.openrouterInFlightBudget":
    "درخواست‌های فعال شما به سقف هزینه موقت OpenRouter رسیده است. یک لحظه صبر کنید، سپس دوباره امتحان کنید.",
  "error.provider.openrouterCreditLimit":
    "OpenRouter این درخواست را رد کرد. در OpenRouter، محدودیت کلید API را در قسمت Keys و موجودی را در قسمت Credits بررسی کنید. همچنین می توانید مدل ارزان تری را امتحان کنید.",
  "error.provider.openrouterSignIn": "برای ادامه یک کلید OpenRouter API اضافه کنید.",
  "error.provider.terminalLoginFailed":
    "پایانه ورود به سیستم باز نشد. ارائه دهنده CLI را در این میزبان باز کنید و در آنجا وارد شوید، سپس ارائه دهندگان را تازه کنید.",
  "error.provider.nativeArchiveInvalid": "دانلود ارائه دهنده شامل نصب معتبری نیست.",
  "error.provider.nativeChecksum": "نصب ارائه دهنده از بررسی یکپارچگی خود عبور نکرد.",
  "error.provider.registryUnavailable": "رجیستری ACP در دسترس نیست. دوباره امتحان کنید.",
  "error.provider.registryInvalid": "رجیستری ACP داده‌های نامعتبر را برگرداند.",
  "error.provider.registryMissing": "این عامل در رجیستری ACP نیست.",
  "error.provider.registryBusy": "نصبی برای این عامل از قبل در حال انجام است.",
  "error.provider.registryCancelled": "نصب عامل لغو شد.",
  "error.provider.registryPrerequisite": "قبل از نصب این عامل، {tool} را روی هاست نصب کنید.",
  "error.provider.registryBindingChanged": "عامل سفارشی در حین نصب تغییر کرد. دوباره امتحان کنید.",
  "error.provider.registryInstallFailed": "نصب عامل انجام نشد. نصب قبلی بدون تغییر است.",
  "error.provider.hermesInstallFailed": "Hermes Agent نصب نشد. دوباره امتحان کنید یا از راهنمای نصب استفاده کنید.",
  "error.provider.hermesNeedsGitCurl": "عامل Hermes به git و curl نیاز دارد. آنها را نصب کنید، سپس دوباره امتحان کنید.",
  "error.provider.registryRemoveBusy":
    "قبل از اینکه آن را حذف کنید، منتظر بمانید تا نصب عامل و کار ACP فعال به پایان برسد.",
} as const satisfies PartialTranslation<typeof source>;
