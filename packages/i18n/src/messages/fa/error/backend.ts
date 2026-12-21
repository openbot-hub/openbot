import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/backend";

export const messages = {
  "error.backend.eventsUnavailable": "رویدادها در این میزبان در دسترس نیستند.",
  "error.backend.databaseIntegrity": "پایگاه داده OpenBot بررسی یکپارچگی خود را انجام نداد.",
  "error.backend.creditsHoldAdminOnly":
    "فقط یک مالک یا سرپرست این سرور می تواند به عامل‌ها اجازه استفاده از اعتبار را بدهد.",
  "error.backend.creditsHoldShort": "هنوز اعتبار کافی وجود ندارد.",
  "error.backend.creditsHoldAgentsOff":
    "عوامل روی این سرور نمی‌توانند از اعتبار استفاده کنند. از مالک یا سرپرست سرور بخواهید آن را روشن کند.",
  "error.backend.webhookRouteLimit": "یک هاست حداکثر می تواند روتین‌های وب هوک {limit} داشته باشد.",
  "error.backend.webhookSettingsInvalid": "تنظیمات webhook را بررسی کنید و دوباره امتحان کنید.",
  "error.backend.webhookSenderSecretInvalid":
    "رمز امضای کامل را از فرستنده بچسبانید. دارای 16 تا 1024 کاراکتر و بدون فاصله است.",
  "error.backend.webhookRouteUnavailable":
    "مسیر وب هوک عمومی آماده نیست. اتصال میزبان را بررسی کنید و دوباره امتحان کنید.",
  "error.backend.webhookTestUnavailable":
    "میزبان اکنون نمی‌تواند در رویداد آزمایشی شرکت کند. مطمئن شوید که وارد شده است، سپس دوباره امتحان کنید.",
  "error.backend.webhookTestFailed": "رویداد آزمایشی به روال عادی نرسید. دوباره امتحان کنید.",
  "error.backend.browserViewRemoteOnly": "نمایش زنده مرورگر فقط برای یک میزبان راه دور است.",
  "error.backend.browserViewUnsupported": "این میزبان راه دور از نمای زنده مرورگر پشتیبانی نمی‌کند.",
  "error.backend.browserViewLimit": "تعداد زیادی بازدید از مرورگر در این میزبان باز است.",
  "error.backend.browserViewEnded": "نمایش زنده این صفحه به پایان رسید.",
  "error.backend.browserViewFailed": "نمایش زنده این صفحه ناموفق بود.",
  "error.backend.windowTemporarilyUnavailable": "پنجره OpenBot به‌طور موقت در دسترس نیست.",
  "error.backend.windowUnavailable": "پنجره OpenBot در دسترس نیست.",
  "error.backend.sunshineApiHttp": "Sunshine API با HTTP {status} شکست خورد.",
  "error.backend.sunshinePortsUnavailable": "نمی‌توان خانواده پورت Sunshine را برای Remote Desktop رزرو کرد.",
  "error.backend.moonlightPortsUnavailable":
    "نمی‌توان یک محدوده پورت رایگان Moonlight WebRTC برای دسک‌تاپ از راه دور رزرو کرد.",
  "error.backend.iceServerNoPort": "سرور ICE Remote Desktop پورت دریافت نکرد.",
  "error.backend.remoteDesktopStoppedWhileStarting": "زمان اجرا از راه دور دسکتاپ هنگام شروع متوقف شد.",
  "error.backend.sunshineNotStarted": "آفتاب در یک خانواده بندری رزرو شده شروع نشد.",
  "error.backend.moonlightNoHost": "Moonlight هیچ میزبان محلی جفتی ندارد.",
  "error.backend.sunshineNoDesktop": "Sunshine برنامه Desktop را منتشر نکرد.",
  "error.backend.sunshineAmbiguousPairing": "Sunshine درخواست‌های جفت‌سازی محلی مبهم را برگرداند.",
  "error.backend.sunshineNoPairingRequest": "Sunshine درخواست جفت‌سازی محلی مورد انتظار را دریافت نکرد.",
  "error.backend.moonlightPairingHttp": "جفت شدن Moonlight با HTTP {status} انجام نشد.",
  "error.backend.moonlightRejectedPairing": "Moonlight جفت شدن Sunshine را رد کرد.",
  "error.backend.moonlightNoPin": "Moonlight پین جفت شدن را برنگرداند.",
  "error.backend.moonlightPairingIncomplete": "جفت شدن مهتاب کامل نشد.",
  "error.backend.moonlightWebNotEmbedded": "Moonlight Web یک ساخت جاسازی شده OpenBot نیست.",
  "error.backend.moonlightEmptyResponse": "مهتاب پاسخی خالی داد.",
  "error.backend.remoteDesktopTimeout": "زمان درخواست دسکتاپ راه دور تمام شد.",
  "error.backend.moonlightApiHttp": "Moonlight API با HTTP {status} ناموفق بود.",
  "error.backend.sunshineExited": "Sunshine قبل از آماده شدن HTTPS API در پورت {port} خارج شد.",
  "error.backend.sunshineNoAnswer": "آفتاب جواب نداد.",
  "error.backend.sunshineTlsUnexpected": "Sunshine گواهی غیرمنتظره TLS را برگرداند.",
  "error.backend.moonlightWebExited": "Moonlight Web قبل از آماده شدن {url} خارج شد.",
  "error.backend.moonlightWebNotReady": "وب مهتابی آماده نشد.",
  "error.backend.channelDeleteUnsupported": "حذف کانال توسط این سرور پشتیبانی نمی‌شود.",
  "error.backend.browserNavigateUnsupported":
    "این میزبان راه دور از پیمایش نوار آدرس در یک برگه موجود پشتیبانی نمی‌کند.",
  "error.backend.browserUserControlBusy": "این برگه مرورگر منتظر یک راز است. ابتدا به درخواست محرمانه پاسخ دهید.",
  "error.backend.browserTeachBusy": "شخص دیگری این برگه مرورگر را کنترل می کند. بعد از اتمام آنها دوباره امتحان کنید.",
  "error.backend.browserTeachUnavailable": "این تب مرورگر هیچ عاملی ندارد که بتواند یک کار را یاد بگیرد.",
  "error.backend.browserTeachUnsupported": "این میزبان راه دور از ضبط یک کار پشتیبانی نمی‌کند.",
  "error.backend.browserUserControlUnsupported": "این میزبان راه دور از کنترل برگه مرورگر پشتیبانی نمی‌کند.",
  "error.backend.browserSignInUnsupported": "این میزبان راه دور نمی‌تواند از این رایانه وارد سیستم شود.",
  "error.backend.browserSignInOpenFailed": "OpenBot نتوانست پنجره ورود به سیستم را باز کند.",
  "error.backend.browserSignInLoadFailed":
    "OpenBot نتوانست صفحه را در پنجره ورود به سیستم بارگیری کند. اتصال اینترنت را بررسی کنید، سپس پنجره ورود به سیستم را دوباره باز کنید.",
  "error.backend.browserSignInReadFailed": "OpenBot نتوانست ورود به سیستم را از پنجره بخواند.",
  "error.backend.browserSignInSitePrompt":
    "این سایت نام کاربری و رمز عبور خود را می خواهد. OpenBot نمی‌تواند این نوع ورود به سیستم را از این رایانه ارسال کند.",
  "error.backend.browserStopUnsupported": "این میزبان راه دور نمی‌تواند بارگذاری صفحه را متوقف کند.",
  "error.backend.browserLocationFailed": "مکان برای صفحه تنظیم نشد.",
  "error.backend.browserPermissionsUnsupported": "این میزبان راه دور نمی‌تواند به درخواست‌های مکان پاسخ دهد.",
  "error.backend.browserLocationRequired": "مکان دستگاه را برای اجازه درخواست ارسال کنید.",
  "error.backend.browserHttpSignInInactive":
    "این سایت دیگر درخواست ورود به سیستم نمی‌کند. صفحه را دوباره بارگیری کنید تا دوباره امتحان کنید.",
  "error.backend.browserHttpSignInUnsupported": "این میزبان راه دور نمی‌تواند وارد سایت شود.",
  "error.backend.browserElementNotesUnavailable": "یادداشت‌های عناصر صفحه در این برگه یا میزبان موجود نیستند.",
  "error.backend.sharedDataLocalOnly": "داده‌های مشترک در رایانه ای که این عوامل را اجرا می کند مدیریت می شود.",
  "error.backend.browserUrlProtocol": "فقط URL های مرورگر HTTP (S) مجاز هستند.",
  "error.backend.sunshineNotReady": "آفتاب آماده نشد.",
  "error.backend.sunshineNotReadyReason": "آفتاب آماده نشد. {reason}",
  "error.backend.channelLeadModelUnavailable": "مدل سرنخ کانال در دسترس نیست.",
  "error.backend.contextCompactionIneffective":
    "فشرده سازی این چت را کوچکتر نمی‌کند: پس از دو فشرده سازی همچنان از {percent} % از پنجره زمینه مدل استفاده می کند، بنابراین OpenBot فشرده سازی آن را متوقف می کند. ابزارها و دستورالعمل‌ها بیشتر از پنجره استفاده می کنند. سرورهای MCP یا استفاده از رایانه را که این عامل به آن نیاز ندارد خاموش کنید یا مدلی با پنجره بزرگتر انتخاب کنید. سپس یک چت جدید را شروع کنید.",
  "error.backend.contextCompactionStopped":
    "دو فشرده سازی این چت پشت سر هم شکست خوردند، بنابراین OpenBot فشرده سازی آن را به‌طور خودکار متوقف می کند. هر بار امتحان کل چت را به مدل ارسال می کند و از محدودیت طرح شما استفاده می کند. اکنون فشرده را انتخاب کنید تا دوباره امتحان کنید یا یک چت جدید شروع کنید.",
  "error.backend.contextCompactionRetrying":
    "ارائه دهنده نتوانست این گپ را فشرده کند و دوباره تلاش می کند. پیام‌های جدید در این چت تا پایان فشرده‌سازی منتظر می‌مانند. اگر به زودی تمام نشد، OpenBot آن را متوقف می کند و پیام‌های شما را ارسال می کند.",
  "error.backend.contextCompactionFailed":
    "فشرده سازی این گپ انجام نشد. چت تغییر نکرد. پیام‌هایی که منتظر می مانند اکنون به عامل می روند.",
  "error.backend.contextCompactionTimedOut":
    "زمان فشرده سازی این چت به پایان رسید، بنابراین OpenBot آن را متوقف کرد. چت تغییر نکرد. پیام‌هایی که منتظر می مانند اکنون به عامل می روند.",
  "error.backend.providerModelAtCapacity":
    "مدل در ظرفیت است. ارائه دهنده چند دقیقه دیگر دوباره تلاش می کند. اکنون برای ادامه، چرخش را متوقف کرده و مدل دیگری را انتخاب کنید.",
  "error.backend.providerRetrying":
    "ارائه دهنده این درخواست {attempts} را بارها رد کرد و دوباره تلاش می کند. اگر عامل ادامه نداد، نوبت را متوقف کنید.",
  "error.backend.providerRetryingLargeContext":
    "ارائه دهنده این درخواست {attempts} را بارها رد کرد و دوباره تلاش می کند. این چت از {percent} % از پنجره زمینه مدل استفاده می کند. اگر عامل ادامه نداد، چرخش را متوقف کنید: OpenBot سپس چت را قبل از پیام بعدی فشرده می کند.",
  "error.backend.sharedDataUnavailable": "داده‌های مشترک در دسترس نیست.",
  "error.backend.shuttingDown": "OpenBot در حال خاموش شدن است.",
  "error.backend.channelUnconfirmedStart": "کانال شروع تکلیف تایید نشده ای دارد. قبل از حذف نتیجه آن را بررسی کنید.",
  "error.backend.channelNotFound": "کانال پیدا نشد",
  "error.backend.channelMemberUnavailable": "عضو کانال در دسترس نیست.",
  "error.backend.channelInstructionsTooLong":
    "دستورالعمل‌ها را به 2000 کاراکتر کوتاه کنید. دستورالعمل‌های طولانی تر ذخیره نمی‌شوند.",
  "error.backend.channelWaitBeforeNewConversation":
    "صبر کنید تا کار در این کانال متوقف شود، سپس مکالمه جدیدی را شروع کنید.",
  "error.backend.channelWaitBeforeCompact": "صبر کنید تا کار در این کانال متوقف شود، سپس آن را فشرده کنید.",
  "error.backend.channelWaitBeforeDeleteHistory": "صبر کنید تا کار در این کانال متوقف شود، سپس سابقه آن را حذف کنید.",
  "error.backend.channelCompactUnavailable":
    "اکنون هیچ عضوی از این کانال نمی‌تواند زمینه آن را فشرده کند. یک عضو باید ابتدا در کانال پاسخ دهد و ارائه دهنده آن باید فشرده سازی را پشتیبانی کند.",
  "error.backend.channelCompactNoSession":
    "اعضای این کانال هنوز گفتگوی فشرده ای ندارند. پس از پاسخ یکی از اعضا در کانال، آن را فشرده کنید.",
  "error.backend.channelCompactNotSupported":
    "هیچ عضوی از این کانال در صورت درخواست نمی‌تواند جمع و جور کند. اعضایی که از آن پشتیبانی می‌کنند، وقتی تقریباً پر است، متن خود را به‌طور خودکار فشرده می‌کنند.",
  "error.backend.channelCompactProviderUnavailable":
    "ارائه دهنده اعضای کانال در حال حاضر کار نمی‌کند. ارائه دهندگان را تازه کنید، سپس کانال را دوباره فشرده کنید.",
  "error.backend.channelArchived": "قبل از ارسال پیام یا تغییر کار، این کانال را بازیابی کنید.",
  "error.backend.channelArchiveRunning": "کار در حال اجرا در این کانال را متوقف کنید، سپس آن را حذف کنید.",
  "error.backend.channelReferenceUnavailable": "پیام کانال ارجاع شده در دسترس نیست.",
  "error.backend.channelTaskNotFound": "وظیفه کانال پیدا نشد.",
  "error.backend.channelTaskComplete": "این کار در حال حاضر کامل شده است.",
  "error.backend.channelTaskNotStopped": "فقط یک کار متوقف شده یا شکست خورده را می توان لغو کرد.",
  "error.backend.channelSelectAgent": "یک عامل را انتخاب کنید",
  "error.backend.channelLeadRequired": "یک کانال در دسترس را انتخاب کنید یا این کار را به یک عضو محول کنید.",
  "error.backend.channelRoutingTooLong":
    "این درخواست از محدودیت زمینه مسیریابی بیشتر است. عضوی را انتخاب کنید یا درخواست کوتاه تری ارسال کنید.",
  "error.backend.channelTaskMemberRequired": "عضوی را برای این کار انتخاب کنید.",
  "error.backend.channelTaskStopped": "متوقف شد. این کار را ادامه دهید یا دوباره اختصاص دهید.",
  "error.backend.channelSteerUnconfirmed":
    "عامل تأیید نکرد که پیام جدید شما را دریافت کرده است. آخرین پاسخ آن را بررسی کنید، سپس این کار را ادامه دهید یا دوباره اختصاص دهید.",
  "error.backend.channelRoutingUnreadable": "سرنخ نتوانست این پیام را هدایت کند. دوباره آن را به یک عضو اختصاص دهید.",
  "error.backend.channelRoutingFailed": "مسیریابی ناموفق بود. عضوی را انتخاب کنید یا دوباره امتحان کنید.",
  "error.backend.channelLeadTimedOut": "مدیر کانال به موقع جواب نداد. عضوی را انتخاب کنید یا دوباره امتحان کنید.",
  "error.backend.channelLeadFailed":
    "سرنخ کانال نتوانست این پیام را هدایت کند. عضوی را انتخاب کنید یا دوباره امتحان کنید.",
  "error.backend.channelLeadBusy": "مدل لید اکنون مشغول است. چند دقیقه دیگر دوباره امتحان کنید یا عضوی را انتخاب کنید.",
  "error.backend.channelLeadOffline": "مدل لید ارتباط خود را از دست داد. دوباره امتحان کنید یا عضوی را انتخاب کنید.",
  "error.backend.channelLeadSignIn":
    "ورود به سیستم ارائه دهنده سرنخ منقضی شده است. دوباره وارد شوید یا عضوی را انتخاب کنید.",
  "error.backend.channelLeadModelGone":
    "مدل سرب در دسترس نیست. مدل دیگری را برای لید انتخاب کنید یا یک عضو را انتخاب کنید.",
  "error.backend.channelLeadRefused":
    "مدل لید این درخواست را رد کرد. عضوی را انتخاب کنید یا مدل دیگری را برای رهبر انتخاب کنید.",
  "error.backend.channelLeadNotPermitted":
    "ارائه‌دهنده اصلی دسترسی به این حساب را رد کرد. حساب را بررسی کنید یا عضوی را انتخاب کنید.",
  "error.backend.channelLeadBilling":
    "حساب لید اعتباری ندارد یا طرح آن شامل این مدل نمی‌شود. طرح را بررسی کنید یا عضوی را انتخاب کنید.",
  "error.backend.channelLeadUsageLimit":
    "مدل لید به حد مجاز استفاده خود رسیده است. عضوی را انتخاب کنید یا مدل دیگری را برای رهبر انتخاب کنید.",
  "error.backend.channelLeadBlocked":
    "ارائه دهنده سرنخ این درخواست را مسدود کرده است. درخواست را تغییر دهید یا عضوی را انتخاب کنید.",
  "error.backend.channelLeadNoAnswer": "مدل لید جوابی نداد. دوباره امتحان کنید یا عضوی را انتخاب کنید.",
  "error.backend.channelLeadProviderError":
    "ارائه‌دهنده لید خطا داشت. چند دقیقه دیگر دوباره امتحان کنید یا عضوی را انتخاب کنید.",
  "error.backend.channelLeadStopped":
    "مدل لید قبل از اینکه جواب دهد متوقف شد. دوباره امتحان کنید یا عضوی را انتخاب کنید.",
  "error.backend.channelRequestMemberRequired": "برای این درخواست عضوی را انتخاب کنید.",
  "error.backend.channelDeliveryNotCreated": "تحویل کانال ایجاد نشد.",
  "error.backend.channelAssignmentStopped": "این تخصیص کانال متوقف شده یا جایگزین شده است.",
  "error.backend.channelAssigneeUnavailable": "عامل تعیین شده در دسترس نیست.",
  "error.backend.channelAssigneeRemoved": "عضو تعیین شده حذف شد.",
  "error.backend.channelAssigneeReassign": "عضو اختصاص داده شده در دسترس نیست. این وظیفه را مجدداً تعیین کنید.",
  "error.backend.channelAssignmentChanged": "این تخصیص کانال تغییر کرده است.",
  "error.backend.channelMemberRequired": "یکی از اعضای موجود این کانال را انتخاب کنید.",
  "error.backend.memoryEssentialBudget":
    "حافظه‌های ضروری از حد مجاز فراتر می روند. یک ورودی را تنظیم کنید تا در صورت نیاز جست‌وجو شود، سپس دوباره امتحان کنید.",
  "error.backend.memorySelectionConflict": "حافظه عوض شد آن را دوباره بارگیری کنید و دوباره امتحان کنید.",
  "error.backend.memorySelectionUserControlled": "کاربر این انتخاب حافظه را کنترل می کند. انتخاب کاربر را حفظ کنید.",
  "error.backend.memorySearchQuery": "یک یا چند کلمه جست‌وجو تا 256 کاراکتر را وارد کنید.",
  "error.backend.memoryOperationFailed": "عملیات حافظه ناموفق بود. دوباره امتحان کنید.",
  "error.backend.memoryGone": "این حافظه دیگر وجود ندارد.",
  "error.backend.routineGone": "این روال دیگر وجود ندارد.",
  "error.backend.routineCheckScriptInvalid": "چک اسکریپت باید نام یک فایل در پوشه اسکریپت‌های عامل باشد.",
  "error.backend.routineEndTimeInvalid": "زمان پایان باید یک تاریخ و زمان معتبر باشد.",
  "error.backend.routineEndTimePassed": "زمان پایان باید در آینده باشد.",
  "error.backend.routineRunGone": "این اجرای معمول دیگر وجود ندارد.",
  "error.backend.routineProviderFailures":
    'درخواست‌های ارائه دهنده در سه اجرای برنامه ریزی شده آخر "{name}" ناموفق بود. برنامه همچنان فعال است. تاریخچه اجرا و مدل عامل را بررسی کنید.',
  "error.backend.routineRunFailedNoReason":
    "اجرا با یک خطا متوقف شد، اما دلیلی برای آن وجود نداشت. اجرا را باز کنید تا ببینید عامل چه کرده است.",
  "error.backend.turnNotStarted": "ارائه دهنده این نوبت را شروع نکرد.",
  "error.backend.turnStartUnconfirmed":
    "{provider} به موقع تأیید نکرد که این پیام را شروع کرده است. OpenBot آن را دوباره ارسال نمی‌کند، بنابراین کار دو بار اجرا نمی‌شود. OpenBot تا 5 دقیقه منتظر می ماند تا عامل شروع به کار کند.",
  "error.backend.turnStartAbandoned": "عامل این پیام را در 5 دقیقه شروع نکرد. دوباره پیام را ارسال کنید.",
  "error.backend.routineResultConnectionOff": "این اتصال پیام‌رسانی خاموش یا حذف شده است. مکان دیگری را انتخاب کنید.",
  "error.backend.routineResultNoDelivery": "این اجرا پاسخی برای ارسال مجدد ندارد.",
  "error.backend.channelMemoryLimit": "یک کانال می تواند تا {limit} حافظه داشته باشد.",
  "error.backend.channelRoutineLimit": "یک کانال حداکثر می تواند روتین‌های {limit} داشته باشد.",
  "error.backend.agentRoutineLimit": "یک عامل حداکثر می تواند روتین‌های {limit} داشته باشد.",
  "error.backend.agentMemoryLimit": "یک عامل می تواند تا {limit} حافظه داشته باشد.",
  "error.backend.agentMemoryLimitReached":
    "شما حافظه‌های {saved} از {limit} دارید. برای ایجاد فضا، یک حافظه را با memoryId با متن ترکیبی دو خاطره مرتبط به‌روز کنید، سپس دیگری را فراموش کنید، یا حافظه ای را که دیگر درست نیست فراموش کنید. سپس دوباره امتحان کنید.",
  "error.backend.agentMemoryArchivesLeastUsed":
    "شما حافظه‌های {saved} از {limit} دارید. وقتی این حافظه ذخیره می شود، حافظه ای که اخیراً از آن استفاده کرده اید به بایگانی منتقل می شود. search_memories همچنین حافظه‌های آرشیو شده را پیدا کرده و آنها را بازیابی می کند.",
  "error.backend.agentMemoryArchiveFull":
    "این عامل دارای حافظه‌های {limit} است و هیچ کدام از آنها نمی‌توانند به بایگانی منتقل شوند. ابتدا یک حافظه را حذف یا بایگانی کنید.",
  "error.backend.agentMemoryLimitExceeded":
    "شما حافظه‌های {saved} دارید و محدودیت آن {limit} است. کاربر محدودیت را زیر تعداد حافظه‌های ذخیره شده تنظیم می کند. خاطرات را فراموش نکنید تا جا باز کنید. به کاربر بگویید که این حافظه ذخیره نشده است.",
  "error.backend.channelHistoryArriving": "یک پیام مشترک هنوز در حال رسیدن است. زمانی که کامل شد از سر بگیرید.",
  "error.backend.channelHistoryLeadRequired": "برای تهیه تاریخچه اشتراک‌گذاری شده، سرنخ کانال را انتخاب کنید.",
  "error.backend.channelHistoryInvalid": "خلاصه تاریخ نامعتبر است. برای تلاش مجدد از سر بگیرید.",
  "error.backend.channelContextTooLong":
    "این تکلیف از محدودیت زمینه مشترک بیشتر است. درخواست کوتاه‌تری ارسال کنید یا آن را مجدداً اختصاص دهید.",
  "error.backend.draftAttachmentLimit": "حداکثر پیوست‌های پیش نویس {limit} را نگه دارید.",
  "error.backend.recipientRequired": "حداقل یک گیرنده مورد نیاز است.",
  "error.backend.recipientLimit": "یک پیام حداکثر می تواند گیرندگان {limit} داشته باشد.",
  "error.backend.attachmentDraftGone": "فایل پیوست دیگر موجود نیست. آن را بردارید و دوباره وصل کنید.",
  "error.backend.attachmentInQueueEdit": "یک پیوست متعلق به یک ویرایش صف است.",
  "error.backend.messageEmpty": "پیام نمی‌تواند خالی باشد.",
  "error.backend.attachLimit": "حداکثر فایل‌های {limit} را ضمیمه کنید.",
  "error.backend.queuedMessageNotFound": "پیام در صف یافت نشد.",
  "error.backend.cancelQueuedOnly": "فقط پیام‌های در صف را می توان لغو کرد.",
  "error.backend.messageBeingEdited": "این پیام در حال ویرایش است. ابتدا ویرایش را ذخیره یا لغو کنید.",
  "error.backend.queuedMessageUnavailable": "این پیام در صف دیگر در دسترس نیست.",
  "error.backend.editedOnOtherDevice": "این پیام در دستگاه دیگری در حال ویرایش است.",
  "error.backend.editUnavailable": "این ویرایش دیگر در دسترس نیست.",
  "error.backend.attachmentInOtherEdit": "یک پیوست متعلق به ویرایش دیگری است.",
  "error.backend.messageBeingSaved": "این پیام در حال ذخیره شدن است. بعد از اتمام دوباره امتحان کنید.",
  "error.backend.editQueuedOnly": "فقط پیام‌های در صف را می توان ویرایش کرد.",
  "error.backend.attachmentNotInMessage": "یک پیوست به پیام در صف تعلق ندارد.",
  "error.backend.queueOrderStale": "ترتیب صف کهنه شده است. صف را تازه کنید و دوباره امتحان کنید.",
  "error.backend.fileGone": "فایل وجود ندارد یا قبلاً حذف شده است.",
  "error.backend.managedAttachmentChanged": "پیوست مدیریت شده وجود ندارد یا تغییر کرده است: {name}",
  "error.backend.mailboxStateCorrupt": "وضعیت صندوق پست خراب است یا از نسخه جدیدتر OpenBot است. امتناع از بازنویسی آن",
  "error.backend.recipientDeleting": "گیرنده در حال حذف است. پس از اتمام حذف دوباره سعی کنید.",
  "error.backend.recipientHidden": "این عامل پنهان است. برای ارسال پیام، آن را بازیابی کنید.",
  "error.backend.agentIdUnknown":
    "هیچ عامل ای شناسه {id} را ندارد. شناسه‌ها را از openbot.list_agents دریافت کنید، سپس دوباره امتحان کنید.",
  "error.backend.agentIdNear":
    "هیچ عامل ای شناسه {id} را ندارد. عامل {name} دارای شناسه {nearId} است که تقریباً یکسان است. اگر منظور شما آن عامل است، دوباره با شناسه آن امتحان کنید.",
  "error.backend.replyReferenceUnknown":
    "replyToMessageId {id} نام هیچ پیامی ندارد. از شناسه پیام پیامی که به آن پاسخ می دهید استفاده کنید یا replyToMessageId را کنار بگذارید.",
  "error.backend.replyReferenceRequests": "پیام‌های این گیرندگان در این نوبت: {ids}.",
  "error.backend.attachBetween": "بین 1 و {limit} فایل پیوست کنید.",
  "error.backend.attachmentNotFile": "پیوست یک فایل نیست: {path}",
  "error.backend.generatedImageTooLarge": "تصویر تولید شده بیش از حد مجاز 100 مگابایت است.",
  "error.backend.generatedVideoTooLarge": "ویدیوی تولید شده از حد مجاز 100 مگابایت فراتر رفته است.",
  "error.backend.videoGenerationFailed": "تولید ویدیو ناموفق بود.",
  "error.backend.videoGenerationNoVideo": "تولید ویدیو ویدیویی را برنگرداند.",
  "error.backend.videoGenerationInterrupted": "تولید ویدیو متوقف شد.",
  "error.backend.grokVideoNoQuota": "حساب Grok شما نمی‌تواند ویدیو بسازد. در عوض ویدیو را با اعتبار ایجاد کنید.",
  "error.backend.attachmentNotRegularFile": "فقط فایل‌های معمولی را می توان پیوست کرد: {name}",
  "error.backend.attachmentCopyFailed": "OpenBot نتوانست {name} را کپی کند.",
  "error.backend.routineNameRequired": "یک نام معمولی لازم است.",
  "error.backend.routineNameTooLong": "نام روال خیلی طولانی است.",
  "error.backend.routineInstructionRequired": "یک دستورالعمل معمول مورد نیاز است.",
  "error.backend.routineInstructionTooLong": "دستورالعمل معمول خیلی طولانی است.",
  "error.backend.routineScheduleInvalid": "برنامه روتین نامعتبر است.",
  "error.backend.routineIntervalTooShort":
    "فواصل روتین باید حداقل {minutes} دقیقه باشد. از {minutes} دقیقه یا بیشتر یا برنامه روزانه، هفتگی یا cron استفاده کنید.",
  "error.backend.routineIntervalTooShortFixed":
    "فواصل روتین باید حداقل {minutes} دقیقه باشد. از {minutes} دقیقه یا بیشتر یا یک زمان ثابت استفاده کنید.",
  "error.backend.routineCronTooOften": "برنامه‌های سفارشی نباید بیشتر از هر دقیقه {minutes} اجرا شوند.",
  "error.backend.routineAnchorInvalid": "لنگر فاصله معمول نامعتبر است.",
  "error.backend.routineNoOccurrence": "این برنامه در پنج سال آینده رخ نخواهد داد.",
  "error.backend.routineOncePassed": "زمان این روال یکباره در گذشته است. تاریخ یا زمان بعدی را انتخاب کنید.",
  "error.backend.routineTimezoneInvalid": "منطقه زمانی معمول نامعتبر است.",
  "error.backend.routineCronFields": "برنامه‌های سفارشی باید از پنج فیلد cron استفاده کنند.",
  "error.backend.routineCronValueInvalid": "مقدار cron {field} نامعتبر است.",
  "error.backend.routineCronFieldEmpty": "فیلد cron {field} خالی است.",
  "error.backend.routineDeletionBusy": "یک حذف معمولی دیگر برای این عامل در حال انجام است.",
  "error.backend.routineWaitForAgent": "قبل از اجرای روتین صبر کنید تا عملیات عامل به پایان برسد.",
  "error.backend.routineRunStarting": "این اجرای معمول هنوز در حال شروع است. بعد از شروع نوبت دوباره امتحان کنید.",
  "error.backend.routineRunNoSession":
    "OpenBot نمی‌تواند اجرای روتین فعال را قطع کند زیرا جلسه ارائه دهنده آن در دسترس نیست.",
  "error.backend.interruptSelf": "یک عامل نمی‌تواند خودش را قطع کند.",
  "error.backend.interruptOtherWork":
    "این عامل روی کاری کار می کند که پیام شما شروع نشده است. فقط کاربر یا فرستنده آن کار می تواند آن را متوقف کند.",
  "error.backend.interruptSharedWork":
    "نوبت این عامل روی پیام شما و همچنین روی پیامی از طرف کاربر یا عامل دیگری کار می کند. فقط کاربر می تواند آن را متوقف کند، با Stop agent در چت آن عامل.",
  "error.backend.interruptStarting": "این عامل هنوز در حال شروع چرخش است. بعد از شروع نوبت دوباره امتحان کنید.",
  "error.backend.interruptNoSession": "OpenBot نمی‌تواند این عامل را قطع کند زیرا جلسه ارائه دهنده آن در دسترس نیست.",
  "error.backend.memoryTextRequired": "متن حافظه مورد نیاز است.",
  "error.backend.memoryTextTooLong": "متن حافظه خیلی طولانی است.",
  "error.backend.mcpServerGone": "این سرور MCP دیگر وجود ندارد.",
  "error.backend.routineFlowLinkGone": "این ارتباط دیگر وجود ندارد.",
  "error.backend.routineFlowSameAgent": "یک عامل نمی‌تواند کار را به خودش واگذار کند.",
  "error.backend.routineFlowIntoOwner": "روال با عامل خودش شروع می شود، به‌طوری که عامل نمی‌تواند کار را از دیگری بگیرد.",
  "error.backend.routineFlowNotOnPath": "این عامل هنوز جزو روال نیست. ابتدا آن را به روال وصل کنید.",
  "error.backend.routineFlowDuplicate": "این عوامل قبلاً در این روال متصل هستند.",
  "error.backend.routineFlowCycle": "این اتصال یک حلقه ایجاد می کند.",
  "error.backend.routineFlowLinkLimit": "یک روتین می تواند حداکثر اتصالات {limit} داشته باشد.",
  "error.backend.agentWaitLimit":
    "این عامل از قبل دارای انتظارهای باز {count} است. قبل از اینکه یکی دیگر را باز کنید، یک انتظار را با openbot.close_wait ببندید.",
  "error.backend.agentWaitGone": "این انتظار باز نیست. عامل آن را بست یا کسی آن را لغو کرد.",
  "error.backend.agentWaitNoRequest": "یک انتظار برای ادامه به یک پیام نیاز دارد. این نوبت هیچ پیامی ندارد.",
  "error.backend.agentWaitOwnChatOnly":
    "یک انتظار را در چت خود یا در یک رشته جانبی باز کنید. یک کانال یا مکالمه پیام نمی‌تواند منتظر بماند.",
  "error.backend.agentWaitNoteRequired": "یادداشت کوتاهی بدهید که بگوید انتظار برای چیست.",
  "error.backend.agentWaitRoutineGone": "این عامل هیچ روتینی با این شناسه ندارد.",
  "error.backend.agentWaitNoRoutine":
    "فقط اجرای یکی از روال‌های شما باعث می شود که منتظر بمانید، و شما هیچ روتینی ندارید. یکی با openbot.create_routine ایجاد کنید، سپس منتظر را باز کنید.",
  "error.backend.markUnreadRemoteUnsupported":
    "علامت گذاری یک پیام به عنوان خوانده نشده فقط برای عامل‌ها موجود در این رایانه در دسترس است.",
  "error.backend.messageDeleteUnsupported": "حذف پیام‌ها توسط این سرور پشتیبانی نمی‌شود.",
  "error.backend.messageDeleteNotFound": "این پیام در چت نیست.",
  "error.backend.messageDeleteBusy": "این پیام بخشی از یک چرخش در حال اجرا است. وقتی نوبت تمام شد آن را حذف کنید.",
  "error.backend.messageDeleteForbidden": "فقط می توانید پیام‌هایی را که ارسال کرده اید حذف کنید.",
  "error.backend.messagePinNotFound": "پیام پین کردن در این چت نیست.",
  "error.backend.messagePinLimit":
    "این چت دارای 50 پیام پین شده است. قبل از اینکه پین ​​دیگری را پین کنید یکی را بردارید.",
  "error.backend.routineFlowHandoffFailed": "روال نمی توانست کار را به این عامل منتقل کند.",
  "error.backend.mcpServerLimit": "OpenBot تا سرورهای {limit} MCP را نگه می دارد.",
  "error.backend.mcpServerNameTaken": "یک سرور MCP به نام {name} از قبل وجود دارد.",
  "error.backend.mcpServerInvalid": "OpenBot نمی‌تواند این پیکربندی سرور MCP را ذخیره کند.",
  "error.backend.mcpHeaderNameInvalid":
    "نام سرصفحه‌ها نمی‌توانند حاوی فاصله یا علامت‌هایی مانند : ( ) / باشند. از نامی مانند Authorization استفاده کنید و کلید یا نشانه را در Value قرار دهید.",
  "error.backend.mcpServerNoAnswer": "سرور در ثانیه {seconds} پاسخ نداد.",
  "error.backend.mcpServerNoAnswerWithOutput": "سرور در ثانیه {seconds} پاسخ نداد. نوشت: {detail}",
  "error.backend.mcpSignInNotAccepted": "سرور آن ورود به سیستم را نپذیرفت.",
  "error.backend.mcpSignInGrantRefused":
    "سرور ورود به سیستم را نپذیرفت. دوباره وارد شوید. اگر مشکل ادامه داشت، مطمئن شوید که حساب شما در همان سایت یا منطقه ای است که این برنامه وجود دارد.",
  "error.backend.mcpSignInAccountRefused":
    "سرور حسابی را که شما با آن وارد شده اید رد کرد. بررسی کنید که این حساب بتواند از این سرویس استفاده کند. برای استفاده از حساب دیگری، از سیستم خارج شوید، سپس دوباره وارد شوید.",
  "error.backend.mcpSignInClientRefused":
    "سرور ورود به سیستم زمانی که ورود به سیستم را کامل کرد، OpenBot را قبول نکرد. دوباره وارد شوید: OpenBot دوباره در سرور ثبت می شود.",
  "error.backend.googleSignInNeedsAccount":
    "ابتدا به حساب OpenBot خود وارد شوید. OpenBot برای تکمیل ورود به سیستم Google به آن نیاز دارد.",
  "error.backend.googleSignInUnavailable":
    "OpenBot نتوانست ورود به سیستم Google را تکمیل کند. بعداً دوباره امتحان کنید.",
  "error.backend.googleMcpDailyLimit":
    "{service} به حد مجاز OpenBot امروز برای این حساب Google رسیده است. فردا دوباره کار میکنه",
  "error.backend.googleMcpLimited": "Google در حال حاضر استفاده محدود از {service} را دارد. بعداً دوباره امتحان کنید.",
  "error.backend.googleAppsLimitReached":
    "{service} متوقف شد: این سرور از محدودیت اعتبار ماهانه خود برای برنامه‌های Google استفاده کرد. مالک یا سرپرست می‌تواند محدودیت را در تنظیمات سرور > برنامه‌های Google تغییر دهد.",
  "error.backend.googleAppsNoCredits":
    "{service} متوقف شد: این سرور اعتبار کافی برای تماس‌های بیشتر با برنامه Google ندارد. مالک یا سرپرست می‌تواند اعتبار را در تنظیمات سرور > برنامه‌های Google خریداری کند.",
  "error.backend.googleAppsCreditsUnavailable":
    "OpenBot اکنون نمی‌تواند برای تماس‌های {service} اعتبار دریافت کند. بعداً دوباره امتحان کنید.",
  "error.backend.googleAppsMonthlyLimit":
    "این سرور هیچ تماس پولی با برنامه Google در این ماه ندارد. اعتبار اضافه کنید، سپس دوباره امتحان کنید.",
  "error.backend.mcpSignInAppRefused":
    "سرور ورود به سیستم، برنامه ورود به سیستم این سرور را نپذیرفت. شناسه مشتری و رمز سرویس گیرنده برنامه ورود به سیستم را بررسی کنید، سپس دوباره وارد شوید.",
  "error.backend.mcpSignInAppSecretMissing":
    "سرور ورود به سیستم به یک رمز مشتری نیاز دارد. رمز سرویس گیرنده را در برنامه ورود به سیستم این سرور وارد کنید، سپس دوباره وارد شوید.",
  "error.backend.mcpCommandNotFound": "دستور پیدا نشد: {command}",
  "error.backend.mcpProviderLimit":
    "این عامل فقط می تواند از تعداد محدودی سرور MCP استفاده کند. برای استفاده از این سرور، یک سرور MCP را که عامل به آن نیاز ندارد خاموش کنید.",
  "error.backend.mcpRegistrationRefused":
    "سرور ورود به سیستم هنوز OpenBot را به عنوان یک برنامه قبول نمی‌کند. حساب شما دلیل نیست. از راه دیگری برای اتصال استفاده کنید، مانند سرور محلی MCP.",
  "error.backend.mcpRegistrationUnavailable":
    "سرور ورود به سیستم نمی‌تواند OpenBot را به عنوان یک برنامه ثبت کند. حساب شما دلیل نیست. برای اتصال، این سرور را در Marketplace، Apps ذخیره کنید، سپس یک برنامه ورود به سیستم را به آن اضافه کنید.",
  "error.backend.mcpSignInAppNeeded":
    "سرور ورود به سیستم نمی‌تواند OpenBot را به عنوان یک برنامه ثبت کند. حساب شما دلیل نیست. برای اتصال، این سرور را در Marketplace، Apps باز کنید، روی Test connection کلیک کنید، سپس یک برنامه ورود به سیستم اضافه کنید.",
  "error.backend.mcpSignInAbandonedGeneric": "ورود به سیستم لغو شد.",
  "error.backend.mcpSignInForgotten": "ورود به سیستم MCP هنگام اجرا فراموش شد.",
  "error.backend.mcpSignInAbandoned": "ورود به سیستم MCP لغو شد.",
  "error.backend.mcpSignInNoBrowser": "این ورود به سیستم MCP نمی‌تواند یک مرورگر را باز کند.",
  "error.backend.mcpSignInNotWebPage": "آدرس ورود به سیستم یک صفحه وب نیست.",
  "error.backend.mcpSignInRequired":
    "این سرور از شما می خواهد که وارد شوید. برای ادامه در مرورگر خود، ورود به سیستم را انتخاب کنید.",
  "error.backend.mcpSignInOnHost": "این سرور درخواست ورود به سیستم می کند. در رایانه میزبان با OpenBot وارد آن شوید.",
  "error.backend.mcpSignInNeedsHttps":
    "این سرور درخواست ورود به سیستم می‌کند و OpenBot فقط از طریق https وارد می‌شود. URL را به {url} تغییر دهید.",
  "error.backend.mcpSignInOtherAddress":
    "این سرور فقط در {url} وارد می‌شود. URL را به این آدرس تغییر دهید، سپس دوباره وارد شوید.",
  "error.backend.mcpSignInCancelled": "ورود به حساب لغو شد.",
  "error.backend.mcpSignInTimedOut": "ورود به سیستم در مرورگر تمام نشد.",
  "error.backend.mcpSignInRefused": "صفحه ورود به سیستم دسترسی را رد کرد. دوباره وارد شوید.",
  "error.backend.mcpSignInResponseTimedOut": "پاسخ ورود به سیستم به موقع نرسید.",
  "error.backend.mcpSignInMetadataUnreadable":
    "OpenBot نتوانست اطلاعات ورود به سیستم این سرور را بخواند. آدرس سرور را بررسی کنید و دوباره امتحان کنید.",
  "error.backend.mcpSignInAnswerUnreadable":
    "سرور ورود به سیستم پاسخی را ارسال کرد که OpenBot قادر به خواندن آن نیست. اگر سرویس یک کلید API یا یک توکن به شما داد، آن را به تنظیمات این سرور اضافه کنید، سپس دوباره اتصال را تست کنید.",
  "error.backend.mcpServerExited":
    "سرور قبل از پاسخ دادن متوقف شد. دستور را در ترمینال اجرا کنید تا خطای آن را ببینید.",
  "error.backend.mcpServerExitedWithOutput": "سرور قبل از پاسخ دادن متوقف شد. نوشته بود: {detail}",
  "error.backend.mcpServerDownloadFailed":
    "سرور راه‌اندازی نشد، زیرا دانلود آن انجام نشد. اتصال اینترنت را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.backend.mcpServerFailedToStart": "سرور شروع نشد: {reason}",
  "error.backend.mcpServerProgramMissing":
    "OpenBot نتوانست سرور MCP {name} را راه‌اندازی کند، زیرا برنامه آن بر روی رایانه ای که OpenBot را اجرا می کند نصب نشده است. برنامه‌ای را که {name} می‌دهد را روی آن رایانه نصب کنید یا {name} را در Marketplace، Apps خاموش کنید.",
  "error.backend.mcpServerToolNameUnsupported":
    "{provider} نمی‌تواند از سرور MCP {name} استفاده کند زیرا نام ابزار {tool} را نمی پذیرد. سایر ارائه دهندگان همچنان می توانند از {name} استفاده کنند.",
  "error.backend.mcpServerToolSchemaUnsupported":
    "{provider} نمی‌تواند از سرور MCP {name} استفاده کند، زیرا ابزار {tool} دارای فرمت ورودی است که {provider} آن را پشتیبانی نمی‌کند. عوامل {provider} بدون {name} کار می کنند. عامل‌ها با ارائه دهندگان دیگر همچنان می توانند از آن استفاده کنند.",
  "error.backend.mcpServerToolCheckPending":
    "عامل‌ها {provider} از سرور MCP {name} در این چت استفاده نمی‌کنند، زیرا {name} لیست ابزار خود را به موقع ارسال نکرده است. زمانی که OpenBot ابزارهای خود را بررسی کرده باشد، یک چت بعدی می تواند از {name} استفاده کند.",
  "error.backend.mcpServerStartAbandoned":
    "{provider} قبل از شروع به کار سرور از انتظار متوقف شد، بنابراین عوامل آن ابزارهای این سرور را دریافت نمی‌کنند.",
  "error.backend.mcpServerStoppedDuringCall": "سرور MCP قبل از اینکه به این تماس پاسخ دهد متوقف شد.",
  "error.backend.mcpToolSchemaRefused":
    "ابزار آن {tool} دارای فرمت ورودی است که این ارائه دهنده قادر به خواندن آن نیست. عامل‌ها سایر ارائه دهندگان هنوز سرور را دریافت می کنند.",
  "error.backend.mcpServerSignInForProvider":
    "{provider} نمی‌تواند از سرور MCP {name} استفاده کند، زیرا سرور درخواست ورود به سیستم می کند. {name} را در Marketplace، Apps باز کنید و ورود به سیستم را انتخاب کنید.",
  "error.backend.mcpServerKeyForProvider":
    "{provider} نمی‌تواند از سرور MCP {name} استفاده کند، زیرا سرور یک کلید می خواهد. {name} را در Marketplace، Apps باز کنید، Edit را انتخاب کنید و کلید صحیح را در قسمت Headers وارد کنید.",
  "error.backend.mcpServerFailedForProvider":
    "{provider} نتوانست سرور MCP {name} را راه‌اندازی کند. {name} را در Marketplace، Apps باز کنید و برای مشاهده علت، Test connection را انتخاب کنید.",
  "error.backend.mcpServerFailedInProvider":
    "{provider} نتوانست سرور MCP {name} را راه‌اندازی کند. ابزارهای آن برای {provider} در دسترس نیستند. {provider} خود سرور را راه‌اندازی می کند، بنابراین تست اتصال در OpenBot می تواند انجام شود. یک چت جدید شروع کنید تا دوباره امتحان کنید.",
  "error.backend.mcpServerTimedOutInProvider":
    "{provider} نتوانست سرور MCP {name} را راه‌اندازی کند، زیرا سرور به موقع پاسخ نداد. یک چت جدید شروع کنید تا دوباره امتحان کنید.",
  "error.backend.mcpServerUnavailableInProvider":
    "{provider} نتوانست سرور MCP {name} را راه‌اندازی کند، زیرا سرور در حال حاضر در دسترس نیست. چند دقیقه صبر کنید، سپس یک چت جدید را شروع کنید تا دوباره امتحان کنید.",
  "error.backend.mcpServerUnreachableInProvider":
    "{provider} نتوانست به سرور MCP {name} دسترسی پیدا کند. {name} را در Marketplace، Apps باز کنید و مطمئن شوید که آدرس آن صحیح است و سرور در حال اجرا است. سپس یک چت جدید را شروع کنید تا دوباره امتحان کنید.",
  "error.backend.githubToolsNotStarted":
    "{provider} نتوانست ابزار GitHub را دریافت کند، زیرا GitHub پاسخ نداد. GitHub را در Marketplace، Apps باز کنید و اگر از شما خواست دوباره آن را وصل کنید. سپس یک چت جدید را شروع کنید تا دوباره امتحان کنید.",
  "error.backend.computerUseNotStarted":
    "{provider} نمی‌تواند استفاده از رایانه را شروع کند، بنابراین عامل‌ها نمی‌توانند اکنون از برنامه‌های دیگر استفاده کنند. یک چت جدید شروع کنید تا دوباره امتحان کنید. اگر دوباره خراب شد، OpenBot را مجددا راه‌اندازی کنید و تنظیمات را در تنظیمات، استفاده از رایانه بررسی کنید.",
  "error.backend.mcpAppReconnect":
    "{name} در ChatGPT از شما می‌خواهد دوباره وارد شوید. {name} را دوباره به ChatGPT متصل کنید، سپس دوباره از عامل بپرسید.",
  "error.backend.mcpAppAutoReview":
    "این برنامه ChatGPT زمانی که عامل دسترسی اول یا کامل را داشته باشد اجرا نمی‌شود. برنامه نیاز به بررسی تأیید خودکار Codex دارد که OpenBot هنوز از آن پشتیبانی نمی‌کند. می‌توانید Workspace را فقط برای دسترسی در تنظیمات عامل امتحان کنید، سپس دوباره از عامل بپرسید.",
  "error.backend.mcpServerSignInPage":
    "سرور MCP {name} از شما خواسته است که در یک صفحه وب وارد شوید. OpenBot این صفحه را برای سرور باز نمی‌کند، بنابراین رد شد. {name} را در Marketplace، Apps باز کنید و وارد شوید، سپس دوباره از عامل بپرسید.",
  "error.backend.mcpServerRequestDeclined":
    "سرور MCP {name} چیزی را درخواست کرد که OpenBot نمی‌تواند نشان دهد، بنابراین OpenBot آن را رد کرد.",
  "error.backend.mcpRequestDeclined":
    "یک سرور MCP چیزی را درخواست کرد که OpenBot نمی‌تواند نشان دهد، بنابراین OpenBot آن را رد کرد.",
  "error.backend.mcpOAuthProxyUnavailable":
    "OpenBot نتوانست اتصال ورود به سیستم محلی خود را برای این سرور شروع کند. OpenBot را مجددا راه‌اندازی کنید، سپس دوباره امتحان کنید.",
  "error.backend.mcpOAuthSignInNeeded":
    "ورود به این سرور MCP به پایان رسیده است. کاربر باید دوباره در OpenBot وارد آن شود.",
  "error.backend.mcpOAuthRequestRefused":
    "سرور MCP این درخواست را رد کرد، اما ورود به آن هنوز فعال است. احتمالاً حساب نمی‌تواند از این ابزار استفاده کند یا ورود به سیستم همه دسترسی‌های لازم را ارائه نکرده است. کاربر می تواند طرح و دسترسی به حساب را در سرویس بررسی کند یا دوباره با OpenBot وارد سرور شود و تمام دسترسی‌هایی را که درخواست می کند اجازه دهد.",
  "error.backend.mcpOAuthScopeNeeded":
    "سرور MCP برای این درخواست به دسترسی بیشتری نسبت به ورود به سیستم نیاز دارد. ورود به سیستم برای سایر ابزارها حفظ می شود. کاربر باید مجدداً با OpenBot وارد سرور شود و اجازه دسترسی درخواستی را بدهد.",
  "error.backend.mcpApprovalDeclined":
    "کاربر این عمل را در OpenBot تأیید نکرد، بنابراین برنامه آن را انجام نداد. آن را دوباره امتحان نکنید مگر اینکه کاربر آن را بخواهد.",
  "error.backend.mcpApprovalClosed":
    "تأیید این اقدام قبل از پاسخ کاربر بسته شد، بنابراین برنامه آن را انجام نداد. قبل از اینکه دوباره آن را امتحان کنید از کاربر بپرسید.",
  "error.backend.mcpApprovalNobodyAnswers":
    "این برنامه تأیید کاربر را برای این عمل می‌خواهد، اما هیچ‌کس نمی‌تواند در این مکالمه به تأییدیه پاسخ دهد، مثلاً در یک مکالمه برنامه چت، یا زمانی که OpenBot نمی‌تواند تشخیص دهد که کدام چت تماس برقرار کرده است. برنامه این کار را انجام نداد. از کاربر بخواهید این کار را در چت OpenBot یا در خود برنامه انجام دهد.",
  "error.backend.mcpApprovalUnavailable":
    "این برنامه برای این اقدام از کاربر تأیید می‌خواهد، اما این عامل هنوز تأیید را نشان نمی‌دهد. چیزی تغییر نکرد. کاربر می تواند این عمل را در خود برنامه، به عنوان مثال در صفحه وب خود انجام دهد.",
  "error.backend.mcpServerUnreachable": "OpenBot نتوانست به سرور برسد. URL و شبکه خود را بررسی کنید.",
  "error.backend.mcpServerCertificateUntrusted":
    "OpenBot به گواهی امنیتی این سرور اعتماد ندارد. مطمئن شوید رایانه ای که OpenBot را اجرا می کند به آن اعتماد دارد. اگر بعد از شروع OpenBot به آن اعتماد کردید، OpenBot را در آن رایانه ترک کنید و دوباره آن را باز کنید.",
  "error.backend.mcpLocalServerOff":
    "هیچ سروری در {address} در این رایانه پاسخ نمی‌دهد. سرور را راه‌اندازی کنید یا آن را در برنامه ای که آن را اجرا می کند روشن کنید، سپس دوباره امتحان کنید.",
  "error.backend.mcpServerBlocked":
    "این کامپیوتر اتصال به سرور را مسدود کرد. فایروال یا نرم‌افزار امنیتی خود را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.backend.mcpServerIncompatible":
    "چیزی در این آدرس پاسخ داده شده است، اما نه به عنوان یک سرور MCP روی Streamable HTTP. URL را بررسی کنید و برنامه ای را که سرور را اجرا می کند به‌روز کنید.",
  "error.backend.mcpServerKeyNotAccepted": "سرور کلید API را قبول نکرد. کلید را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.backend.mcpRemoteBridge":
    "{reason} این دستور پل mcp-remote را اجرا می کند. به جای آن، HTTP قابل جریان را با URL {url} انتخاب کنید، و OpenBot شما را به سیستم وارد می‌کند.",
  "error.backend.oauthNotHttps": "نقطه پایانی OAuth {origin} https نیست، بنابراین اعتبارنامه ارسال نشد.",
  "error.backend.oauthTooManyRedirects": "نقطه پایانی OAuth بارها تغییر مسیر داد.",
  "error.backend.oauthRedirectOrigin": "نقطه پایانی OAuth به {origin} هدایت شد، بنابراین اعتبارنامه‌ها ارسال نشد.",
  "error.backend.oauthTimedOut": "هیچ پاسخی از نقطه پایانی OAuth {origin} به موقع دریافت نشد.",
  "error.backend.oauthResponseTooLarge": "نقطه پایانی OAuth {origin} پاسخی بسیار بزرگ ارسال کرد.",
  "error.backend.oauthResponseUnreadable": "پاسخ نقطه پایانی OAuth {origin} خوانده نشد.",
  "error.backend.mcpOAuthPrivateEndpoint":
    "نقطه پایانی OAuth {origin} در یک شبکه خصوصی است، اما سرور MCP عمومی است، بنابراین اعتبارنامه ارسال نشد.",
  "error.backend.sidebarSectionLimit": "یک سرور می تواند تا نوار کناری {limit} داشته باشد.",
  "error.backend.sectionNameRequired": "نام بخش الزامی است.",
  "error.backend.sectionNameTooLong": "نام بخش خیلی طولانی است.",
  "error.backend.sidebarFolderTooDeep": "پوشه‌ها می توانند تنها سه سطح به عمق بروند.",
  "error.backend.sidebarFolderMoveInvalid": "این پوشه نمی‌تواند به آنجا منتقل شود.",
  "error.backend.libraryFolderName": "نام پوشه باید 1 تا {limit} کاراکتر داشته باشد.",
  "error.backend.libraryFolderLimit": "یک سرور می تواند حداکثر پوشه کتابخانه {limit} داشته باشد.",
  "error.backend.libraryFolderFileLimit": "تعداد زیادی فایل در پوشه‌های کتابخانه وجود دارد.",
  "error.backend.libraryFolderTooDeep": "پوشه‌های کتابخانه فقط می توانند در سطوح {limit} به عمق بروند.",
  "error.backend.libraryFolderGone": "پوشه وجود ندارد یا قبلاً حذف شده است.",
  "error.backend.libraryFolderOtherAgent": "یک فایل فقط می تواند به پوشه ای از عامل خود برود.",
  "error.backend.libraryFolderMoveInvalid": "این پوشه نمی‌تواند به آنجا برود.",
  "error.backend.dashboardCardLimit": "داشبورد فقط می تواند کارت‌های {limit} را در خود جای دهد.",
  "error.backend.dashboardCardGone": "کارت وجود ندارد یا قبلاً حذف شده است.",
  "error.backend.customWidgetLimit": "این سرور فقط می تواند ویجت‌های صفحه اصلی {limit} را نگه دارد.",
  "error.backend.customWidgetGone": "ویجت وجود ندارد یا قبلاً حذف شده است.",
  "error.backend.customWidgetPictureGone": "تصویر ویجت وجود ندارد یا قبلا جایگزین شده است.",
  "error.backend.dashboardCardSize": "کارت نمی‌تواند این اندازه را داشته باشد.",
  "error.backend.dashboardChart": "نمودار روی کارت معتبر نیست.",
  "error.backend.dashboardContent": "عنوان یا محتوای کارت خالی یا خیلی طولانی است.",
  "error.backend.dashboardRefresh": "به‌روز رسانی خودکار نیاز به یک فرمان و فاصله زمانی بین 10 ثانیه تا 1 روز دارد.",
  "error.backend.dashboardPageLimit": "داشبورد فقط می تواند صفحات {limit} را در خود جای دهد.",
  "error.backend.dashboardPageGone": "صفحه وجود ندارد یا قبلاً حذف شده است.",
  "error.backend.dashboardPagePublishUnavailable": "برای انتشار یک صفحه به OpenBot وارد شوید.",
  "error.backend.dashboardPageContent": "عنوان یا متن صفحه خالی یا خیلی طولانی است یا منابع یا روال آن معتبر نیستند.",
  "error.backend.dashboardPageMasked":
    "OpenBot وقتی صفحه ای را نشان می دهد اسرار را پنهان می کند و بخشی از متن {field} را در خط {line}، کاراکتر {column} پنهان می کند. رمز عبور، پین یا کلید ذخیره شده می تواند بخشی از یک کلمه یا رنگ در آنجا باشد، یا یک فیلد در آنجا می تواند یک نام مخفی مانند کلید داشته باشد. آن قسمت را تغییر دهید، سپس صفحه را دوباره بنویسید.",
  "error.backend.workflowFolderLimit": "یک سرور می تواند تا پوشه‌های گردش کار {limit} داشته باشد.",
  "error.backend.workflowFolderPlacementLimit": "تعداد زیادی گردش کار در پوشه‌ها هستند.",
  "error.backend.sectionNameDuplicate": "نام بخش‌ها باید منحصر به فرد باشد.",
  "error.backend.directMessageRequired": "ابتدا یک پیام بنویسید",
  "error.backend.directMessageTooLong": "یک پیام مستقیم می تواند تا نویسه {limit} داشته باشد.",
  "error.backend.directMessageSelf": "شما نمی توانید یک پیام مستقیم برای خود ارسال کنید.",
  "error.backend.readBoundaryUnavailable": "مرز خواندن دیگر در دسترس نیست.",
  "error.backend.sharedFileOutside": "فایل به اشتراک گذاشته شده باید داخل دایرکتوری مشترک باشد.",
  "error.backend.sharedPathIsFolder": "مسیر مشترک یک پوشه است نه یک فایل.",
  "error.backend.pathIsFolder":
    "این پیوند به یک پوشه اشاره می کند نه یک فایل. از عامل بخواهید پیوندی به یک فایل در پوشه بدهد.",
  "error.backend.spreadsheetTooLarge":
    "این کتاب کار برای ویرایش اینجا خیلی بزرگ است. آن را در یک برنامه دیگر باز کنید.",
  "error.backend.spreadsheetSheetMissing": "این برگه دیگر در کتاب کار نیست. دوباره فایل را باز کنید.",
  "error.backend.spreadsheetEditFailed": "OpenBot نتوانست این کتاب کار را تغییر دهد.",
  "error.backend.sharedPathNotFile": "مسیر مشترک یک فایل نیست.",
  "error.backend.workspaceFileOutside": "فایل Workspace باید داخل فضای کاری عامل باشد.",
  "error.backend.workspacePathNotFile": "مسیر فضای کاری یک فایل نیست.",
  "error.backend.workspacePathNotDirectory": "مسیر فضای کاری یک پوشه نیست.",
  "error.backend.workspacePathMissing": "هیچ چیزی در {path} در فضای کاری عامل {root} وجود ندارد.",
  "error.backend.workspacePathMissingForMember": "هیچ چیزی در {path} در فضای کاری عامل وجود ندارد.",
  "error.backend.useChannelTaskControls": "از کنترل‌های وظیفه کانال برای این تکلیف استفاده کنید.",
  "error.backend.editFinished": "این ویرایش قبلاً به پایان رسیده است.",
  "error.backend.editCancelled": "این ویرایش لغو شد، بنابراین پیام متن اصلی خود را حفظ می کند.",
  "error.backend.editSaved": "این ویرایش قبلاً ذخیره شده بود.",
  "error.backend.editSavedDifferent": "این ویرایش قبلاً با مطالب مختلف ذخیره شده بود. تغییرات شما ذخیره نشد.",
  "error.backend.useChannelTaskControlsWork": "از کنترل‌های وظیفه کانال برای کار کانال استفاده کنید.",
  "error.backend.steerTurnChanged": "چرخش فعال قبل از هدایت این پیام تغییر کرد.",
  "error.backend.steerUnsupported": "این ارائه دهنده نمی‌تواند یک پیچ در حال اجرا را هدایت کند. پیام شما در صف می ماند.",
  "error.backend.steerRoutineRun": "یک روال در حال اجرا است. پیام شما در صف می ماند و بعد از روال شروع می شود.",
  "error.backend.steerQueuedOnly": "فقط پیام‌های در صف را می توان هدایت کرد.",
  "error.backend.promptInactive": "این درخواست دیگر فعال نیست.",
  "error.backend.promptAnswerMismatch": "پاسخ سریع با یک سوال فعال مطابقت ندارد.",
  "error.backend.uiBlockAnswerInvalid": "این پاسخ به بلوک عامل نمی خورد.",
  "error.backend.uiBlockActionNotAllowed": "فقط مالک سرور یا یک سرپرست می تواند این عمل را انتخاب کند.",
  "error.backend.approvalInactive": "این تأییدیه دیگر فعال نیست.",
  "error.backend.approvalOwnerOnly": "فقط مالک سرور می تواند این اقدام را تأیید کند.",
  "error.backend.feedbackNeedsPhone":
    "فقط برنامه تلفن OpenBot می تواند این گزارش را ارسال کند، زیرا نسخه تلفن و گزارش پشتیبانی را اضافه می کند. این چت را روی تلفن باز کنید. اگر این پیام را در آنجا مشاهده کردید، برنامه تلفن را به‌روز کنید.",
  "error.backend.takeoverInactive": "این کنترل مرورگر دیگر فعال نیست.",
  "error.backend.authSubmitting": "ارسال احراز هویت در حال انجام است.",
  "error.backend.apiKeyListFailed": "OpenBot نتوانست کلیدهای ذخیره شده API را بخواند.",
  "error.backend.apiKeySaveFailed": "OpenBot نتوانست کلید API را ذخیره کند. دوباره امتحان کنید.",
  "error.backend.apiKeySaving": "کلید API در حال حاضر ذخیره شده است.",
  "error.backend.apiKeyAnswerUnreadable":
    "OpenBot نتوانست کلید API را بخواند. کلیدی با 8000 کاراکتر یا کمتر وارد کنید و انتخاب کنید چه کسی می تواند از آن استفاده کند.",
  "error.backend.vaultItemSaving": "مورد Vault در حال حاضر ذخیره شده است.",
  "error.backend.authRequestInactive": "این درخواست احراز هویت امن دیگر فعال نیست.",
  "error.backend.secureAuthUnavailable": "احراز هویت امن در دسترس نیست.",
  "error.backend.browserUrlRequired": "مرورگر URL مورد نیاز است.",
  "error.backend.browserUrlTooLong": "مرورگر URL خیلی طولانی است.",
  "error.backend.browserTabLimit": "مرورگر می تواند تا {limit} برگه‌های باز داشته باشد.",
  "error.backend.browserProfileMissing":
    "نمایه مرورگر این عامل دیگر وجود ندارد. نمایه دیگری را در تنظیمات عامل انتخاب کنید.",
  "error.backend.browserProfileNotFound": "این نمایه مرورگر دیگر وجود ندارد.",
  "error.backend.browserProfileNameTaken": "نمایه مرورگری با این نام از قبل وجود دارد.",
  "error.backend.browserSessionInUse": "یک برگه همچنان از این جلسه مرورگر استفاده می کند. دوباره امتحان کنید.",
  "error.backend.browserProfileLimit": "شما می توانید تا پروفایل‌های مرورگر {limit} داشته باشید.",
  "error.backend.browserProxyNotFound": "این پروکسی دیگر وجود ندارد.",
  "error.backend.browserProxyAddressInvalid":
    "یک آدرس پروکسی مانند socks5://host:1080 یا http://user:password@host:3128. تایپ کنید",
  "error.backend.browserProxyLimit": "می توانید حداکثر پروکسی {limit} داشته باشید.",
  "error.backend.browserProxyTaken": "یک پروکسی با این آدرس از قبل وجود دارد.",
  "error.backend.browserProxyChanged":
    "این پروکسی بعد از باز کردنش تغییر کرد. دوباره به آن نگاه کنید، سپس دوباره امتحان کنید.",
  "error.backend.browserProxyUnreachable": "پروکسی {name} پاسخ نمی‌دهد، بنابراین صفحه باز نشد.",
  "error.backend.browserProxySignInRefused": "پروکسی {name} ورود به سیستم را رد کرد، بنابراین صفحه باز نشد.",
  "error.backend.browserSystemProxyFailed":
    "پروکسی در تنظیمات رایانه ای که OpenBot را اجرا می کند پاسخ نمی‌دهد یا اتصال را رد می کند، بنابراین صفحه باز نشد. تنظیمات پراکسی آن کامپیوتر را بررسی کنید.",
  "error.backend.browserSystemProxyOrSiteClosed":
    "سایت یا پروکسی در تنظیمات رایانه ای که OpenBot را اجرا می کند بدون پاسخ، اتصال را بسته است، بنابراین صفحه باز نمی‌شود. اگر هیچ سایتی باز نشد، تنظیمات پراکسی آن رایانه را بررسی کنید.",
  "error.backend.browserProfileProxyOrSiteClosed":
    "سایت یا پروکسی این نمایه مرورگر بدون پاسخ، اتصال را بسته است، بنابراین صفحه باز نمی‌شود. اگر هیچ سایتی باز نشد، پروکسی نمایه را بررسی کنید.",
  "error.backend.browserProxyComputerUnreachable":
    "رایانه ای که این نمایه استفاده می کند پاسخ نمی‌دهد، بنابراین صفحه باز نشد.",
  "error.backend.browserProxyMemberComputerOffline":
    "رایانه {name} آفلاین است، بنابراین صفحه باز نشد. OpenBot را در آن رایانه باز کنید. مالک یا سرپرست نیز می‌تواند پروکسی این نمایه مرورگر را به خودکار تغییر دهد.",
  "error.backend.browserProxyComputerOffline":
    "رایانه ای که این نمایه استفاده می کند آفلاین است، بنابراین صفحه باز نشد. OpenBot را در آن رایانه باز کنید. مالک یا سرپرست نیز می‌تواند پروکسی این نمایه مرورگر را به خودکار تغییر دهد.",
  "error.backend.browserProxyComputerSiteNotFound":
    "رایانه ای که این نمایه استفاده می کند نمی‌تواند این سایت را پیدا کند، بنابراین صفحه باز نشد. آدرس را بررسی کنید. اگر هیچ سایتی باز نشد، اتصال اینترنت آن رایانه را بررسی کنید.",
  "error.backend.browserProxyComputerSiteNoAnswer":
    "این سایت به رایانه ای که این نمایه استفاده می کند پاسخ نمی‌دهد، بنابراین صفحه باز نشد. بعداً دوباره امتحان کنید. اگر هیچ سایتی باز نشد، اتصال اینترنت آن رایانه را بررسی کنید.",
  "error.backend.browserProxyComputerLocalAddress":
    "رایانه ای که این نمایه از آن استفاده می کند فقط سایت‌های عمومی را باز می کند. آدرس‌ها را در یک شبکه محلی باز نمی‌کند، بنابراین صفحه باز نشد.",
  "error.backend.browserCertificateUntrusted": "گواهی امنیتی این سایت قابل اعتماد نیست، بنابراین صفحه باز نشد.",
  "error.backend.browserLowMemory":
    "حافظه این سرور کم است، بنابراین مرورگر نمی‌تواند برگه دیگری را باز کند. یک برگه را ببندید، یا منتظر بمانید تا عوامل دیگر تمام شوند.",
  "error.backend.browserNoMemory":
    "حافظه این سرور تقریباً تمام شده است، بنابراین مرورگر اکنون نمی‌تواند یک برگه را باز کند. منتظر بمانید تا عوامل دیگر تمام شوند، سپس دوباره امتحان کنید.",
  "error.backend.browserOpenFailed": "{url} نمی‌تواند باز شود: {reason}",
  "error.backend.popupSecureInput":
    "پنجره‌های بازشو در هنگام ورودی امن مسدود می‌شوند. ورودی ایمن را تمام کنید یا لغو کنید، سپس دوباره از صفحه امتحان کنید.",
  "error.backend.popupUnsupportedType":
    "این نوع پنجره بازشو پشتیبانی نمی‌شود. از یک پیوند معمولی یا دکمه ورود به سیستم در صفحه استفاده کنید.",
  "error.backend.popupUnsupportedAddress":
    "این پنجره از یک آدرس پشتیبانی نشده استفاده می کند. از گزینه ورود به سیستم HTTP یا HTTPS در صفحه استفاده کنید.",
  "error.backend.popupTabLimit": "به محدودیت برگه مرورگر رسیده است. یک برگه را ببندید، سپس دوباره از صفحه امتحان کنید.",
  "error.backend.popupLoadFailed": "پنجره بازشو بارگیری نشد. دوباره سعی کنید از صفحه اصلی وارد شوید.",
  "error.backend.browserTabNotFound": "برگه مرورگر پیدا نشد.",
  "error.backend.authActive": "احراز هویت از قبل فعال است.",
  "error.backend.authWebPageRequired": "احراز هویت ایمن به HTTP یا HTTPS نیاز دارد.",
  "error.backend.authDigitsRange": "کدهای احراز هویت به 4 تا 12 رقم نیاز دارند.",
  "error.backend.authExpired": "درخواست احراز هویت منقضی شده است.",
  "error.backend.authDigitsRequired": "تعداد ارقام درخواستی را وارد کنید.",
  "error.backend.browserViewProtected": "نمای مرورگر در حین احراز هویت محافظت می شود.",
  "error.backend.browserPreviewPageChanged": "صفحه مرورگر در طول پیش نمایش تغییر کرد. دوباره امتحان کنید.",
  "error.backend.browserInputProtected": "ورودی مرورگر در حین احراز هویت محافظت می شود.",
  "error.backend.browserClickMoved":
    "چیزی کلیک نشد. وقتی نشانگر نزدیک شد، صفحه هدف را جابجا کرد و فشار به {element} رفت. یک عکس فوری تازه بگیرید.",
  "error.backend.browserTypingFocusMoved":
    "صفحه قبل از تایپ فوکوس را از هدف دور کرد. چیزی تایپ نشد یک عکس فوری تازه بگیرید.",
  "error.backend.browserTypingFocusMovedWhileTyping":
    "قبل از اینکه تمام متن تایپ شود، صفحه از فوکوس خارج شد. فقط قسمت اول متن در فیلد است. قبل از اینکه دوباره تایپ کنید، یک عکس فوری بگیرید و فیلد را بررسی کنید.",
  "error.backend.browserTypingSubmitSkipped":
    "متن در فیلد است، اما فوکوس صفحه از بین رفت، بنابراین Enter ارسال نشد. دیگر متن را تایپ نکنید. یک عکس فوری تازه بگیرید.",
  "error.backend.mcpServerHttpCredentials": "سرور به {status} پاسخ داد. کلید API یا سایر مشخصات را بررسی کنید.",
  "error.backend.mcpServerHttpUrl":
    "سرور به {status} پاسخ داد. URL را بررسی کنید. پیوند ممکن است اشتباه باشد، منقضی شده باشد یا حذف شده باشد.",
  "error.backend.mcpServerTemporaryFailure": "{host} الان مشکل داره. چند دقیقه دیگر دوباره امتحان کنید.",
  "error.backend.mcpServerBlocksNetwork":
    "{host} اتصالات از شبکه کامپیوتری که OpenBot را اجرا می کند مسدود می کند. ورود مجدد به سیستم کمکی نمی‌کند. بعداً دوباره امتحان کنید یا از شبکه دیگری استفاده کنید.",
  "error.backend.mcpServerBearerKey":
    "این سرور یک کلید API می گیرد، نه ورود به سیستم. در قسمت Headers، کلید را روی Authorization و مقدار را روی حامل، یک فاصله و کلید API خود قرار دهید.",
  "error.backend.mcpSignInAppUrl": "برنامه ورود به سیستم به یک سرور معتبر URL نیاز دارد.",
  "error.backend.mcpSignInAppClientId": "شناسه مشتری برنامه ورود به سیستم را وارد کنید.",
  "error.backend.mcpSignInAppIssuerChanged":
    "سرور ورود به سیستم این سرور MCP تغییر کرد، بنابراین OpenBot برنامه ورود به سیستم را برای آن ارسال نکرد. اگر تغییر درست است، برنامه ورود به سیستم را بردارید و دوباره آن را اضافه کنید.",
  "error.backend.mcpSignInAppNoServer":
    "قبل از افزودن یک برنامه ورود به سیستم، این سرور MCP را به عنوان یک سرور URL ذخیره کنید.",
  "error.backend.mcpSignInAppUnavailable": "این رایانه نمی‌تواند برنامه ورود به سیستم را نگه دارد.",
  "error.backend.taskMoveRefused": "فقط پیامی که به این عامل فرستاده اید به تنهایی می تواند به عنوان یک کار اجرا شود.",
  "error.backend.taskNotFound": "این کار در دسترس نیست.",
  "error.backend.taskClosed": "این وظیفه بسته است. برای ارسال پیام دوباره آن را باز کنید.",
  "error.backend.taskStillRunning": "این وظیفه همچنان ادامه دارد. صبر کنید تا متوقف شود، سپس آن را ببندید.",
  "error.backend.threadNotFound": "این تاپیک در دسترس نیست",
  "error.backend.threadStillRunning": "این تاپیک هنوز ادامه داره آن را متوقف کنید، سپس دوباره امتحان کنید.",
  "error.backend.threadArchived": "این موضوع بایگانی شده است. برای ارسال پیام، آن را بازیابی کنید.",
  "error.backend.threadTitleRequired": "عنوان کوتاهی به تاپیک بدهید",
  "error.backend.threadOpenLimitReached":
    "این عامل دارای نخ‌های باز {count} است. یک رشته را بایگانی کنید، سپس یکی دیگر را شروع یا بازیابی کنید.",
  "error.backend.threadRemoteUnsupported": "موضوعات فقط برای عامل‌ها در این رایانه در دسترس هستند.",
  "error.backend.branchSourceBusy": "قبل از اینکه این چت را منشعب کنید، چرخش فعلی را متوقف کنید.",
  "error.backend.branchMessageNotFound": "شما فقط می توانید از پاسخ تمام شده عامل منشعب شوید.",
  "error.backend.branchRemoteUnsupported": "شعبه‌ها فقط برای عامل‌ها در این رایانه در دسترس هستند.",
  "error.backend.feedbackWithdrawRemoteUnsupported": "برای حذف این گزارش، از عامل بخواهید آن را حذف کند.",
  "error.backend.threadMoveRefused":
    "فقط پیامی که به تنهایی برای این عامل ارسال کرده اید می تواند در یک رشته جدید اجرا شود.",
  "error.backend.taskTitleRequired": "به کار یک عنوان کوتاه بدهید.",
  "error.backend.taskToolInvalid":
    "یک عنوان حداکثر 120 کاراکتر و مختصری که می گوید چه کاری باید انجام دهید، به کار بدهید.",
  "error.backend.taskControlInvalid": "TaskId کاری را که شروع کرده اید بدهید. یک پیام به متن نیز نیاز دارد.",
  "error.backend.taskOwnChatOnly":
    "یک کار را فقط از چت خودتان شروع کنید. یک کانال، یک مکالمه پیام رسانی یا کار دیگری نمی‌تواند شروع شود.",
  "error.backend.taskUnfinishedLimit":
    "این عامل قبلاً وظایف ناتمام {count} دارد. وقتی یکی از آنها تمام شد، کار دیگری را شروع کنید.",
  "error.backend.taskOpenLimitReached":
    "این عامل دارای وظایف باز {count} است. یک کار را ببندید، سپس کار دیگری را شروع یا باز کنید.",
  "error.backend.taskRemoteUnsupported": "وظایف فقط برای عامل‌ها در این رایانه در دسترس است.",
  "error.backend.taskMessageFailed": "OpenBot نمی‌تواند پیام را به کار ارسال کند. بعداً دوباره امتحان کنید.",
  "error.backend.taskStartFailed": "OpenBot نتوانست کار را شروع کند. در عوض کار را در این نوبت انجام دهید.",
  "error.backend.uiBlockActionRunning": "OpenBot هنوز این کار را انجام می دهد. صبر کنید تا انجام شود.",
  "error.backend.gmailDraftChanged":
    "پیش نویس پس از نمایش OpenBot تغییر کرد، بنابراین ارسال نشد. از عامل بخواهید دوباره آن را نشان دهد.",
  "error.backend.gmailSendFailed": "Gmail پیش نویس را ارسال نکرد: {reason}",
  "error.backend.outlookSendFailed": "Outlook پیش نویس را ارسال نکرد: {reason}",
  "error.backend.memorySourceSignedOut":
    "{name} برای این عامل وارد نشده است. از کاربر بخواهید دوباره در تنظیمات شما وارد سیستم شود.",
  "error.backend.memorySourceUnavailable":
    "{name} برای این عامل در دسترس نیست. از کاربر بخواهید آن را دوباره در تنظیمات شما وصل کند.",
  "error.backend.webhookDomainInvalid": "یک نام دامنه، به عنوان مثال hooks.example.com را وارد کنید.",
  "error.backend.webhookDomainUnreachable":
    "OpenBot به https://{domain}. دسترسی پیدا نکرد رکورد DNS و گواهی TLS را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.backend.webhookDomainNotForwarded":
    "{domain} درخواست‌های وب هوک را بدون تغییر به hooks.openbot.run ارسال نمی‌کند. پروکسی را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.backend.dashboardPageChanged": "صفحه داشبورد تغییر کرد. آن را مرور کنید و دوباره امتحان کنید.",
} as const satisfies PartialTranslation<typeof source>;
