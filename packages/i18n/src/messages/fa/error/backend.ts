import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/backend";

export const messages = {
  "error.backend.eventsUnavailable": "رویدادها در این میزبان در دسترس نیستند.",
  "error.backend.databaseIntegrity": "بررسی یکپارچگی پایگاه داده OpenBot ناموفق بود.",
  "error.backend.creditsHoldAdminOnly": "فقط مالک یا مدیر این سرور می‌تواند به عامل‌ها اجازه استفاده از اعتبار بدهد.",
  "error.backend.creditsHoldShort": "هنوز اعتبار کافی وجود ندارد.",
  "error.backend.creditsHoldAgentsOff":
    "عامل‌های این سرور نمی‌توانند از اعتبار استفاده کنند. از مالک یا مدیر سرور بخواهید آن را روشن کند.",
  "error.backend.webhookRouteLimit": "یک میزبان حداکثر می‌تواند {limit} روتین وب‌هوک داشته باشد.",
  "error.backend.webhookSettingsInvalid": "تنظیمات وب‌هوک را بررسی کنید و دوباره تلاش کنید.",
  "error.backend.webhookSenderSecretInvalid":
    "کلید امضای کامل فرستنده را بچسبانید. این کلید باید بین 16 تا 1024 کاراکتر و بدون فاصله باشد.",
  "error.backend.webhookRouteUnavailable":
    "مسیر عمومی وب‌هوک آماده نیست. اتصال میزبان را بررسی کنید و دوباره تلاش کنید.",
  "error.backend.webhookTestUnavailable":
    "میزبان اکنون نمی‌تواند رویداد آزمایشی را دریافت کند. مطمئن شوید که وارد حساب شده است و دوباره تلاش کنید.",
  "error.backend.webhookTestFailed": "رویداد آزمایشی به روتین نرسید. دوباره تلاش کنید.",
  "error.backend.browserViewRemoteOnly": "نمای زنده مرورگر فقط برای میزبان راه‌دور است.",
  "error.backend.browserViewUnsupported": "این میزبان راه‌دور از نمای زنده مرورگر پشتیبانی نمی‌کند.",
  "error.backend.browserViewLimit": "تعداد زیادی نمای مرورگر روی این میزبان باز است.",
  "error.backend.browserViewEnded": "نمای زنده این صفحه پایان یافت.",
  "error.backend.browserViewFailed": "نمای زنده این صفحه ناموفق بود.",
  "error.backend.windowTemporarilyUnavailable": "پنجره OpenBot موقتاً در دسترس نیست.",
  "error.backend.windowUnavailable": "پنجره OpenBot در دسترس نیست.",
  "error.backend.sunshineApiHttp": "API سرویس Sunshine با خطای HTTP {status} ناموفق بود.",
  "error.backend.sunshinePortsUnavailable": "رزرو خانواده پورت آزاد Sunshine برای دسکتاپ راه‌دور ممکن نشد.",
  "error.backend.moonlightPortsUnavailable": "رزرو بازه پورت آزاد Moonlight WebRTC برای دسکتاپ راه‌دور ممکن نشد.",
  "error.backend.iceServerNoPort": "سرور ICE مربوط به دسکتاپ راه‌دور پورتی دریافت نکرد.",
  "error.backend.remoteDesktopStoppedWhileStarting": "زمان اجرای دسکتاپ راه‌دور هنگام راه‌اندازی متوقف شد.",
  "error.backend.sunshineNotStarted": "Sunshine روی خانواده پورت رزروشده راه‌اندازی نشد.",
  "error.backend.moonlightNoHost": "Moonlight هیچ میزبان محلی جفت‌شده‌ای ندارد.",
  "error.backend.sunshineNoDesktop": "Sunshine برنامه Desktop را منتشر نکرد.",
  "error.backend.sunshineAmbiguousPairing": "Sunshine درخواست‌های جفت‌سازی محلی مبهمی برگرداند.",
  "error.backend.sunshineNoPairingRequest": "Sunshine درخواست جفت‌سازی محلی مورد انتظار را دریافت نکرد.",
  "error.backend.moonlightPairingHttp": "جفت‌سازی Moonlight با خطای HTTP {status} ناموفق بود.",
  "error.backend.moonlightRejectedPairing": "Moonlight جفت‌سازی Sunshine را رد کرد.",
  "error.backend.moonlightNoPin": "Moonlight هیچ کد PIN جفت‌سازی برنگرداند.",
  "error.backend.moonlightPairingIncomplete": "جفت‌سازی Moonlight کامل نشد.",
  "error.backend.moonlightWebNotEmbedded": "Moonlight Web نسخه توکار OpenBot نیست.",
  "error.backend.moonlightEmptyResponse": "Moonlight پاسخ خالی برگرداند.",
  "error.backend.remoteDesktopTimeout": "زمان درخواست دسکتاپ راه‌دور به پایان رسید.",
  "error.backend.moonlightApiHttp": "API سرویس Moonlight با خطای HTTP {status} ناموفق بود.",
  "error.backend.sunshineExited": "Sunshine پیش از آماده شدن API سرویس HTTPS آن روی پورت {port} بسته شد.",
  "error.backend.sunshineNoAnswer": "Sunshine پاسخی نداد.",
  "error.backend.sunshineTlsUnexpected": "Sunshine گواهی TLS غیرمنتظره‌ای برگرداند.",
  "error.backend.moonlightWebExited": "Moonlight Web پیش از آماده شدن {url} بسته شد.",
  "error.backend.moonlightWebNotReady": "Moonlight Web آماده نشد.",
  "error.backend.channelDeleteUnsupported": "این سرور از حذف کانال پشتیبانی نمی‌کند.",
  "error.backend.browserNavigateUnsupported": "این میزبان راه‌دور از جابه‌جایی با نوار نشانی در تب باز پشتیبانی نمی‌کند.",
  "error.backend.browserUserControlBusy": "این تب مرورگر منتظر یک اطلاعات محرمانه است. ابتدا به آن درخواست پاسخ دهید.",
  "error.backend.browserTeachBusy": "شخص دیگری این تب مرورگر را کنترل می‌کند. پس از پایان کار او دوباره تلاش کنید.",
  "error.backend.browserTeachUnavailable": "این تب مرورگر عاملی ندارد که بتواند کاری را یاد بگیرد.",
  "error.backend.browserTeachUnsupported": "این میزبان راه‌دور از ضبط کردن کار پشتیبانی نمی‌کند.",
  "error.backend.browserUserControlUnsupported": "این میزبان راه‌دور از به دست گرفتن کنترل تب مرورگر پشتیبانی نمی‌کند.",
  "error.backend.browserSignInUnsupported": "این میزبان راه‌دور نمی‌تواند اطلاعات ورود را از این رایانه دریافت کند.",
  "error.backend.browserSignInOpenFailed": "OpenBot نتوانست پنجره ورود را باز کند.",
  "error.backend.browserSignInLoadFailed":
    "OpenBot نتوانست صفحه را در پنجره ورود بارگذاری کند. اتصال اینترنت را بررسی کنید، سپس پنجره ورود را دوباره باز کنید.",
  "error.backend.browserSignInReadFailed": "OpenBot نتوانست اطلاعات ورود را از پنجره بخواند.",
  "error.backend.browserSignInSitePrompt":
    "این سایت نام کاربری و رمز عبور خودش را می‌پرسد. OpenBot نمی‌تواند این نوع ورود را از این رایانه ارسال کند.",
  "error.backend.browserStopUnsupported": "این میزبان راه‌دور نمی‌تواند بارگذاری صفحه را متوقف کند.",
  "error.backend.browserSiteDataUnsupported": "این میزبان راه‌دور نمی‌تواند داده‌های سایت را پاک کند.",
  "error.backend.browserSiteDataUnavailable": "این تب وب‌سایتی نمایش نمی‌دهد، بنابراین داده‌ای برای پاک کردن ندارد.",
  "error.backend.browserSiteDataMoved":
    "این تب اکنون سایت دیگری را نمایش می‌دهد، بنابراین چیزی پاک نشد. منوی تب را دوباره باز کنید.",
  "error.backend.browserLocationFailed": "تنظیم موقعیت مکانی برای این صفحه ممکن نشد.",
  "error.backend.browserPermissionsUnsupported": "این میزبان راه‌دور نمی‌تواند به درخواست‌های موقعیت مکانی پاسخ دهد.",
  "error.backend.browserLocationRequired": "برای اجازه دادن به این درخواست، موقعیت مکانی دستگاه را ارسال کنید.",
  "error.backend.browserHttpSignInInactive":
    "این سایت دیگر درخواست ورود نمی‌دهد. برای تلاش دوباره، صفحه را تازه‌سازی کنید.",
  "error.backend.browserHttpSignInUnsupported": "این میزبان راه‌دور نمی‌تواند ورود سایت را دریافت کند.",
  "error.backend.browserElementNotesUnavailable": "یادداشت روی عناصر صفحه در این تب یا میزبان در دسترس نیست.",
  "error.backend.browserElementNotesLimit":
    "این تب حداکثر می‌تواند {limit} یادداشت داشته باشد. برای افزودن یادداشت جدید، برخی از آن‌ها را ارسال یا حذف کنید.",
  "error.backend.sharedDataLocalOnly": "داده‌های اشتراکی روی رایانه‌ای مدیریت می‌شوند که این عامل‌ها را اجرا می‌کند.",
  "error.backend.browserUrlProtocol": "فقط URLهای HTTP(S) برای مرورگر مجاز هستند.",
  "error.backend.sunshineNotReady": "Sunshine آماده نشد.",
  "error.backend.sunshineNotReadyReason": "Sunshine آماده نشد. {reason}",
  "error.backend.channelLeadModelUnavailable": "مدل سرپرست کانال در دسترس نیست.",
  "error.backend.contextCompactionIneffective":
    "فشرده‌سازی این چت را کوچک‌تر نمی‌کند: پس از دو بار فشرده‌سازی همچنان {percent}% از پنجره زمینه مدل را اشغال می‌کند، بنابراین OpenBot فشرده‌سازی آن را متوقف می‌کند. ابزارها و دستورالعمل‌ها بخش بزرگی از پنجره را مصرف می‌کنند. سرورهای MCP یا کنترل رایانه را که این عامل به آن‌ها نیاز ندارد خاموش کنید، یا مدلی با پنجره بزرگ‌تر انتخاب کنید. سپس چت جدیدی شروع کنید.",
  "error.backend.contextCompactionStopped":
    "دو بار فشرده‌سازی این چت پشت سر هم ناموفق بود، بنابراین OpenBot فشرده‌سازی خودکار آن را متوقف می‌کند. هر تلاش کل چت را برای مدل ارسال می‌کند و از سهمیه طرح شما مصرف می‌کند. برای تلاش دوباره «فشرده‌سازی اکنون» را انتخاب کنید یا چت جدیدی شروع کنید.",
  "error.backend.contextCompactionRetrying":
    "ارائه‌دهنده نتوانست این چت را فشرده کند و دوباره تلاش می‌کند. پیام‌های جدید این چت تا پایان فشرده‌سازی منتظر می‌مانند. اگر به‌زودی تمام نشود، OpenBot آن را متوقف می‌کند و پیام‌های شما را می‌فرستد.",
  "error.backend.contextCompactionFailed":
    "فشرده‌سازی این چت ناموفق بود. چت تغییری نکرد. پیام‌های در انتظار اکنون برای عامل ارسال می‌شوند.",
  "error.backend.contextCompactionRefused":
    "{provider} فشرده‌سازی این چت را رد کرد. چت تغییری نکرد. پیام‌های در انتظار اکنون برای عامل ارسال می‌شوند. برای تلاش دوباره «فشرده‌سازی اکنون» را انتخاب کنید یا چت جدیدی شروع کنید.",
  "error.backend.contextCompactionRefusedStopped":
    "{provider} فشرده‌سازی این چت را رد کرد. دو بار فشرده‌سازی این چت پشت سر هم ناموفق بود، بنابراین OpenBot فشرده‌سازی خودکار آن را متوقف می‌کند. برای تلاش دوباره «فشرده‌سازی اکنون» را انتخاب کنید یا چت جدیدی شروع کنید.",
  "error.backend.contextCompactionTimedOut":
    "زمان فشرده‌سازی این چت به پایان رسید، بنابراین OpenBot آن را متوقف کرد. چت تغییری نکرد. پیام‌های در انتظار اکنون برای عامل ارسال می‌شوند.",
  "error.backend.providerModelAtCapacity":
    "ظرفیت مدل تکمیل شده است. ارائه‌دهنده چند دقیقه دیگر دوباره تلاش می‌کند. برای ادامه فوری، این نوبت را متوقف کنید و مدل دیگری انتخاب کنید.",
  "error.backend.providerModelRerouted":
    "OpenAI به‌جای {fromModel} با {toModel} پاسخ داد. تنظیمات عامل شما تغییری نکرد.",
  "error.backend.providerModelReroutedCyber":
    "OpenAI به‌جای {fromModel} با {toModel} پاسخ داد، زیرا این حساب را به‌دلیل احتمال فعالیت سایبری پرخطر علامت‌گذاری کرده است. برای استفاده دوباره از مدل انتخاب‌شده، حساب را نزد OpenAI تأیید هویت کنید.",
  "error.backend.providerRetrying":
    "ارائه‌دهنده این درخواست را {attempts} بار با خطا مواجه کرد و دوباره تلاش می‌کند. اگر عامل ادامه نداد، نوبت را متوقف کنید.",
  "error.backend.providerRetryingNetwork":
    "ارائه‌دهنده این درخواست را {attempts} بار با خطا مواجه کرد و دوباره تلاش می‌کند. در آخرین تلاش، اتصال به ارائه‌دهنده برقرار نشد. اگر عامل ادامه نداد، نوبت را متوقف کنید.",
  "error.backend.providerRetryingTimeout":
    "ارائه‌دهنده این درخواست را {attempts} بار با خطا مواجه کرد و دوباره تلاش می‌کند. در آخرین تلاش، ارائه‌دهنده به‌موقع پاسخ نداد. اگر عامل ادامه نداد، نوبت را متوقف کنید.",
  "error.backend.providerRetryingRateLimited":
    "ارائه‌دهنده این درخواست را {attempts} بار با خطا مواجه کرد و دوباره تلاش می‌کند. ارائه‌دهنده فعلاً درخواست‌ها را محدود کرده است، بنابراین این کار ممکن است چند دقیقه طول بکشد. برای ادامه فوری، نوبت را متوقف کنید و مدل دیگری انتخاب کنید.",
  "error.backend.providerRetryingServerError":
    "ارائه‌دهنده این درخواست را {attempts} بار با خطا مواجه کرد و دوباره تلاش می‌کند. در آخرین تلاش، سرور ارائه‌دهنده شلوغ بود یا خطا داشت. اگر عامل ادامه نداد، نوبت را متوقف کنید.",
  "error.backend.providerRetryingSignIn":
    "ارائه‌دهنده این درخواست را {attempts} بار با خطا مواجه کرد و دوباره تلاش می‌کند. در آخرین تلاش، ارائه‌دهنده اطلاعات ورود را نپذیرفت. اگر عامل ادامه نداد، نوبت را متوقف کنید.",
  "error.backend.providerRetryingLargeContext":
    "ارائه‌دهنده این درخواست را {attempts} بار با خطا مواجه کرد و دوباره تلاش می‌کند. این چت {percent}% از پنجره زمینه مدل را اشغال کرده است. اگر عامل ادامه نداد، نوبت را متوقف کنید تا OpenBot چت را پیش از پیام بعدی فشرده کند.",
  "error.backend.sharedDataUnavailable": "داده‌های اشتراکی در دسترس نیستند.",
  "error.backend.sharedTableMissing": "این جدول دیگر وجود ندارد.",
  "error.backend.shuttingDown": "OpenBot در حال بسته شدن است.",
  "error.backend.channelUnconfirmedStart":
    "این کانال یک شروع واگذاری تأییدنشده دارد. پیش از حذف، نتیجه آن را بررسی کنید.",
  "error.backend.channelNotFound": "کانال پیدا نشد.",
  "error.backend.channelMemberUnavailable": "یکی از اعضای کانال در دسترس نیست.",
  "error.backend.channelInstructionsTooLong":
    "دستورالعمل‌ها را تا 2,000 کاراکتر کوتاه کنید. دستورالعمل‌های طولانی‌تر ذخیره نمی‌شوند.",
  "error.backend.channelWaitBeforeNewConversation": "تا پایان کار در این کانال صبر کنید، سپس گفت‌وگوی جدیدی شروع کنید.",
  "error.backend.channelWaitBeforeCompact": "تا پایان کار در این کانال صبر کنید، سپس آن را فشرده کنید.",
  "error.backend.channelWaitBeforeDeleteHistory": "تا پایان کار در این کانال صبر کنید، سپس تاریخچه آن را حذف کنید.",
  "error.backend.channelCompactUnavailable":
    "هیچ‌یک از اعضای این کانال اکنون نمی‌توانند زمینه خود را فشرده کنند. ابتدا باید یک عضو در کانال پاسخ دهد و ارائه‌دهنده آن از فشرده‌سازی پشتیبانی کند.",
  "error.backend.channelCompactNoSession":
    "اعضای این کانال هنوز گفت‌وگویی برای فشرده‌سازی ندارند. پس از آنکه یکی از اعضا در کانال پاسخ داد، آن را فشرده کنید.",
  "error.backend.channelCompactNotSupported":
    "هیچ‌یک از اعضای این کانال نمی‌توانند با درخواست دستی فشرده‌سازی کنند. اعضایی که از این قابلیت پشتیبانی می‌کنند، زمانی که زمینه تقریباً پر شود آن را به‌صورت خودکار فشرده می‌کنند.",
  "error.backend.channelCompactProviderUnavailable":
    "ارائه‌دهنده اعضای کانال اکنون کار نمی‌کند. ارائه‌دهندگان را تازه‌سازی کنید، سپس کانال را دوباره فشرده کنید.",
  "error.backend.channelCompactSessionUnavailable":
    "اعضا نتوانستند گفت‌وگوی کانال خود را برای فشرده‌سازی باز کنند. پیامی در کانال بفرستید، سپس آن را دوباره فشرده کنید.",
  "error.backend.channelCompactStartFailed":
    "ارائه‌دهنده اعضای کانال فشرده‌سازی را شروع نکرد. کمی بعد دوباره کانال را فشرده کنید یا گفت‌وگوی جدیدی شروع کنید.",
  "error.backend.channelMemberCompactNotStarted":
    "این عامل نتوانست گفت‌وگوی کانال خود را فشرده کند. سایر اعضای کانال گفت‌وگوهای خود را فشرده کردند. کمی بعد دوباره کانال را فشرده کنید.",
  "error.backend.channelArchived": "پیش از ارسال پیام یا تغییر کارها، این کانال را بازیابی کنید.",
  "error.backend.channelArchiveRunning": "کار در حال اجرا در این کانال را متوقف کنید، سپس آن را حذف کنید.",
  "error.backend.channelReferenceUnavailable": "پیام کانال ارجاع‌داده‌شده در دسترس نیست.",
  "error.backend.channelTaskNotFound": "کار کانال پیدا نشد.",
  "error.backend.channelTaskComplete": "این کار قبلاً تکمیل شده است.",
  "error.backend.channelTaskNotStopped": "فقط کار متوقف‌شده یا ناموفق را می‌توان لغو کرد.",
  "error.backend.channelSelectAgent": "یک عامل انتخاب کنید.",
  "error.backend.channelLeadRequired": "یک سرپرست کانال در دسترس انتخاب کنید یا این کار را به یکی از اعضا واگذار کنید.",
  "error.backend.channelRoutingTooLong":
    "این درخواست از حد مجاز زمینه مسیریابی بیشتر است. یک عضو را انتخاب کنید یا درخواست کوتاه‌تری بفرستید.",
  "error.backend.channelTaskMemberRequired": "یک عضو برای این کار انتخاب کنید.",
  "error.backend.channelPromptBlocked":
    "Codex پیش از شروع کار این درخواست را مسدود کرد. درخواست را تغییر دهید یا کار را به عضو دیگری واگذار کنید.",
  "error.backend.channelTaskStopped": "متوقف شد. این کار را ادامه دهید یا دوباره واگذار کنید.",
  "error.backend.channelSteerUnconfirmed":
    "عامل دریافت پیام جدید شما را تأیید نکرد. آخرین پاسخ آن را بررسی کنید، سپس این کار را ادامه دهید یا دوباره واگذار کنید.",
  "error.backend.channelTaskUnconfirmed": "نوبت قبلی نتیجه تأییدشده‌ای ندارد. پیش از ادامه، کار آن را بررسی کنید.",
  "error.backend.channelRoutingUnreadable":
    "سرپرست نتوانست این پیام را مسیریابی کند. آن را به یکی از اعضا واگذار کنید.",
  "error.backend.channelRoutingFailed": "مسیریابی ناموفق بود. یک عضو انتخاب کنید یا دوباره تلاش کنید.",
  "error.backend.channelLeadTimedOut": "سرپرست کانال به‌موقع پاسخ نداد. یک عضو انتخاب کنید یا دوباره تلاش کنید.",
  "error.backend.channelLeadFailed":
    "سرپرست کانال نتوانست این پیام را مسیریابی کند. یک عضو انتخاب کنید یا دوباره تلاش کنید.",
  "error.backend.channelLeadBusy": "مدل سرپرست اکنون شلوغ است. چند دقیقه دیگر دوباره تلاش کنید یا یک عضو انتخاب کنید.",
  "error.backend.channelLeadOffline": "اتصال مدل سرپرست قطع شد. دوباره تلاش کنید یا یک عضو انتخاب کنید.",
  "error.backend.channelLeadSignIn":
    "اعتبار ورود ارائه‌دهنده سرپرست منقضی شده است. دوباره وارد شوید یا یک عضو انتخاب کنید.",
  "error.backend.channelLeadModelGone":
    "مدل سرپرست در دسترس نیست. مدل دیگری برای سرپرست انتخاب کنید یا یک عضو انتخاب کنید.",
  "error.backend.channelLeadRefused":
    "مدل سرپرست این درخواست را رد کرد. یک عضو انتخاب کنید یا مدل دیگری برای سرپرست انتخاب کنید.",
  "error.backend.channelLeadNotPermitted":
    "ارائه‌دهنده سرپرست دسترسی این حساب را رد کرد. حساب را بررسی کنید یا یک عضو انتخاب کنید.",
  "error.backend.channelLeadBilling":
    "حساب سرپرست اعتبار ندارد یا طرح آن شامل این مدل نیست. طرح را بررسی کنید یا یک عضو انتخاب کنید.",
  "error.backend.channelLeadUsageLimit":
    "مدل سرپرست به سقف مصرف خود رسیده است. یک عضو انتخاب کنید یا مدل دیگری برای سرپرست انتخاب کنید.",
  "error.backend.channelLeadBlocked":
    "ارائه‌دهنده سرپرست این درخواست را مسدود کرد. درخواست را تغییر دهید یا یک عضو انتخاب کنید.",
  "error.backend.channelLeadSafetyBlocked":
    "مدل سرپرست این درخواست را به‌دلیل قوانین ایمنی خود مسدود کرد. پیام‌های قبلی این کانال نیز ممکن است باعث این موضوع شده باشند. برای ادامه، این کار را به یکی از اعضا واگذار کنید. یا «لغو کار» را انتخاب کنید، در تنظیمات کانال گفت‌وگوی جدیدی شروع کنید و درخواست را با عبارت متفاوتی دوباره بفرستید.",
  "error.backend.channelLeadNoAnswer": "مدل سرپرست پاسخی نداد. دوباره تلاش کنید یا یک عضو انتخاب کنید.",
  "error.backend.channelLeadProviderError":
    "ارائه‌دهنده سرپرست خطا داشت. چند دقیقه دیگر دوباره تلاش کنید یا یک عضو انتخاب کنید.",
  "error.backend.channelLeadStopped": "مدل سرپرست پیش از پاسخ دادن متوقف شد. دوباره تلاش کنید یا یک عضو انتخاب کنید.",
  "error.backend.channelRequestMemberRequired": "یک عضو برای این درخواست انتخاب کنید.",
  "error.backend.channelDeliveryNotCreated": "تحویل کانال ایجاد نشد.",
  "error.backend.channelAssignmentStopped": "این واگذاری کانال متوقف یا جایگزین شده است.",
  "error.backend.channelAssigneeUnavailable": "عامل واگذارشده در دسترس نیست.",
  "error.backend.channelAssigneeRemoved": "عضو واگذارشده برداشته شده است.",
  "error.backend.channelAssigneeReassign": "عضو واگذارشده در دسترس نیست. این کار را دوباره واگذار کنید.",
  "error.backend.channelAssignmentChanged": "این واگذاری کانال تغییر کرده است.",
  "error.backend.channelMemberRequired": "یک عضو در دسترس از این کانال انتخاب کنید.",
  "error.backend.memoryEssentialBudget":
    "حافظه‌های ضروری از سقف پرامپت بیشتر شده‌اند. یکی از موارد را روی جستجو در زمان نیاز تنظیم کنید و دوباره تلاش کنید.",
  "error.backend.memorySelectionConflict": "حافظه تغییر کرده است. آن را دوباره بارگذاری کنید و تلاش کنید.",
  "error.backend.memorySelectionUserControlled": "کاربر این انتخاب حافظه را کنترل می‌کند. انتخاب کاربر را حفظ کنید.",
  "error.backend.memorySearchQuery": "یک یا چند واژه برای جستجو وارد کنید (حداکثر 256 کاراکتر).",
  "error.backend.memoryOperationFailed": "عملیات حافظه ناموفق بود. دوباره تلاش کنید.",
  "error.backend.memoryGone": "این حافظه دیگر وجود ندارد.",
  "error.backend.routineGone": "این روتین دیگر وجود ندارد.",
  "error.backend.routineCheckScriptInvalid": "اسکریپت بررسی باید نام فایلی در پوشه اسکریپت‌های عامل باشد.",
  "error.backend.routineEndTimeInvalid": "زمان پایان باید یک تاریخ و ساعت معتبر باشد.",
  "error.backend.routineEndTimePassed": "زمان پایان باید در آینده باشد.",
  "error.backend.routineRunGone": "این اجرای روتین دیگر وجود ندارد.",
  "error.backend.routineProviderFailures":
    "درخواست‌های ارائه‌دهنده در سه اجرای زمان‌بندی‌شده اخیر «{name}» ناموفق بوده‌اند. زمان‌بندی همچنان فعال است. تاریخچه اجرا و مدل عامل را بررسی کنید.",
  "error.backend.routineRunFailedNoReason":
    "اجرا با خطا متوقف شد، اما دلیلی برای آن ارسال نشد. برای دیدن کارهایی که عامل انجام داده، اجرا را باز کنید.",
  "error.backend.routineRunNotStarted": "OpenBot نتوانست پوشه عامل را باز کند، بنابراین این اجرا شروع نشد.",
  "error.backend.turnNotStarted": "ارائه‌دهنده این نوبت را شروع نکرد.",
  "error.backend.turnStartUnconfirmed":
    "{provider} به‌موقع تأیید نکرد که این پیام را شروع کرده است. OpenBot آن را دوباره نمی‌فرستد تا کار دو بار اجرا نشود. OpenBot تا 5 دقیقه برای شروع عامل صبر می‌کند.",
  "error.backend.turnStartAbandoned": "عامل این پیام را ظرف 5 دقیقه شروع نکرد. پیام را دوباره بفرستید.",
  "error.backend.routineResultConnectionOff": "این اتصال پیام‌رسانی خاموش یا برداشته شده است. مکان دیگری انتخاب کنید.",
  "error.backend.routineResultNoDelivery": "این اجرا پاسخی برای ارسال دوباره ندارد.",
  "error.backend.channelMemoryLimit": "یک کانال حداکثر می‌تواند {limit} حافظه داشته باشد.",
  "error.backend.channelRoutineLimit": "یک کانال حداکثر می‌تواند {limit} روتین داشته باشد.",
  "error.backend.agentRoutineLimit": "یک عامل حداکثر می‌تواند {limit} روتین داشته باشد.",
  "error.backend.agentMemoryLimit": "یک عامل حداکثر می‌تواند {limit} حافظه داشته باشد.",
  "error.backend.agentMemoryLimitReached":
    "شما {saved} از {limit} حافظه دارید. برای باز کردن فضا، یک حافظه را با memoryId و متن ترکیبی دو حافظه مرتبط به‌روزرسانی کنید و سپس دیگری را فراموش کنید، یا حافظه‌ای را که دیگر درست نیست فراموش کنید. سپس دوباره تلاش کنید.",
  "error.backend.agentMemoryArchivesLeastUsed":
    "شما {saved} از {limit} حافظه دارید. با ذخیره این حافظه، کم‌استفاده‌ترین حافظه شما به بایگانی منتقل می‌شود. ابزار search_memories حافظه‌های بایگانی‌شده را نیز پیدا و بازیابی می‌کند.",
  "error.backend.agentMemoryArchiveFull":
    "این عامل {limit} حافظه دارد و هیچ‌یک از آن‌ها را نمی‌توان به بایگانی منتقل کرد. ابتدا یک حافظه را حذف یا بایگانی کنید.",
  "error.backend.agentMemoryLimitExceeded":
    "شما {saved} حافظه دارید و سقف مجاز {limit} است. کاربر این سقف را کمتر از تعداد حافظه‌های ذخیره‌شده تنظیم کرده است. برای باز کردن فضا حافظه‌ها را فراموش نکنید. به کاربر بگویید که این حافظه ذخیره نشد.",
  "error.backend.channelHistoryArriving": "یک پیام اشتراکی هنوز در حال دریافت است. پس از کامل شدن آن ادامه دهید.",
  "error.backend.channelHistoryLeadRequired": "یک سرپرست کانال برای آماده‌سازی تاریخچه اشتراکی انتخاب کنید.",
  "error.backend.channelHistoryInvalid": "خلاصه تاریخچه نامعتبر است. برای تلاش دوباره ادامه دهید.",
  "error.backend.channelContextTooLong":
    "این واگذاری از حد مجاز زمینه اشتراکی بیشتر است. درخواست کوتاه‌تری بفرستید یا آن را دوباره واگذار کنید.",
  "error.backend.draftAttachmentLimit": "حداکثر {limit} پیوست پیش‌نویس نگه دارید.",
  "error.backend.recipientRequired": "حداقل یک گیرنده لازم است.",
  "error.backend.recipientLimit": "یک پیام حداکثر می‌تواند {limit} گیرنده داشته باشد.",
  "error.backend.attachmentDraftGone": "یکی از فایل‌های پیوست‌شده دیگر در دسترس نیست. آن را بردارید و دوباره پیوست کنید.",
  "error.backend.attachmentInQueueEdit": "یک پیوست متعلق به ویرایش صف است.",
  "error.backend.messageEmpty": "پیام نمی‌تواند خالی باشد.",
  "error.backend.attachLimit": "حداکثر {limit} فایل پیوست کنید.",
  "error.backend.queuedMessageNotFound": "پیام در صف پیدا نشد.",
  "error.backend.cancelQueuedOnly": "فقط پیام‌های در صف را می‌توان لغو کرد.",
  "error.backend.messageBeingEdited": "این پیام در حال ویرایش است. ابتدا ویرایش را ذخیره یا لغو کنید.",
  "error.backend.queuedMessageUnavailable": "این پیام در صف دیگر در دسترس نیست.",
  "error.backend.editedOnOtherDevice": "این پیام در دستگاه دیگری در حال ویرایش است.",
  "error.backend.editUnavailable": "این ویرایش دیگر در دسترس نیست.",
  "error.backend.attachmentInOtherEdit": "یک پیوست متعلق به ویرایش دیگری است.",
  "error.backend.messageBeingSaved": "این پیام در حال ذخیره است. پس از پایان ذخیره دوباره تلاش کنید.",
  "error.backend.editQueuedOnly": "فقط پیام‌های در صف را می‌توان ویرایش کرد.",
  "error.backend.attachmentNotInMessage": "یک پیوست متعلق به این پیام در صف نیست.",
  "error.backend.queueOrderStale": "ترتیب صف قدیمی شده است. صف را تازه‌سازی کنید و دوباره تلاش کنید.",
  "error.backend.fileGone": "فایل وجود ندارد یا قبلاً حذف شده است.",
  "error.backend.managedAttachmentChanged": "پیوست مدیریت‌شده مفقود شده یا تغییر کرده است: {name}",
  "error.backend.mailboxStateCorrupt":
    "وضعیت صندوق پیام خراب است یا متعلق به نسخه جدیدتری از OpenBot است؛ از بازنویسی آن خودداری شد.",
  "error.backend.recipientDeleting": "گیرنده در حال حذف است. پس از پایان حذف دوباره تلاش کنید.",
  "error.backend.recipientHidden": "این عامل پنهان است. برای ارسال پیام، آن را بازیابی کنید.",
  "error.backend.agentIdUnknown":
    "هیچ عاملی با شناسه {id} وجود ندارد. شناسه‌ها را از openbot.list_agents بگیرید و دوباره تلاش کنید.",
  "error.backend.agentIdNear":
    "هیچ عاملی با شناسه {id} وجود ندارد. عامل {name} شناسه {nearId} را دارد که بسیار مشابه است. اگر منظورتان آن عامل است، با شناسه آن دوباره تلاش کنید.",
  "error.backend.replyReferenceUnknown":
    "replyToMessageId برابر {id} به هیچ پیامی اشاره نمی‌کند. از Message ID پیامی که به آن پاسخ می‌دهید استفاده کنید، یا replyToMessageId را وارد نکنید.",
  "error.backend.replyReferenceRequests": "پیام‌های این گیرندگان در این نوبت: {ids}.",
  "error.backend.attachBetween": "بین 1 تا {limit} فایل پیوست کنید.",
  "error.backend.attachmentNotFile": "پیوست یک فایل نیست: {path}",
  "error.backend.generatedImageTooLarge": "تصویر تولیدشده از سقف 100 MB بیشتر است.",
  "error.backend.generatedVideoTooLarge": "ویدیوی تولیدشده از سقف 100 MB بیشتر است.",
  "error.backend.videoGenerationFailed": "تولید ویدیو ناموفق بود.",
  "error.backend.videoGenerationNoVideo": "تولید ویدیو هیچ ویدیویی برنگرداند.",
  "error.backend.videoGenerationInterrupted": "تولید ویدیو قطع شد.",
  "error.backend.imageGenerationNoReason": "ارائه‌دهنده تصویر را نساخت و دلیلی هم اعلام نکرد. دوباره تلاش کنید.",
  "error.backend.imageGenerationNoImage": "تولید تصویر هیچ تصویری برنگرداند.",
  "error.backend.imageGenerationInterrupted": "تولید تصویر قطع شد.",
  "error.backend.grokVideoNoQuota": "حساب Grok شما نمی‌تواند ویدیو بسازد. به‌جای آن ویدیو را با اعتبار تولید کنید.",
  "error.backend.attachmentNotRegularFile": "فقط فایل‌های عادی را می‌توان پیوست کرد: {name}",
  "error.backend.attachmentCopyFailed": "OpenBot نتوانست {name} را کپی کند.",
  "error.backend.routineNameRequired": "نام روتین الزامی است.",
  "error.backend.routineNameTooLong": "نام روتین بیش از حد طولانی است.",
  "error.backend.routineInstructionRequired": "دستورالعمل روتین الزامی است.",
  "error.backend.routineInstructionTooLong": "دستورالعمل روتین بیش از حد طولانی است.",
  "error.backend.routineScheduleInvalid": "زمان‌بندی روتین نامعتبر است.",
  "error.backend.routineIntervalTooShort":
    "فاصله زمانی روتین باید حداقل {minutes} دقیقه باشد. از {minutes} دقیقه یا بیشتر، یا از زمان‌بندی روزانه، هفتگی یا cron استفاده کنید.",
  "error.backend.routineIntervalTooShortFixed":
    "فاصله زمانی روتین باید حداقل {minutes} دقیقه باشد. از {minutes} دقیقه یا بیشتر، یا از یک زمان ثابت استفاده کنید.",
  "error.backend.routineCronTooOften": "زمان‌بندی‌های سفارشی نباید بیشتر از هر {minutes} دقیقه یک بار اجرا شوند.",
  "error.backend.routineAnchorInvalid": "نقطه مبنای فاصله زمانی روتین نامعتبر است.",
  "error.backend.routineNoOccurrence": "این زمان‌بندی تا پنج سال آینده هیچ نوبت اجرایی ندارد.",
  "error.backend.routineOncePassed": "زمان این روتین یک‌باره گذشته است. تاریخ یا ساعت دیرتری انتخاب کنید.",
  "error.backend.routineTimezoneInvalid": "منطقه زمانی روتین نامعتبر است.",
  "error.backend.routineCronFields": "زمان‌بندی‌های سفارشی باید پنج فیلد cron داشته باشند.",
  "error.backend.routineCronValueInvalid": "مقدار {field} در cron نامعتبر است.",
  "error.backend.routineCronFieldEmpty": "فیلد {field} در cron خالی است.",
  "error.backend.routineDeletionBusy": "حذف روتین دیگری برای این عامل در حال انجام است.",
  "error.backend.routineWaitForAgent": "پیش از اجرای روتین صبر کنید تا عملیات عامل تمام شود.",
  "error.backend.routineRunStarting": "این اجرای روتین هنوز در حال شروع است. پس از شروع نوبت آن دوباره تلاش کنید.",
  "error.backend.routineRunNoSession":
    "OpenBot نمی‌تواند اجرای فعال روتین را متوقف کند، زیرا نشست ارائه‌دهنده آن در دسترس نیست.",
  "error.backend.interruptSelf": "یک عامل نمی‌تواند کار خودش را متوقف کند.",
  "error.backend.interruptOtherWork":
    "این عامل روی کاری کار می‌کند که پیام شما آن را شروع نکرده است. فقط کاربر یا فرستنده آن کار می‌تواند آن را متوقف کند.",
  "error.backend.interruptSharedWork":
    "نوبت این عامل هم روی پیام شما کار می‌کند و هم روی پیام کاربر یا عامل دیگری. فقط کاربر می‌تواند با «توقف عامل» در چت آن عامل، این نوبت را متوقف کند.",
  "error.backend.interruptStarting": "این عامل هنوز در حال شروع یک نوبت است. پس از شروع نوبت دوباره تلاش کنید.",
  "error.backend.interruptStartingCancelled":
    "درخواست‌های در صف شما لغو شدند. نوبت هنوز در حال شروع است. برای متوقف کردن آن، پس از شروع دوباره تلاش کنید.",
  "error.backend.interruptNoSession":
    "OpenBot نمی‌تواند کار این عامل را متوقف کند، زیرا نشست ارائه‌دهنده آن در دسترس نیست.",
  "error.backend.memoryTextRequired": "متن حافظه الزامی است.",
  "error.backend.memoryTextTooLong": "متن حافظه بیش از حد طولانی است.",
  "error.backend.mcpServerGone": "این سرور MCP دیگر وجود ندارد.",
  "error.backend.routineFlowLinkGone": "این اتصال دیگر وجود ندارد.",
  "error.backend.routineFlowSameAgent": "یک عامل نمی‌تواند کار را به خودش واگذار کند.",
  "error.backend.routineFlowIntoOwner":
    "روتین با عامل خودش شروع می‌شود، بنابراین آن عامل نمی‌تواند کار را از عامل دیگری تحویل بگیرد.",
  "error.backend.routineFlowNotOnPath": "این عامل هنوز بخشی از روتین نیست. ابتدا آن را به روتین متصل کنید.",
  "error.backend.routineFlowDuplicate": "این عامل‌ها قبلاً در این روتین متصل شده‌اند.",
  "error.backend.routineFlowCycle": "این اتصال یک حلقه ایجاد می‌کند.",
  "error.backend.routineFlowLinkLimit": "یک روتین حداکثر می‌تواند {limit} اتصال داشته باشد.",
  "error.backend.agentWaitLimit":
    "این عامل همین حالا {count} انتظار باز دارد. پیش از باز کردن انتظار جدید، یکی از آن‌ها را با openbot.close_wait ببندید.",
  "error.backend.agentWaitGone": "این انتظار باز نیست. عامل آن را بسته است یا کسی آن را لغو کرده است.",
  "error.backend.agentWaitNoRequest": "انتظار برای ادامه نیاز به یک پیام دارد. این نوبت هیچ پیامی ندارد.",
  "error.backend.agentWaitOwnChatOnly":
    "انتظار را در چت خودتان یا در یک رشته فرعی باز کنید. کانال یا گفت‌وگوی پیام‌رسانی نمی‌تواند انتظار باز کند.",
  "error.backend.agentWaitNoteRequired": "یادداشت کوتاهی بنویسید که مشخص کند این انتظار برای چیست.",
  "error.backend.agentWaitUnknownFields":
    "{fields}: فیلد معتبری در openbot.await_event نیست. فقط note و در صورت نیاز routineId را وارد کنید. OpenBot مقدار waitId را می‌سازد و در نتیجه برمی‌گرداند.",
  "error.backend.agentWaitRoutineGone": "این عامل هیچ روتینی با این شناسه ندارد.",
  "error.backend.agentWaitNoRoutine":
    "فقط اجرای یکی از روتین‌های شما انتظار را بیدار می‌کند و شما هیچ روتینی ندارید. با openbot.create_routine یک روتین بسازید، سپس انتظار را باز کنید.",
  "error.backend.markUnreadRemoteUnsupported":
    "علامت‌گذاری پیام به‌عنوان خوانده‌نشده فقط برای عامل‌های این رایانه در دسترس است.",
  "error.backend.messageDeleteUnsupported": "این سرور از حذف پیام پشتیبانی نمی‌کند.",
  "error.backend.messageDeleteNotFound": "این پیام در چت نیست.",
  "error.backend.messageDeleteBusy": "این پیام بخشی از یک نوبت در حال اجرا است. پس از پایان نوبت آن را حذف کنید.",
  "error.backend.messageDeleteForbidden": "فقط می‌توانید پیام‌هایی را حذف کنید که خودتان ارسال کرده‌اید.",
  "error.backend.messagePinNotFound": "پیام مورد نظر برای سنجاق کردن در این چت نیست.",
  "error.backend.messagePinLimit": "این چت 50 پیام سنجاق‌شده دارد. پیش از سنجاق کردن پیام جدید، سنجاق یکی را بردارید.",
  "error.backend.routineFlowHandoffFailed": "روتین نتوانست کار را به این عامل تحویل دهد.",
  "error.backend.routineFlowNoReport": "عامل قبلی بدون گزارش به پایان رسید، بنابراین این عامل شروع به کار نکرد.",
  "error.backend.routineFlowEarlierAgentEnded": "عامل قبلی کار خود را تمام نکرد، بنابراین این عامل شروع به کار نکرد.",
  "error.backend.mcpServerLimit": "OpenBot حداکثر {limit} سرور MCP نگه می‌دارد.",
  "error.backend.mcpServerNameTaken": "یک سرور MCP با نام {name} قبلاً وجود دارد.",
  "error.backend.mcpServerInvalid": "OpenBot نمی‌تواند این پیکربندی سرور MCP را ذخیره کند.",
  "error.backend.mcpHeaderNameInvalid":
    "نام هدر نمی‌تواند فاصله یا نمادهایی مثل : ( ) / داشته باشد. از نامی مانند Authorization استفاده کنید و کلید یا توکن را در بخش مقدار وارد کنید.",
  "error.backend.mcpServerNoAnswer": "سرور ظرف {seconds} ثانیه پاسخ نداد.",
  "error.backend.mcpServerNoAnswerWithOutput": "سرور ظرف {seconds} ثانیه پاسخ نداد. خروجی آن: {detail}",
  "error.backend.mcpSignInNotAccepted": "سرور آن ورود را نپذیرفت.",
  "error.backend.mcpSignInGrantRefused":
    "سرور ورود را نپذیرفت. دوباره وارد شوید. اگر مشکل ادامه داشت، مطمئن شوید حساب شما در همان سایت یا منطقه این برنامه است.",
  "error.backend.mcpSignInAccountRefused":
    "سرور حسابی را که با آن وارد شدید رد کرد. بررسی کنید که آیا این حساب اجازه استفاده از سرویس را دارد. برای استفاده از حساب دیگری، ابتدا خارج شوید و دوباره وارد شوید.",
  "error.backend.mcpSignInUnsavedAccountRefused":
    "سرور این حساب را رد کرد. بررسی کنید حساب دسترسی لازم را داشته باشد، یا در مرورگر حساب خود را عوض کنید و دوباره تلاش کنید.",
  "error.backend.mcpSignInClientRefused":
    "سرور ورود هنگام تکمیل ورود، OpenBot را نپذیرفت. دوباره وارد شوید تا OpenBot مجدداً در سرور ثبت شود.",
  "error.backend.googleSignInNeedsAccount":
    "ابتدا وارد حساب OpenBot خود شوید. OpenBot برای تکمیل ورود به Google به آن نیاز دارد.",
  "error.backend.googleSignInUnavailable": "OpenBot نتوانست ورود به Google را تکمیل کند. بعداً دوباره تلاش کنید.",
  "error.backend.googleMcpDailyLimit":
    "{service} به سقف روزانه OpenBot برای این حساب Google رسیده است. فردا دوباره کار خواهد کرد.",
  "error.backend.googleMcpLimited": "Google استفاده از {service} را فعلاً محدود کرده است. بعداً دوباره تلاش کنید.",
  "error.backend.googleAppsLimitReached":
    "{service} متوقف شد: این سرور از سقف اعتبار ماهانه خود برای برنامه‌های Google استفاده کرده است. مالک یا مدیر می‌تواند این سقف را در تنظیمات سرور > برنامه‌های Google تغییر دهد.",
  "error.backend.googleAppsNoCredits":
    "{service} متوقف شد: این سرور اعتبار کافی برای فراخوانی‌های بیشتر برنامه‌های Google ندارد. مالک یا مدیر می‌تواند در تنظیمات سرور > برنامه‌های Google اعتبار بخرد.",
  "error.backend.googleAppsBuyOnComputer":
    "{service} متوقف شد: این سرور از فراخوانی‌های رایگان برنامه‌های Google در این ماه استفاده کرده و اعتبار کافی برای فراخوانی‌های بیشتر ندارد. فراخوانی‌های رایگان جدید ماه آینده شروع می‌شوند. روی رایانه، مالک یا مدیر می‌تواند در تنظیمات سرور > برنامه‌های Google اعتبار بخرد.",
  "error.backend.googleAppsCreditsUnavailable":
    "OpenBot اکنون نمی‌تواند برای فراخوانی‌های {service} اعتبار دریافت کند. بعداً دوباره تلاش کنید.",
  "error.backend.googleAppsMonthlyLimit":
    "این سرور دیگر فراخوانی پولی برای برنامه‌های Google در این ماه ندارد. اعتبار اضافه کنید و دوباره تلاش کنید.",
  "error.backend.googleCalendarWithheld":
    "Google این درخواست را رد کرد: یکی از قوانین حفاظت از داده‌های Google از یک یا چند تقویم یا رویداد موجود در آن محافظت می‌کند. OpenBot نمی‌تواند این قانون را تغییر دهد. برای خواندن رویدادها، فقط با تقویم اصلی یا بازه زمانی کوتاه‌تر دوباره تلاش کنید.",
  "error.backend.mcpSignInAppRefused":
    "سرور ورود برنامه ورود این سرور را نپذیرفت. شناسه کلاینت و کلید محرمانه کلاینت برنامه ورود را بررسی کنید و دوباره وارد شوید.",
  "error.backend.mcpSignInAppSecretMissing":
    "سرور ورود به یک کلید محرمانه کلاینت نیاز دارد. کلید محرمانه کلاینت را در برنامه ورود این سرور وارد کنید و دوباره وارد شوید.",
  "error.backend.mcpCommandNotFound": "دستور پیدا نشد: {command}",
  "error.backend.mcpPaperDesktopMissing":
    "OpenBot نتوانست Paper را پیدا کند. Paper Desktop را روی رایانه‌ای که OpenBot روی آن اجرا می‌شود نصب کنید. Paper Desktop را اجرا کنید، یک فایل باز کنید و دوباره متصل شوید. یا برنامه Paper Cloud را متصل کنید که بدون Paper Desktop کار می‌کند.",
  "error.backend.mcpProviderLimit":
    "این عامل فقط می‌تواند از تعداد محدودی سرور MCP استفاده کند. برای استفاده از این سرور، یکی از سرورهای MCP را که عامل نیاز ندارد خاموش کنید.",
  "error.backend.mcpWorkingDirectoryConfined":
    "عاملی با دسترسی «فقط فضای کار» نمی‌تواند سرور MCP را در یک پوشه کاری اجرا کند. پوشه کاری سرور را پاک کنید یا در تنظیمات عامل «دسترسی کامل» را انتخاب کنید.",
  "error.backend.mcpRegistrationRefused":
    "سرور ورود هنوز OpenBot را به‌عنوان یک برنامه نمی‌پذیرد. مشکل از حساب شما نیست. از روش دیگری مانند سرور MCP محلی برای اتصال استفاده کنید.",
  "error.backend.mcpRegistrationUnavailable":
    "سرور ورود نمی‌تواند OpenBot را به‌عنوان یک برنامه ثبت کند. مشکل از حساب شما نیست. برای اتصال، این سرور را در «فروشگاه»، بخش «برنامه‌ها» ذخیره کنید و سپس یک برنامه ورود به آن اضافه کنید.",
  "error.backend.mcpSignInAppNeeded":
    "سرور ورود نمی‌تواند OpenBot را به‌عنوان یک برنامه ثبت کند. مشکل از حساب شما نیست. برای اتصال، این سرور را در «فروشگاه»، بخش «برنامه‌ها» باز کنید، روی «آزمایش اتصال» بزنید و سپس یک برنامه ورود اضافه کنید.",
  "error.backend.mcpSignInAbandonedGeneric": "ورود رها شد.",
  "error.backend.mcpSignInForgotten": "ورود MCP در حین اجرا فراموش شد.",
  "error.backend.mcpSignInAbandoned": "ورود MCP رها شد.",
  "error.backend.mcpSignInNoBrowser": "این ورود MCP نمی‌تواند مرورگر را باز کند.",
  "error.backend.mcpSignInNotWebPage": "نشانی ورود یک صفحه وب نیست.",
  "error.backend.mcpSignInRequired": "این سرور از شما می‌خواهد وارد شوید. برای ادامه در مرورگر، «ورود» را انتخاب کنید.",
  "error.backend.mcpSignInOnHost": "این سرور نیاز به ورود دارد. در OpenBot روی رایانه میزبان وارد آن شوید.",
  "error.backend.mcpSignInRenewalUnreached":
    "OpenBot اکنون نتوانست ورود این سرور را تمدید کند، زیرا سرویس ورود آن پاسخ نداد. شما همچنان وارد حساب هستید. چند دقیقه دیگر دوباره تلاش کنید.",
  "error.backend.mcpSignInNeedsHttps":
    "این سرور نیاز به ورود دارد و OpenBot فقط از طریق https وارد می‌شود. URL را به {url} تغییر دهید.",
  "error.backend.mcpSignInOtherAddress":
    "این سرور فقط در نشانی {url} وارد می‌شود. URL را به این نشانی تغییر دهید و دوباره وارد شوید.",
  "error.backend.mcpSignInCancelled": "ورود لغو شد.",
  "error.backend.mcpSignInTimedOut": "ورود در مرورگر تکمیل نشد.",
  "error.backend.mcpSignInReturnTaken":
    "برنامه دیگری روی این رایانه مسیر بازگشت از صفحه ورود را مسدود کرده است. سایر نسخه‌های OpenBot را ببندید، OpenBot را راه‌اندازی مجدد کنید و دوباره وارد شوید. همچنین می‌توانید از برنامه تلفن OpenBot یا openbot.run/app وارد شوید.",
  "error.backend.mcpSignInRefused": "صفحه ورود دسترسی را رد کرد. دوباره وارد شوید.",
  "error.backend.mcpSignInResponseTimedOut": "پاسخ ورود به‌موقع نرسید.",
  "error.backend.mcpSignInMetadataUnreadable":
    "OpenBot نتوانست اطلاعات ورود این سرور را بخواند. نشانی سرور را بررسی کنید و دوباره تلاش کنید.",
  "error.backend.mcpSignInAnswerUnreadable":
    "سرور ورود پاسخی فرستاد که OpenBot نمی‌تواند آن را بخواند. اگر این سرویس کلید API یا توکن می‌دهد، آن را به تنظیمات این سرور اضافه کنید و اتصال را دوباره آزمایش کنید.",
  "error.backend.mcpSignInMetadataInvalid":
    "این سرور اطلاعات ورودی فرستاد که OpenBot نمی‌تواند از آن استفاده کند. احتمالاً سرور نشانی خودش را نمی‌داند: در برنامه‌ای که سرور را اجرا می‌کند، URL آن را تنظیم کنید و دوباره وارد شوید. یا اگر این سرویس کلید API یا توکن می‌دهد، آن را در بخش «هدرها» اضافه کنید و اتصال را دوباره آزمایش کنید.",
  "error.backend.mcpServerExited": "سرور پیش از پاسخ دادن متوقف شد. برای دیدن خطای آن، دستور را در ترمینال اجرا کنید.",
  "error.backend.mcpServerExitedWithOutput": "سرور پیش از پاسخ دادن متوقف شد. خروجی آن: {detail}",
  "error.backend.mcpServerExitedWithCode": "سرور با کد خروج {code} پیش از پاسخ دادن متوقف شد. خروجی آن: {detail}",
  "error.backend.mcpServerExitedSilentlyWithCode":
    "سرور با کد خروج {code} پیش از پاسخ دادن متوقف شد و هیچ متن خطایی ننوشت. OpenBot آن را با متغیرهای محیطی کمتری نسبت به ترمینال و نه در پوشه ترمینال اجرا می‌کند. اگر به متغیری مانند کلید API نیاز دارد، نام متغیر را در بخش «انتقال متغیرهای محیطی» اضافه کنید تا سرور مقدار آن را از رایانه‌ای که OpenBot را اجرا می‌کند دریافت کند. اگر فایل‌ها را از یک پوشه می‌خواند، «پوشه کاری» را روی آن پوشه تنظیم کنید؛ در این صورت فقط عامل‌های Claude و Codex این سرور را دریافت می‌کنند.",
  "error.backend.mcpServerDownloadFailed":
    "سرور راه‌اندازی نشد، زیرا دانلود آن ناموفق بود. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.",
  "error.backend.mcpServerCaFileUnusable":
    "سرور راه‌اندازی نشد، زیرا فایل گواهی {path} وجود ندارد یا نامعتبر است. خط cafile را در فایل .npmrc یا .bunfig.toml موجود در پوشه اصلی کاربر روی رایانه‌ای که OpenBot را اجرا می‌کند اصلاح یا حذف کنید و دوباره تلاش کنید.",
  "error.backend.mcpServerFailedToStart": "سرور راه‌اندازی نشد: {reason}",
  "error.backend.mcpServerProgramMissing":
    "OpenBot نتوانست سرور MCP به نام {name} را راه‌اندازی کند، زیرا برنامه آن روی رایانه‌ای که OpenBot را اجرا می‌کند نصب نیست. برنامه‌ای که {name} را ارائه می‌دهد روی آن رایانه نصب کنید، یا {name} را در «فروشگاه»، بخش «برنامه‌ها» خاموش کنید.",
  "error.backend.mcpServerToolNameUnsupported":
    "{provider} نمی‌تواند از سرور MCP به نام {name} استفاده کند، زیرا نام ابزار {tool} را نمی‌پذیرد. سایر ارائه‌دهندگان همچنان می‌توانند از {name} استفاده کنند.",
  "error.backend.mcpServerToolSchemaUnsupported":
    "{provider} نمی‌تواند از سرور MCP به نام {name} استفاده کند، زیرا ابزار {tool} قالب ورودی‌ای دارد که {provider} از آن پشتیبانی نمی‌کند. عامل‌های {provider} بدون {name} کار می‌کنند. عامل‌های دارای ارائه‌دهندگان دیگر همچنان می‌توانند از آن استفاده کنند.",
  "error.backend.mcpServerToolCheckPending":
    "عامل‌های {provider} در این چت از سرور MCP به نام {name} استفاده نمی‌کنند، زیرا {name} فهرست ابزارهای خود را به‌موقع ارسال نکرد. چت‌های بعدی پس از آنکه OpenBot ابزارهای {name} را بررسی کرد، می‌توانند از آن استفاده کنند.",
  "error.backend.mcpServerStartAbandoned":
    "{provider} پیش از راه‌اندازی سرور از انتظار دست کشید، بنابراین عامل‌های آن ابزارهای این سرور را دریافت نمی‌کنند.",
  "error.backend.mcpServerStoppedDuringCall": "سرور MCP پیش از پاسخ به این فراخوانی متوقف شد.",
  "error.backend.mcpToolSchemaRefused":
    "ابزار {tool} آن قالب ورودی‌ای دارد که این ارائه‌دهنده نمی‌تواند بخواند. عامل‌های سایر ارائه‌دهندگان همچنان این سرور را دریافت می‌کنند.",
  "error.backend.mcpServerToolFormatRefusedByModel":
    "مدل عامل OpenCode نمی‌تواند قالب ورودی ابزار {tool} از {name} را بخواند، بنابراین عامل در آن چت بدون {name} کار می‌کند. برای استفاده از {name}، مدل دیگری انتخاب کنید و چت جدیدی شروع کنید.",
  "error.backend.mcpServerSignInForProvider":
    "{provider} نتوانست از سرور MCP به نام {name} استفاده کند، زیرا سرور نیاز به ورود دارد. {name} را در «فروشگاه»، بخش «برنامه‌ها» باز کنید و «ورود» را انتخاب کنید.",
  "error.backend.mcpServerKeyForProvider":
    "{provider} نتوانست از سرور MCP به نام {name} استفاده کند، زیرا سرور نیاز به کلید دارد. {name} را در «فروشگاه»، بخش «برنامه‌ها» باز کنید، «ویرایش» را انتخاب کنید و کلید صحیح را در بخش «هدرها» وارد کنید.",
  "error.backend.mcpServerFailedForProvider":
    "{provider} نتوانست سرور MCP به نام {name} را راه‌اندازی کند. {name} را در «فروشگاه»، بخش «برنامه‌ها» باز کنید و برای دیدن علت، «آزمایش اتصال» را انتخاب کنید.",
  "error.backend.mcpServerFailedInProvider":
    "{provider} نتوانست سرور MCP به نام {name} را راه‌اندازی کند. ابزارهای آن در دسترس {provider} نیستند. چون {provider} سرور را خودش راه‌اندازی می‌کند، ممکن است آزمایش اتصال در OpenBot موفق شود. برای تلاش دوباره چت جدیدی شروع کنید.",
  "error.backend.mcpServerRateLimitedInProvider":
    "{provider} نتوانست سرور MCP به نام {name} را راه‌اندازی کند، زیرا سرور درخواست‌های بیش از حدی دریافت کرده است. چند دقیقه صبر کنید و برای تلاش دوباره چت جدیدی شروع کنید.",
  "error.backend.mcpServerTimedOutInProvider":
    "{provider} نتوانست سرور MCP به نام {name} را راه‌اندازی کند، زیرا سرور به‌موقع پاسخ نداد. برای تلاش دوباره چت جدیدی شروع کنید.",
  "error.backend.mcpServerUnavailableInProvider":
    "{provider} نتوانست سرور MCP به نام {name} را راه‌اندازی کند، زیرا سرور اکنون در دسترس نیست. چند دقیقه صبر کنید و برای تلاش دوباره چت جدیدی شروع کنید.",
  "error.backend.mcpServerUnreachableInProvider":
    "{provider} نتوانست به سرور MCP به نام {name} دسترسی پیدا کند. {name} را در «فروشگاه»، بخش «برنامه‌ها» باز کنید و مطمئن شوید نشانی آن درست است و سرور در حال اجرا است. سپس برای تلاش دوباره چت جدیدی شروع کنید.",
  "error.backend.mcpServerProgramNotFoundForProvider":
    "{provider} نتوانست سرور MCP به نام {name} را راه‌اندازی کند، زیرا OpenBot نتوانست برنامه آن را پیدا کند. برای تلاش دوباره چت جدیدی شروع کنید. اگر باز هم راه‌اندازی نشد، {name} را در «فروشگاه»، بخش «برنامه‌ها» باز کنید، «ویرایش» را انتخاب کنید و دستور آن را بررسی کنید.",
  "error.backend.mcpServerNameConflictForProvider":
    "{provider} نمی‌تواند از سرور MCP به نام {name} استفاده کند، زیرا سرور MCP دیگری برای {provider} همان نام را دارد. {name} را در «فروشگاه»، بخش «برنامه‌ها» باز کنید، «ویرایش» را انتخاب کنید و نام دیگری به آن بدهید.",
  "error.backend.mcpServerWorkingDirectoryForProvider":
    "{provider} نمی‌تواند سرور MCP به نام {name} را راه‌اندازی کند، زیرا {provider} نمی‌تواند سروری را در یک پوشه کاری اجرا کند. عامل‌های دارای ارائه‌دهندگان دیگر همچنان می‌توانند از {name} استفاده کنند.",
  "error.backend.mcpServerWorkingDirectoryConfinedForProvider":
    "{provider} نتوانست سرور MCP به نام {name} را راه‌اندازی کند، زیرا عاملی با دسترسی «فقط فضای کار» نمی‌تواند سرور MCP را در یک پوشه کاری اجرا کند. پوشه کاری {name} را پاک کنید یا در تنظیمات عامل «دسترسی کامل» را انتخاب کنید.",
  "error.backend.mcpServerOverLimitForProvider":
    "عامل‌های {provider} سرور MCP به نام {name} را دریافت نمی‌کنند، زیرا فقط می‌توانند از تعداد محدودی سرور MCP استفاده کنند. برای استفاده از {name}، یکی از سرورهای MCP را که عامل‌ها به آن نیاز ندارند خاموش کنید.",
  "error.backend.mcpServerConnectionForProvider":
    "{provider} نتوانست از سرور MCP به نام {name} استفاده کند، زیرا OpenBot نتوانست اتصال آن را آماده کند. OpenBot را راه‌اندازی مجدد کنید و دوباره تلاش کنید.",
  "error.backend.githubToolsNotStarted":
    "{provider} نتوانست ابزارهای GitHub را دریافت کند، زیرا GitHub پاسخ نداد. GitHub را در «فروشگاه»، بخش «برنامه‌ها» باز کنید و اگر از شما خواست، دوباره آن را متصل کنید. سپس برای تلاش دوباره چت جدیدی شروع کنید.",
  "error.backend.computerUseNotStarted":
    "{provider} نتوانست کنترل رایانه را راه‌اندازی کند، بنابراین عامل‌ها اکنون نمی‌توانند از برنامه‌های دیگر استفاده کنند. برای تلاش دوباره چت جدیدی شروع کنید. اگر دوباره ناموفق بود، OpenBot را راه‌اندازی مجدد کنید و تنظیمات آن را در تنظیمات > کنترل رایانه بررسی کنید.",
  "error.backend.mcpAppReconnect":
    "{name} در ChatGPT از شما می‌خواهد دوباره وارد شوید. {name} را در ChatGPT دوباره متصل کنید، سپس دوباره از عامل بخواهید.",
  "error.backend.mcpAppNeedsAccess":
    "عامل دسترسی لازم به {name} در ChatGPT را ندارد. {name} را در ChatGPT متصل کنید، سپس دوباره از عامل بخواهید.",
  "error.backend.mcpAppAutoReview":
    "این برنامه ChatGPT زمانی که عامل دارای دسترسی «ابتدا بپرس» یا «دسترسی کامل» است اجرا نمی‌شود. این برنامه به بررسی تأیید خودکار Codex نیاز دارد که OpenBot هنوز از آن پشتیبانی نمی‌کند. می‌توانید در تنظیمات عامل، دسترسی را روی «فقط فضای کار» بگذارید و دوباره از عامل بخواهید.",
  "error.backend.mcpServerSignInPage":
    "سرور MCP به نام {name} از شما خواست در یک صفحه وب وارد شوید. OpenBot این صفحه را برای یک سرور باز نمی‌کند، بنابراین درخواست را رد کرد. {name} را در «فروشگاه»، بخش «برنامه‌ها» باز کنید و وارد شوید، سپس دوباره از عامل بخواهید.",
  "error.backend.mcpServerRequestDeclined":
    "سرور MCP به نام {name} چیزی درخواست کرد که OpenBot نمی‌تواند نمایش دهد، بنابراین OpenBot آن را رد کرد.",
  "error.backend.mcpRequestDeclined":
    "یک سرور MCP چیزی درخواست کرد که OpenBot نمی‌تواند نمایش دهد، بنابراین OpenBot آن را رد کرد.",
  "error.backend.mcpOAuthProxyUnavailable":
    "OpenBot نتوانست اتصال ورود محلی خود را برای این سرور راه‌اندازی کند. OpenBot را راه‌اندازی مجدد کنید و دوباره تلاش کنید.",
  "error.backend.mcpOAuthProxyBusy":
    "OpenBot اکنون در حال ارسال درخواست‌های حجیم دیگری به سرورهای MCP است. صبر کنید تا آن‌ها تمام شوند، سپس این درخواست را دوباره بفرستید.",
  "error.backend.mcpOAuthSignInNeeded":
    "اعتبار ورود به این سرور MCP به پایان رسیده است. کاربر باید دوباره در OpenBot وارد آن شود.",
  "error.backend.mcpOAuthRenewalFailed":
    "OpenBot اکنون نتوانست ورود به این سرور MCP را تمدید کند. ورود حفظ می‌شود و درخواست بعدی دوباره تلاش می‌کند. اگر این خطا ادامه داشت، کاربر می‌تواند در OpenBot از سرور خارج شود و دوباره وارد شود.",
  "error.backend.mcpOAuthRequestRefused":
    "سرور MCP این درخواست را رد کرد، اما ورود به آن همچنان فعال است. احتمالاً حساب نمی‌تواند از این ابزار استفاده کند، یا ورود همه دسترسی‌های لازم را نداده است. کاربر می‌تواند طرح و دسترسی‌های حساب را در آن سرویس بررسی کند، یا در OpenBot دوباره وارد سرور شود و همه دسترسی‌های درخواستی را بدهد.",
  "error.backend.mcpOAuthRequestTooLarge":
    "این درخواست برای ارسال از طریق OpenBot به سرور MCP بیش از حد بزرگ است. OpenBot در هر درخواست حداکثر {limit} MB ارسال می‌کند و یک فایل درون درخواست حدود یک‌سوم بزرگ‌تر از اندازه آن روی دیسک است. به کاربر بگویید از فایل کوچک‌تری استفاده کند یا فایل را در وب‌سایت سرویس بارگذاری کند.",
  "error.backend.mcpOAuthScopeNeeded":
    "سرور MCP برای این درخواست به دسترسی بیشتری نسبت به دسترسی فعلی ورود نیاز دارد. ورود برای سایر ابزارها حفظ می‌شود. کاربر باید در OpenBot دوباره وارد سرور شود و دسترسی‌های درخواستی را بدهد.",
  "error.backend.mcpApprovalDeclined":
    "کاربر این کار را در OpenBot تأیید نکرد، بنابراین برنامه آن را انجام نداد. مگر اینکه کاربر خودش بخواهد، دوباره آن را امتحان نکنید.",
  "error.backend.mcpApprovalClosed":
    "درخواست تأیید برای این کار پیش از پاسخ کاربر بسته شد، بنابراین برنامه آن را انجام نداد. پیش از تلاش دوباره از کاربر بپرسید.",
  "error.backend.mcpApprovalNobodyAnswers":
    "این برنامه برای انجام این کار نیاز به تأیید کاربر دارد، اما هیچ‌کس در این گفت‌وگو نمی‌تواند به درخواست تأیید پاسخ دهد؛ مثلاً در گفت‌وگوی یک برنامه چت یا وقتی OpenBot نمی‌تواند تشخیص دهد کدام چت این فراخوانی را انجام داده است. برنامه این کار را انجام نداد. از کاربر بخواهید این کار را در یک چت OpenBot یا در خود برنامه انجام دهد.",
  "error.backend.googleItemsWithheld":
    "Google یک یا چند مورد را به‌دلیل یکی از قوانین حفاظت از داده از این نتیجه پنهان کرد و هیچ تأییدی آن‌ها را آزاد نکرد. این به آن معنا نیست که نتیجه‌ای مطابقت نداشته است. به کاربر اطلاع دهید که برخی موارد نمایش داده نشده‌اند. مگر اینکه کاربر بخواهد، دوباره تلاش نکنید. در یک چت OpenBot، Google می‌تواند از کاربر درخواست تأیید کند، اما ممکن است همچنان به‌دلیل قانون سازمان او مواردی را پنهان نگه دارد. کاربر می‌تواند این موارد را در برنامه Google باز کند.",
  "error.backend.mcpOAuthScopeUnavailable":
    "سرور MCP برای این درخواست به دسترسی بیشتری نسبت به آنچه ورود Google در OpenBot می‌تواند بدهد نیاز دارد. ورود برای سایر ابزارها حفظ می‌شود و ورود جدید هم این دسترسی را نمی‌دهد. کاربر می‌تواند این کار را در خود برنامه، مثلاً در صفحه وب آن انجام دهد، یا برنامه ورود اختصاصی خودش را برای این سرور در OpenBot ذخیره کند.",
  "error.backend.mcpApprovalUnavailable":
    "این برنامه برای این کار نیاز به تأیید کاربر دارد، اما این عامل هنوز نمی‌تواند درخواست تأیید را نمایش دهد. چیزی تغییر نکرد. کاربر می‌تواند این کار را در خود برنامه، مثلاً در صفحه وب آن انجام دهد.",
  "error.backend.mcpServerUnreachable": "OpenBot نتوانست به سرور دسترسی پیدا کند. URL و شبکه خود را بررسی کنید.",
  "error.backend.mcpServerCertificateUntrusted":
    "OpenBot به گواهی امنیتی این سرور اعتماد ندارد. مطمئن شوید رایانه‌ای که OpenBot را اجرا می‌کند به آن اعتماد دارد. اگر پس از راه‌اندازی OpenBot به آن اعتماد دادید، OpenBot را روی آن رایانه ببندید و دوباره باز کنید.",
  "error.backend.mcpLocalServerOff":
    "هیچ سروری در نشانی {address} روی این رایانه پاسخ نمی‌دهد. سرور را اجرا کنید یا در برنامه‌ای که آن را مدیریت می‌کند روشن کنید، سپس دوباره تلاش کنید.",
  "error.backend.mcpServerBlocked":
    "این رایانه اتصال به سرور را مسدود کرد. فایروال یا نرم‌افزار امنیتی خود را بررسی کنید و دوباره تلاش کنید.",
  "error.backend.mcpServerCookieCheck":
    "این سرور نیاز به یک بررسی مرورگر دارد که کوکی تنظیم می‌کند. OpenBot نمی‌تواند این کوکی را نگه دارد و بنابراین نمی‌تواند متصل شود. از مالک سرور بخواهید این بررسی را برای این نشانی بردارد یا از نشانی دیگری استفاده کنید.",
  "error.backend.mcpServerIncompatible":
    "پاسخی از این نشانی دریافت شد، اما به‌عنوان یک سرور MCP روی Streamable HTTP نبود. URL را بررسی کنید و برنامه‌ای را که سرور را اجرا می‌کند به‌روزرسانی کنید.",
  "error.backend.mcpServerKeyNotAccepted": "سرور کلید API را نپذیرفت. کلید را بررسی کنید و دوباره تلاش کنید.",
  "error.backend.mcpRemoteBridge":
    "{reason} این دستور پل mcp-remote را اجرا می‌کند. به‌جای آن، Streamable HTTP را با URL زیر انتخاب کنید تا OpenBot شما را وارد حساب کند: {url}",
  "error.backend.oauthNotHttps":
    "نقطه پایانی OAuth به نشانی {origin} از https استفاده نمی‌کند، بنابراین اطلاعات احراز هویت ارسال نشد.",
  "error.backend.oauthTooManyRedirects": "نقطه پایانی OAuth بیش از حد تغییر مسیر داد.",
  "error.backend.oauthRedirectOrigin":
    "نقطه پایانی OAuth به {origin} تغییر مسیر داد، بنابراین اطلاعات احراز هویت هدایت نشد.",
  "error.backend.oauthTimedOut": "پاسخی از نقطه پایانی OAuth به نشانی {origin} به‌موقع دریافت نشد.",
  "error.backend.oauthResponseTooLarge": "نقطه پایانی OAuth به نشانی {origin} پاسخی بیش از حد بزرگ ارسال کرد.",
  "error.backend.oauthResponseUnreadable": "پاسخ نقطه پایانی OAuth به نشانی {origin} قابل خواندن نبود.",
  "error.backend.mcpOAuthPrivateEndpoint":
    "نقطه پایانی OAuth به نشانی {origin} در یک شبکه خصوصی است، اما سرور MCP عمومی است؛ بنابراین اطلاعات احراز هویت ارسال نشد.",
  "error.backend.sidebarSectionLimit": "یک سرور حداکثر می‌تواند {limit} بخش نوار کناری داشته باشد.",
  "error.backend.sectionNameRequired": "نام بخش الزامی است.",
  "error.backend.sectionNameTooLong": "نام بخش بیش از حد طولانی است.",
  "error.backend.sidebarFolderTooDeep": "پوشه‌ها حداکثر می‌توانند سه سطح عمق داشته باشند.",
  "error.backend.sidebarFolderMoveInvalid": "این پوشه نمی‌تواند به آنجا منتقل شود.",
  "error.backend.libraryFolderName": "نام پوشه باید بین 1 تا {limit} کاراکتر باشد.",
  "error.backend.libraryFolderLimit": "یک سرور حداکثر می‌تواند {limit} پوشه کتابخانه داشته باشد.",
  "error.backend.libraryFolderFileLimit": "تعداد فایل‌های درون پوشه‌های کتابخانه بیش از حد است.",
  "error.backend.libraryFolderTooDeep": "پوشه‌های کتابخانه حداکثر می‌توانند {limit} سطح عمق داشته باشند.",
  "error.backend.libraryFolderGone": "پوشه وجود ندارد یا قبلاً حذف شده است.",
  "error.backend.libraryFolderOtherAgent": "یک فایل فقط می‌تواند در پوشه‌ای از عامل خودش قرار گیرد.",
  "error.backend.libraryFolderMoveInvalid": "این پوشه نمی‌تواند به آنجا منتقل شود.",
  "error.backend.dashboardCardLimit": "داشبورد حداکثر می‌تواند {limit} کارت داشته باشد.",
  "error.backend.dashboardCardGone": "کارت وجود ندارد یا قبلاً برداشته شده است.",
  "error.backend.customWidgetLimit": "این سرور حداکثر می‌تواند {limit} ویجت صفحه اصلی داشته باشد.",
  "error.backend.customWidgetGone": "ویجت وجود ندارد یا قبلاً برداشته شده است.",
  "error.backend.customWidgetPictureGone": "تصویر ویجت وجود ندارد یا قبلاً جایگزین شده است.",
  "error.backend.dashboardCardSize": "کارت نمی‌تواند این اندازه را داشته باشد.",
  "error.backend.dashboardChart": "نمودار روی کارت معتبر نیست.",
  "error.backend.dashboardContent": "عنوان یا محتوای کارت خالی یا بیش از حد طولانی است.",
  "error.backend.dashboardRefresh": "به‌روزرسانی خودکار به یک دستور و یک بازه زمانی بین 10 ثانیه تا 1 روز نیاز دارد.",
  "error.backend.dashboardPageLimit": "داشبورد حداکثر می‌تواند {limit} صفحه داشته باشد.",
  "error.backend.dashboardPageGone": "صفحه وجود ندارد یا قبلاً برداشته شده است.",
  "error.backend.dashboardPagePublishUnavailable": "برای انتشار یک صفحه وارد OpenBot شوید.",
  "error.backend.dashboardPageContent":
    "عنوان یا متن صفحه خالی یا بیش از حد طولانی است، یا منابع یا روتین آن معتبر نیستند.",
  "error.backend.dashboardPageMasked":
    "OpenBot هنگام نمایش صفحه، اطلاعات محرمانه را پنهان می‌کند و در اینجا بخشی از متن {field} را در خط {line}، ستون {column} پنهان می‌کند. ممکن است یک رمز عبور، PIN یا کلید ذخیره‌شده بخشی از یک کلمه یا رنگ باشد، یا فیلدی در آنجا نامی محرمانه مثل key داشته باشد. آن بخش را تغییر دهید و صفحه را دوباره بنویسید.",
  "error.backend.workflowFolderLimit": "یک سرور حداکثر می‌تواند {limit} پوشه گردش کار داشته باشد.",
  "error.backend.workflowFolderPlacementLimit": "تعداد گردش کارهای درون پوشه‌ها بیش از حد است.",
  "error.backend.sectionNameDuplicate": "نام بخش‌ها باید یکتا باشد.",
  "error.backend.directMessageRequired": "ابتدا پیامی بنویسید.",
  "error.backend.directMessageTooLong": "یک پیام مستقیم حداکثر می‌تواند {limit} کاراکتر داشته باشد.",
  "error.backend.directMessageSelf": "نمی‌توانید به خودتان پیام مستقیم بفرستید.",
  "error.backend.readBoundaryUnavailable": "محدوده خواندن دیگر در دسترس نیست.",
  "error.backend.sharedFileOutside": "فایل اشتراکی باید داخل پوشه اشتراکی باشد.",
  "error.backend.sharedPathIsFolder": "مسیر اشتراکی یک پوشه است، نه یک فایل.",
  "error.backend.pathIsFolder":
    "این لینک به یک پوشه اشاره می‌کند، نه یک فایل. از عامل لینک یک فایل داخل این پوشه را بخواهید.",
  "error.backend.spreadsheetTooLarge":
    "این فایل صفحه‌گسترده برای ویرایش در اینجا بیش از حد بزرگ است. آن را در برنامه دیگری باز کنید.",
  "error.backend.spreadsheetSheetMissing": "این برگه دیگر در فایل صفحه‌گسترده وجود ندارد. فایل را دوباره باز کنید.",
  "error.backend.spreadsheetEditFailed": "OpenBot نتوانست این فایل صفحه‌گسترده را تغییر دهد.",
  "error.backend.sharedPathNotFile": "مسیر اشتراکی یک فایل نیست.",
  "error.backend.workspaceFileOutside": "فایل فضای کار باید داخل فضای کار عامل باشد.",
  "error.backend.workspacePathNotFile": "مسیر فضای کار یک فایل نیست.",
  "error.backend.workspacePathNotDirectory": "مسیر فضای کار یک پوشه نیست.",
  "error.backend.workspacePathMissing": "در مسیر {path} از فضای کار عامل {root} چیزی وجود ندارد.",
  "error.backend.workspacePathMissingForMember": "در مسیر {path} از فضای کار عامل چیزی وجود ندارد.",
  "error.backend.useChannelTaskControls": "برای این واگذاری از کنترل‌های کار کانال استفاده کنید.",
  "error.backend.editFinished": "این ویرایش قبلاً تمام شده است.",
  "error.backend.editCancelled": "این ویرایش لغو شد، بنابراین پیام متن اصلی خود را حفظ می‌کند.",
  "error.backend.editSaved": "این ویرایش قبلاً ذخیره شده است.",
  "error.backend.editSavedDifferent": "این ویرایش قبلاً با محتوای متفاوتی ذخیره شده است. تغییرات شما ذخیره نشد.",
  "error.backend.useChannelTaskControlsWork": "برای کارهای کانال از کنترل‌های کار کانال استفاده کنید.",
  "error.backend.steerTurnChanged": "نوبت فعال پیش از هدایت این پیام تغییر کرد.",
  "error.backend.steerUnsupported": "این ارائه‌دهنده نمی‌تواند یک نوبت در حال اجرا را هدایت کند. پیام شما در صف می‌ماند.",
  "error.backend.steerRoutineRun":
    "اکنون یک روتین در حال اجرا است. پیام شما در صف می‌ماند و پس از پایان روتین شروع می‌شود.",
  "error.backend.steerQueuedOnly": "فقط پیام‌های در صف را می‌توان هدایت کرد.",
  "error.backend.promptInactive": "این پرامپت دیگر فعال نیست.",
  "error.backend.promptAnswerMismatch": "پاسخ پرامپت با هیچ پرسش فعالی مطابقت ندارد.",
  "error.backend.promptChoiceOnly": "این پرسش فقط گزینه‌های فهرست‌شده خود را می‌پذیرد. با یکی از آن‌ها پاسخ دهید.",
  "error.backend.uiBlockAnswerInvalid": "این پاسخ با بلوک عامل سازگار نیست.",
  "error.backend.uiBlockActionNotAllowed": "فقط مالک سرور یا یک مدیر می‌تواند این اقدام را انتخاب کند.",
  "error.backend.approvalInactive": "این تأیید دیگر فعال نیست.",
  "error.backend.approvalOwnerOnly": "فقط مالک سرور می‌تواند این کار را تأیید کند.",
  "error.backend.feedbackNeedsPhone":
    "فقط برنامه تلفن OpenBot می‌تواند این گزارش را ارسال کند، زیرا نسخه و گزارش پشتیبانی تلفن را پیوست می‌کند. این چت را روی تلفن باز کنید. اگر این پیام را آنجا هم دیدید، برنامه تلفن را به‌روزرسانی کنید.",
  "error.backend.takeoverInactive": "این کنترل مرورگر دیگر فعال نیست.",
  "error.backend.authSubmitting": "ارسال احراز هویت در حال انجام است.",
  "error.backend.apiKeyListFailed": "OpenBot نتوانست کلیدهای API ذخیره‌شده را بخواند.",
  "error.backend.apiKeySaveFailed": "OpenBot نتوانست کلید API را ذخیره کند. دوباره تلاش کنید.",
  "error.backend.apiKeySaving": "کلید API همین حالا در حال ذخیره است.",
  "error.backend.apiKeyAnswerUnreadable":
    "OpenBot نتوانست کلید API را بخواند. کلیدی با حداکثر 8,000 کاراکتر وارد کنید و مشخص کنید چه کسانی می‌توانند از آن استفاده کنند.",
  "error.backend.vaultItemSaving": "مورد خزانه همین حالا در حال ذخیره است.",
  "error.backend.authRequestInactive": "این درخواست احراز هویت امن دیگر فعال نیست.",
  "error.backend.secureAuthUnavailable": "احراز هویت امن در دسترس نیست.",
  "error.backend.browserUrlRequired": "URL مرورگر الزامی است.",
  "error.backend.browserUrlTooLong": "URL مرورگر بیش از حد طولانی است.",
  "error.backend.browserTabLimit": "مرورگر حداکثر می‌تواند {limit} تب باز داشته باشد.",
  "error.backend.browserProfileMissing":
    "نمایه مرورگر این عامل دیگر وجود ندارد. نمایه دیگری در تنظیمات عامل انتخاب کنید.",
  "error.backend.browserProfileNotFound": "این نمایه مرورگر دیگر وجود ندارد.",
  "error.backend.browserProfileNameTaken": "نمایه مرورگری با این نام قبلاً وجود دارد.",
  "error.backend.browserSessionInUse": "یک تب هنوز از این نشست مرورگر استفاده می‌کند. دوباره تلاش کنید.",
  "error.backend.browserProfileLimit": "حداکثر می‌توانید {limit} نمایه مرورگر داشته باشید.",
  "error.backend.browserProxyNotFound": "این پروکسی دیگر وجود ندارد.",
  "error.backend.browserProxyAddressInvalid":
    "یک نشانی پروکسی مانند socks5://host:1080 یا http://user:password@host:3128 وارد کنید.",
  "error.backend.browserProxyLimit": "حداکثر می‌توانید {limit} پروکسی داشته باشید.",
  "error.backend.browserProxyTaken": "پروکسی‌ای با این نشانی قبلاً وجود دارد.",
  "error.backend.browserProxyChanged":
    "این پروکسی پس از آنکه آن را باز کردید تغییر کرد. دوباره آن را بررسی کنید و تلاش کنید.",
  "error.backend.browserProxyUnreachable": "پروکسی {name} پاسخ نمی‌دهد، بنابراین صفحه باز نشد.",
  "error.backend.browserProxySignInRefused": "پروکسی {name} ورود را رد کرد، بنابراین صفحه باز نشد.",
  "error.backend.browserSystemProxyFailed":
    "پروکسی تنظیم‌شده روی رایانه‌ای که OpenBot را اجرا می‌کند پاسخ نمی‌دهد یا اتصال را رد کرد، بنابراین صفحه باز نشد. تنظیمات پروکسی آن رایانه را بررسی کنید.",
  "error.backend.browserSystemProxyOrSiteClosed":
    "سایت یا پروکسی تنظیم‌شده روی رایانه‌ای که OpenBot را اجرا می‌کند اتصال را بدون پاسخ بست، بنابراین صفحه باز نشد. اگر هیچ سایتی باز نمی‌شود، تنظیمات پروکسی آن رایانه را بررسی کنید.",
  "error.backend.browserProfileProxyOrSiteClosed":
    "سایت یا پروکسی این نمایه مرورگر اتصال را بدون پاسخ بست، بنابراین صفحه باز نشد. اگر هیچ سایتی باز نمی‌شود، پروکسی نمایه را بررسی کنید.",
  "error.backend.browserProxyComputerUnreachable":
    "رایانه‌ای که این نمایه از آن استفاده می‌کند پاسخ نمی‌دهد، بنابراین صفحه باز نشد.",
  "error.backend.browserProxyMemberComputerOffline":
    "رایانه {name} آفلاین است، بنابراین صفحه باز نشد. OpenBot را روی آن رایانه باز کنید. مالک یا مدیر همچنین می‌تواند پروکسی این نمایه مرورگر را روی «خودکار» تغییر دهد.",
  "error.backend.browserProxyComputerOffline":
    "رایانه‌ای که این نمایه از آن استفاده می‌کند آفلاین است، بنابراین صفحه باز نشد. OpenBot را روی آن رایانه باز کنید. مالک یا مدیر همچنین می‌تواند پروکسی این نمایه مرورگر را روی «خودکار» تغییر دهد.",
  "error.backend.browserProxyComputerSiteNotFound":
    "رایانه‌ای که این نمایه از آن استفاده می‌کند نتوانست این سایت را پیدا کند، بنابراین صفحه باز نشد. نشانی را بررسی کنید. اگر هیچ سایتی باز نمی‌شود، اتصال اینترنت آن رایانه را بررسی کنید.",
  "error.backend.browserProxyComputerSiteNoAnswer":
    "این سایت به رایانه‌ای که این نمایه از آن استفاده می‌کند پاسخ نمی‌دهد، بنابراین صفحه باز نشد. بعداً دوباره تلاش کنید. اگر هیچ سایتی باز نمی‌شود، اتصال اینترنت آن رایانه را بررسی کنید.",
  "error.backend.browserProxyComputerLocalAddress":
    "رایانه‌ای که این نمایه از آن استفاده می‌کند فقط سایت‌های عمومی را باز می‌کند. نشانی‌های شبکه محلی را باز نمی‌کند، بنابراین صفحه باز نشد.",
  "error.backend.browserCertificateUntrusted": "گواهی امنیتی این سایت مورد اعتماد نیست، بنابراین صفحه باز نشد.",
  "error.backend.browserPageKeptOpen":
    "این صفحه باز ماند: تغییرات ذخیره‌نشده دارد. آن‌ها را ذخیره کنید یا برای دور ریختنشان تب را ببندید.",
  "error.backend.browserLowMemory":
    "حافظه این سرور کم است، بنابراین مرورگر نمی‌تواند تب دیگری باز کند. یک تب را ببندید یا صبر کنید تا سایر عامل‌ها کارشان تمام شود.",
  "error.backend.browserNoMemory":
    "حافظه این سرور تقریباً پر است، بنابراین مرورگر اکنون نمی‌تواند تب باز کند. صبر کنید تا سایر عامل‌ها کارشان تمام شود، سپس دوباره تلاش کنید.",
  "error.backend.browserProcessLimit":
    "مرورگر نتوانست این صفحه را اجرا کند، احتمالاً چون این سرور به سقف {limit} فرایند و رشته اجرایی رسیده است. از مالک سرور بخواهید آن سقف را افزایش دهد (مثلاً سقف فرایندهای کانتینر آن) و سپس OpenBot را راه‌اندازی مجدد کند. {detail}",
  "error.backend.browserOpenFailed": "باز کردن {url} ممکن نشد: {reason}",
  "error.backend.popupSecureInput":
    "پنجره‌های بازشو هنگام ورودی امن مسدود می‌شوند. ورودی امن را تمام یا لغو کنید، سپس از صفحه دوباره تلاش کنید.",
  "error.backend.popupUnsupportedType":
    "از این نوع پنجره بازشو پشتیبانی نمی‌شود. از یک لینک یا دکمه ورود عادی در صفحه استفاده کنید.",
  "error.backend.popupUnsupportedAddress":
    "این پنجره بازشو از نشانی پشتیبانی‌نشده‌ای استفاده می‌کند. از گزینه ورود HTTP یا HTTPS در صفحه استفاده کنید.",
  "error.backend.popupTabLimit": "سقف تعداد تب‌های مرورگر پر شده است. یک تب را ببندید، سپس از صفحه دوباره تلاش کنید.",
  "error.backend.popupLoadFailed": "پنجره بازشو بارگذاری نشد. ورود را از صفحه اصلی دوباره امتحان کنید.",
  "error.backend.browserTabNotFound": "تب مرورگر پیدا نشد.",
  "error.backend.authActive": "احراز هویت همین حالا فعال است.",
  "error.backend.authWebPageRequired": "احراز هویت امن به HTTP یا HTTPS نیاز دارد.",
  "error.backend.authDigitsRange": "کدهای احراز هویت باید بین 4 تا 12 رقم باشند.",
  "error.backend.authExpired": "درخواست احراز هویت منقضی شد.",
  "error.backend.authDigitsRequired": "تعداد ارقام درخواستی را وارد کنید.",
  "error.backend.browserViewProtected": "نمای مرورگر هنگام احراز هویت محافظت می‌شود.",
  "error.backend.browserPreviewPageChanged": "صفحه مرورگر هنگام پیش‌نمایش تغییر کرد. دوباره تلاش کنید.",
  "error.backend.browserInputProtected": "ورودی مرورگر هنگام احراز هویت محافظت می‌شود.",
  "error.backend.browserClickMoved":
    "روی چیزی کلیک نشد. وقتی نشانگر نزدیک شد صفحه هدف را جابه‌جا کرد و کلیک روی {element} انجام شد. یک اسنپ‌شات تازه بگیرید.",
  "error.backend.browserTypingFocusMoved":
    "صفحه پیش از شروع تایپ، تمرکز را از هدف دور کرد. چیزی تایپ نشد. یک اسنپ‌شات تازه بگیرید.",
  "error.backend.browserTypingFocusMovedWhileTyping":
    "صفحه پیش از تایپ کامل متن، تمرکز را دور کرد. فقط بخش اول متن در فیلد است. یک اسنپ‌شات تازه بگیرید و پیش از تایپ دوباره، فیلد را بررسی کنید.",
  "error.backend.browserScreenshotViewportCut":
    "اسکرین‌شات نتوانست کل نمای شبیه‌سازی‌شده را نمایش دهد، زیرا اندازه نمای مرورگر هنگام ثبت تغییر کرد. دوباره اسکرین‌شات بگیرید.",
  "error.backend.browserTypingSubmitSkipped":
    "متن در فیلد است، اما صفحه تمرکز را دور کرد، بنابراین کلید Enter ارسال نشد. متن را دوباره تایپ نکنید. یک اسنپ‌شات تازه بگیرید.",
  "error.backend.browserTypingTargetHidden":
    "فیلد پنهان است، بنابراین چیزی تایپ نشد. روی کنترلی که آن را نشان می‌دهد (مثل ردیف یا دکمه اطراف آن) کلیک کنید، یک اسنپ‌شات تازه بگیرید و دوباره تایپ کنید.",
  "error.backend.browserTypingTargetNotFocusable":
    "فیلد اکنون نمی‌تواند تمرکز بگیرد، بنابراین چیزی تایپ نشد. ممکن است غیرفعال باشد یا پشت یک پنجره باز قرار داشته باشد. یک اسنپ‌شات تازه بگیرید.",
  "error.backend.browserTypingValueRefused":
    "فیلد متن را نپذیرفت و مقدار قبلی خود را نگه داشت. از قالب {format} استفاده کنید.",
  "error.backend.browserTypingReadOnly": "فیلد فقط‌خواندنی است و مقدار قبلی خود را نگه داشت.",
  "error.backend.browserTypingValueChanged":
    "صفحه مقدار را پس از وارد شدن تغییر داد. پیش از ادامه، مقدار فیلد را بخوانید.",
  "error.backend.browserTargetNoMatch":
    "هیچ عنصری با {target} مطابقت ندارد. اگر عنصر پنهان است، ابتدا روی کنترلی که آن را نشان می‌دهد کلیک کنید.",
  "error.backend.mcpServerHttpCredentials":
    "سرور با {status} پاسخ داد. کلید API یا سایر اطلاعات احراز هویت را بررسی کنید.",
  "error.backend.mcpServerHttpUrl":
    "سرور با {status} پاسخ داد. URL را بررسی کنید. لینک ممکن است اشتباه، منقضی یا حذف شده باشد.",
  "error.backend.mcpServerTemporaryFailure": "{host} اکنون با مشکل مواجه است. چند دقیقه دیگر دوباره تلاش کنید.",
  "error.backend.mcpServerBlocksNetwork":
    "{host} اتصال‌ها را از شبکه رایانه‌ای که OpenBot را اجرا می‌کند مسدود می‌کند. ورود دوباره کمکی نمی‌کند. بعداً دوباره تلاش کنید یا از شبکه دیگری استفاده کنید.",
  "error.backend.mcpServerBearerKey":
    "این سرور به‌جای ورود، کلید API می‌پذیرد. در بخش «هدرها»، کلید را برابر Authorization و مقدار را برابر Bearer، یک فاصله و سپس کلید API خودتان تنظیم کنید.",
  "error.backend.mcpSignInAppUrl": "برنامه ورود به یک URL معتبر برای سرور نیاز دارد.",
  "error.backend.mcpSignInAppClientId": "شناسه کلاینت برنامه ورود را وارد کنید.",
  "error.backend.mcpSignInAppIssuerChanged":
    "سرور ورود این سرور MCP تغییر کرده است، بنابراین OpenBot برنامه ورود را برای آن نفرستاد. اگر این تغییر درست است، برنامه ورود را بردارید و دوباره اضافه کنید.",
  "error.backend.mcpSignInAppNoServer": "پیش از افزودن برنامه ورود، این سرور MCP را به‌عنوان یک سرور URL ذخیره کنید.",
  "error.backend.mcpSignInAppUnavailable": "این رایانه نمی‌تواند برنامه ورود نگه دارد.",
  "error.backend.taskMoveRefused": "فقط پیامی که تنها برای همین عامل ارسال کرده‌اید می‌تواند به‌عنوان یک کار اجرا شود.",
  "error.backend.archiveThreadsInUse": "این رشته‌ها دوباره در حال استفاده هستند، بنابراین باز می‌مانند.",
  "error.backend.taskNotFound": "این کار در دسترس نیست.",
  "error.backend.taskClosed": "این کار بسته شده است. برای ارسال پیام، دوباره آن را باز کنید.",
  "error.backend.taskStillRunning": "این کار هنوز در حال اجرا است. صبر کنید تا متوقف شود، سپس آن را ببندید.",
  "error.backend.threadNotFound": "این رشته در دسترس نیست.",
  "error.backend.threadStillRunning": "این رشته هنوز در حال اجرا است. آن را متوقف کنید و دوباره تلاش کنید.",
  "error.backend.threadArchived": "این رشته بایگانی شده است. برای ارسال پیام، آن را بازیابی کنید.",
  "error.backend.threadTitleRequired": "یک عنوان کوتاه برای رشته بنویسید.",
  "error.backend.threadOpenLimitReached":
    "این عامل {count} رشته باز دارد. یک رشته را بایگانی کنید، سپس رشته دیگری شروع یا بازیابی کنید.",
  "error.backend.threadRemoteUnsupported": "رشته‌ها فقط برای عامل‌های این رایانه در دسترس هستند.",
  "error.backend.branchSourceBusy": "پیش از انشعاب گرفتن از این چت، نوبت فعلی را متوقف کنید.",
  "error.backend.branchMessageNotFound": "فقط می‌توانید از یک پاسخ پایان‌یافته عامل انشعاب بگیرید.",
  "error.backend.branchRemoteUnsupported": "انشعاب‌ها فقط برای عامل‌های این رایانه در دسترس هستند.",
  "error.backend.feedbackWithdrawRemoteUnsupported": "برای برداشتن این گزارش، از عامل بخواهید آن را بردارد.",
  "error.backend.threadMoveRefused": "فقط پیامی که تنها برای همین عامل ارسال کرده‌اید می‌تواند در یک رشته جدید اجرا شود.",
  "error.backend.taskTitleRequired": "یک عنوان کوتاه برای کار بنویسید.",
  "error.backend.taskToolInvalid":
    "برای کار یک عنوان با حداکثر 120 کاراکتر و توضیح کوتاهی از آنچه باید انجام شود بنویسید.",
  "error.backend.taskControlInvalid":
    "مقدار taskId مربوط به کاری را که شروع کرده‌اید وارد کنید. یک پیام همچنین به متن نیاز دارد.",
  "error.backend.taskOwnChatOnly":
    "یک کار را فقط از چت خودتان شروع کنید. کانال، گفت‌وگوی پیام‌رسانی یا کار دیگری نمی‌تواند کار جدیدی شروع کند.",
  "error.backend.taskUnfinishedLimit":
    "این عامل همین حالا {count} کار ناتمام دارد. پس از پایان یکی از آن‌ها، کار دیگری شروع کنید.",
  "error.backend.taskOpenLimitReached":
    "این عامل {count} کار باز دارد. یک کار را ببندید، سپس کار دیگری شروع یا باز کنید.",
  "error.backend.taskRemoteUnsupported": "کارها فقط برای عامل‌های این رایانه در دسترس هستند.",
  "error.backend.taskMessageFailed": "OpenBot نتوانست پیام را به کار ارسال کند. بعداً دوباره تلاش کنید.",
  "error.backend.taskStartFailed": "OpenBot نتوانست کار را شروع کند. به‌جای آن کار را در همین نوبت انجام دهید.",
  "error.backend.uiBlockActionRunning": "OpenBot هنوز در حال انجام این کار است. صبر کنید تا تمام شود.",
  "error.backend.gmailDraftChanged":
    "پیش‌نویس پس از نمایش توسط OpenBot تغییر کرد، بنابراین ارسال نشد. از عامل بخواهید دوباره آن را نشان دهد.",
  "error.backend.gmailSendFailed": "Gmail پیش‌نویس را ارسال نکرد: {reason}",
  "error.backend.outlookSendFailed": "Outlook پیش‌نویس را ارسال نکرد: {reason}",
  "error.backend.memorySourceSignedOut":
    "{name} برای این عامل وارد حساب نشده است. از کاربر بخواهید در تنظیمات شما دوباره وارد شود.",
  "error.backend.memorySourceUnavailable":
    "{name} برای این عامل در دسترس نیست. از کاربر بخواهید آن را در تنظیمات شما دوباره متصل کند.",
  "error.backend.webhookDomainInvalid": "یک نام دامنه وارد کنید، مثلاً hooks.example.com.",
  "error.backend.webhookDomainUnreachable":
    "OpenBot نتوانست به https://{domain} دسترسی پیدا کند. رکورد DNS و گواهی TLS را بررسی کنید و دوباره تلاش کنید.",
  "error.backend.webhookDomainNotForwarded":
    "{domain} درخواست‌های وب‌هوک را بدون تغییر به hooks.openbot.run ارسال نمی‌کند. پروکسی را بررسی کنید و دوباره تلاش کنید.",
  "error.backend.dashboardPageChanged": "صفحه داشبورد تغییر کرد. آن را بازبینی کنید و دوباره تلاش کنید.",
} as const satisfies PartialTranslation<typeof source>;
