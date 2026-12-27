import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/agent";

export const messages = {
  "error.agent.followUpsChange": "تغییر پیش‌فعالی انجام نشد. دسترسی خود را بررسی کنید و دوباره تلاش کنید.",
  "error.agent.followUpsStale": "پیش‌فعالی در دستگاه دیگری تغییر کرده است. آن را دوباره بارگذاری کنید.",
  "error.agent.followUpsRead": "بارگذاری پیش‌فعالی انجام نشد.",
  "error.agent.historyUnavailable":
    "تاریخچه برای این درخواست در دسترس نیست. تاریخچه اخیر را دوباره بخوانید یا برای کارهای کانال از channel_history استفاده کنید.",
  "error.agent.historyArgumentsInvalid":
    "آرگومان‌های تاریخچه نادرست است: {detail} آرگومان‌ها را اصلاح کنید و دوباره تلاش کنید. openbot.tool_describe ساختار را نمایش می‌دهد.",
  "error.agent.toolRequestInvalid":
    "آرگومان‌های کشف ابزار نامعتبر است. از ساختار اعلام‌شده و یک نام کامل اصلی ابزار استفاده کنید.",
  "error.agent.mcpTaskToolsOff":
    "ابزار اجرا نشد. ابزارهای OpenBot در کاری که سرور دیگری یا یک برنامه ارسال کرده خاموش هستند. فقط واگذاری کار اجرا می‌شود، آن هم زمانی که دسترسی فرستنده اجازه دهد. در این کار سراغ ابزارهای دیگر OpenBot نروید. پاسخ خود را به‌صورت متن ارائه دهید.",
  "error.agent.toolCallArgumentsNotObject":
    "ابزار اجرا نشد. در tool_call مقدار arguments باید یک شیء JSON باشد، نه متن. فراخوانی را دوباره طوری ارسال کنید که arguments یک شیء باشد.",
  "error.agent.toolCallDiscoveryTool":
    "ابزار اجرا نشد. tool_call نمی‌تواند openbot.tool_search یا openbot.tool_describe را اجرا کند. آن‌ها را مستقیماً و با همان آرگومان‌ها فراخوانی کنید.",
  "error.agent.toolCallEnvelopeKeys":
    "ابزار اجرا نشد. tool_call فقط name و arguments را می‌پذیرد. آرگومان‌های ابزار را به‌صورت یک شیء داخل arguments بگذارید و فراخوانی را دوباره ارسال کنید.",
  "error.agent.toolCallMissingName":
    "ابزار اجرا نشد. tool_call بدون name است. نام کاملی را که tool_search می‌دهد، مانند openbot.history_read، در name قرار دهید و فراخوانی را دوباره ارسال کنید.",
  "error.agent.toolCallUnknownTool":
    "ابزار اجرا نشد. tool_call ابزاری با این نام پیدا نکرد. از دقیقاً همان نام کاملی که tool_search می‌دهد استفاده کنید، مانند openbot_browser.snapshot.",
  "error.agent.toolCallUnknownToolSuggest":
    "ابزار اجرا نشد. tool_call ابزاری با این نام پیدا نکرد. نام کامل احتمالی {name} است. اگر همان است، فراخوانی را دوباره با آن نام ارسال کنید.",
  "error.agent.toolCallNullValue":
    "ابزار اجرا نشد. {name} در مسیر {paths} به یک شیء یا فهرست نیاز دارد، اما هر یک از این موارد فهرست با مقدار null دریافت شده است. فراخوانی را دوباره ارسال کنید و هر یک از این موارد را به‌صورت رشته‌ای شامل JSON آن بدهید.",
  "error.agent.toolDescribeUnknownNames":
    "tool_describe هیچ ابزار OpenBot با نام {names} پیدا نکرد. این ابزار فقط ابزارهای OpenBot و مرورگر را که openbot.tool_search فهرست می‌کند توضیح می‌دهد، نه ابزارهای MCP.",
  "error.agent.toolDescribeDiscoveryNames":
    "{names} را مستقیماً فراخوانی کنید. tool_describe ابزارهای کشف را توضیح نمی‌دهد.",
  "error.agent.routineScheduleArgumentsInvalid":
    "زمان‌بندی روتین نامعتبر است: {detail} زمان‌بندی را اصلاح کنید و دوباره تلاش کنید. openbot.tool_describe ساختار را نمایش می‌دهد.",
  "error.agent.approvalWhileDeleting": "هنگام حذف عامل نمی‌توان تأیید صادر کرد.",
  "error.agent.accessLocalOnly": "دسترسی عامل را فقط روی رایانه‌ای که عامل را اجرا می‌کند می‌توان تغییر داد.",
  "error.agent.duplicateCleanupFailed": "تکثیر عامل ناموفق بود و کپی ناقص آن نیز حذف نشد.",
  "error.agent.commitEffectsFailed": "تراکنش ثبت شد، اما اعمال آثار ذخیره‌شده آن ناموفق بود.",
  "error.agent.settingsLocalOnly": "تنظیمات عامل را فقط روی رایانه‌ای که عامل را اجرا می‌کند می‌توان تغییر داد.",
  "error.agent.skillsLocalOnly": "مهارت‌ها را فقط روی رایانه‌ای که عامل را اجرا می‌کند می‌توان تغییر داد.",
  "error.agent.addLocalOnly": "عامل‌ها را فقط روی رایانه‌ای که آن‌ها را اجرا می‌کند می‌توان اضافه کرد.",
  "error.agent.joinedServerUpdate": "عامل روی یک سرور متصل‌شده را نمی‌توان از اینجا به‌روزرسانی کرد.",
  "error.agent.searchQueryRequired": "عبارت جستجو لازم است.",
  "error.agent.searchTimedOut": "جستجو بیش از حد طول کشید. از واژه‌های دقیق‌تری استفاده کنید و دوباره تلاش کنید.",
  "error.agent.searchBusy": "اکنون جستجوهای زیادی در حال اجرا است. کمی بعد دوباره تلاش کنید.",
  "error.agent.messageTooLong": "پیام بیش از حد طولانی است.",
  "error.agent.messageOrAttachmentRequired": "یک پیام یا پیوست لازم است.",
  "error.agent.promptAnswersTooLong": "پاسخ‌های پرامپت بیش از حد طولانی است.",
  "error.agent.gone": "این عامل دیگر وجود ندارد.",
  "error.agent.instructionsTooLarge":
    "فایل دستورالعمل‌ها برای باز کردن در اینجا بیش از حد بزرگ است. آن را در یک ویرایشگر متن کوتاه‌تر کنید.",
  "error.agent.instructionsOutside":
    "فایل دستورالعمل‌ها به مکانی خارج از فضای کار عامل پیوند دارد، بنابراین OpenBot آن را باز نمی‌کند.",
  "error.agent.instructionsReadFailed": "خواندن فایل دستورالعمل‌ها انجام نشد.",
  "error.agent.instructionsSaveFailed": "ذخیره فایل دستورالعمل‌ها انجام نشد.",
  "error.agent.profileGenerationBusy": "ساخت پروفایل اکنون شلوغ است. کمی بعد دوباره تلاش کنید.",
  "error.agent.instructionsHiddenSecrets":
    "دستورالعمل‌ها شامل اطلاعات محرمانه‌ای است که اسکریپت‌ها نمی‌توانند ببینند. آن‌ها را در تنظیمات عامل در OpenBot تغییر دهید.",
  "error.agent.routineHiddenText":
    "این روتین بخش‌هایی دارد که اسکریپت‌ها نمی‌توانند ببینند، مانند نشانی‌های ایمیل یا کلیدها، و این به‌روزرسانی آن‌ها را پاک می‌کند. متن را با مقدارهای واقعی ارسال کنید یا روتین را در OpenBot تغییر دهید.",
  "error.agent.instructionsChanged":
    "عامل فایل دستورالعمل‌ها را تغییر داده است. آخرین تغییر شما ذخیره نشد. آن را دوباره اعمال کنید.",
  "error.agent.initialMessageRequired": "پیام اولیه لازم است.",
  "error.agent.initialMessageTooLong": "پیام اولیه بیش از حد طولانی است.",
  "error.agent.setupCleanupFailed": "راه‌اندازی عامل ناموفق بود و عامل ناقص نیز حذف نشد.",
  "error.agent.modelUnavailable": "مدل انتخاب‌شده عامل در دسترس نیست.",
  "error.agent.modelProviderNotConnected": "مدل انتخاب‌شده عامل «{model}» در دسترس نیست: {provider} متصل نیست.",
  "error.agent.modelProviderFailed":
    "مدل انتخاب‌شده عامل «{model}» در دسترس نیست. {provider} دچار خطا شده است: {detail}",
  "error.agent.modelProviderFailedCheck":
    "مدل انتخاب‌شده عامل «{model}» در دسترس نیست. {provider} را در تنظیمات سرور > ارائه‌دهندگان بررسی کنید، سپس دوباره تلاش کنید. آخرین خطا: {detail}",
  "error.agent.modelProviderSignInRequired":
    "مدل انتخاب‌شده عامل «{model}» در دسترس نیست: {provider} نیاز به ورود دارد. وارد {provider} شوید، سپس دوباره تلاش کنید.",
  "error.agent.modelProviderNotInstalled": "مدل انتخاب‌شده عامل «{model}» در دسترس نیست: {provider} نصب نشده است.",
  "error.agent.modelProviderOutdated":
    "مدل انتخاب‌شده عامل «{model}» در دسترس نیست: {provider} نیاز به به‌روزرسانی دارد.",
  "error.agent.modelListEmpty":
    "مدل انتخاب‌شده عامل «{model}» در دسترس نیست: {provider} هیچ مدلی فهرست نکرد. آخرین خطا: {detail}",
  "error.agent.modelListEmptyNoError": "مدل انتخاب‌شده عامل «{model}» در دسترس نیست: {provider} هیچ مدلی فهرست نکرد.",
  "error.agent.modelNotInProviderList": "مدل انتخاب‌شده عامل «{model}» در دسترس نیست: {provider} آن را فهرست نمی‌کند.",
  "error.agent.modelVariantNotListed":
    "مدل انتخاب‌شده عامل «{model}» در دسترس نیست: {provider} آن را فهرست نمی‌کند. از یکی از این مقدارهایی که {provider} برای این مدل فهرست می‌کند استفاده کنید: {models}.",
  "error.agent.modelProviderMismatch": "مدل انتخاب‌شده متعلق به آن ارائه‌دهنده نیست.",
  "error.agent.modelNotListed": "مدل «{model}» در دسترس نیست. مدل‌های در دسترس: {models}.",
  "error.agent.modelEndpointLoading": "مدل «{model}» هنوز در دسترس نیست. {reason} سپس دوباره تلاش کنید.",
  "error.agent.endpointLoading": "{runner} آخرین تغییر این نقطه پایانی را پس از توقف کار فعلی خود می‌خواند.",
  "error.agent.endpointWaitsForAgents":
    "{runner} هنوز کار پس‌زمینه (دستور پس‌زمینه یا زیرعامل) در چت‌های {agents} دارد. {runner} آخرین تغییر این نقطه پایانی را پس از توقف آن کار می‌خواند، حداکثر تا 30 دقیقه پس از آرام شدن آن. راه‌اندازی مجدد {runner} در {settings} آن را همین حالا می‌خواند و آن کار را متوقف می‌کند.",
  "error.agent.endpointWaitsForWork":
    "{runner} هنوز کار پس‌زمینه (دستور پس‌زمینه یا زیرعامل) در چت‌های خود دارد. {runner} آخرین تغییر این نقطه پایانی را پس از توقف آن کار می‌خواند، حداکثر تا 30 دقیقه پس از آرام شدن آن. راه‌اندازی مجدد {runner} در {settings} آن را همین حالا می‌خواند و آن کار را متوقف می‌کند.",
  "error.agent.providerNotListed":
    "هیچ مدل {provider} اکنون در دسترس نیست. برای دیدن مدل‌های در دسترس، list_models را فراخوانی کنید.",
  "error.agent.providerNotReady": "{provider} اکنون نمی‌تواند اجرا شود: {reason} کاربر آن را در {settings} برطرف می‌کند.",
  "error.agent.providerOff": "{provider} خاموش است. کاربر آن را در {settings} روشن می‌کند.",
  "error.agent.creatorModelNotListed":
    "مدل شما «{model}» اکنون در فهرست مدل‌ها نیست، بنابراین عامل جدید نمی‌تواند با آن شروع به کار کند. چند ثانیه دیگر دوباره تلاش کنید، یا ارائه‌دهنده و مدل را روی مدلی که list_models نشان می‌دهد تنظیم کنید.",
  "error.agent.reasoningEffortUnsupported":
    "مدل «{model}» از سطح استدلال «{effort}» پشتیبانی نمی‌کند. سطح‌های پشتیبانی‌شده: {efforts}.",
  "error.agent.reasoningEffortNotConfigurable":
    "مدل «{model}» تنظیم سطح استدلال ندارد، بنابراین نمی‌توانید سطح استدلال آن را تغییر دهید.",
  "error.agent.reasoningEffortsPending":
    "OpenBot هنوز سطح‌های استدلال مدل «{model}» را نخوانده است. فعلاً مدل را بدون سطح استدلال تنظیم کنید و چند دقیقه دیگر آن را دوباره تعیین کنید.",
  "error.agent.providerNotConnected": "{provider} متصل نیست. آن را در تنظیمات سرور > ارائه‌دهندگان متصل کنید.",
  "error.agent.noStartingModelInSettings":
    "{provider} هیچ مدلی در دسترس ندارد و هیچ ارائه‌دهنده واردشده دیگری هم مدلی ندارد. به یک ارائه‌دهنده وارد شوید، یا ارائه‌دهنده پیش‌فرض را در تنظیمات سرور > ارائه‌دهندگان تغییر دهید.",
  "error.agent.noStartingModel":
    "{provider} هیچ مدلی در دسترس ندارد و هیچ ارائه‌دهنده واردشده دیگری هم مدلی ندارد. به یک ارائه‌دهنده وارد شوید، یا ارائه‌دهنده پیش‌فرض را در ارائه‌دهندگان و مجوزها تغییر دهید.",
  "error.agent.waitBeforeProviderChange": "پیش از تغییر ارائه‌دهنده، منتظر بمانید تا نوبت فعال و صف به پایان برسند.",
  "error.agent.waitForTasksBeforeProviderChange":
    "کارهای این عامل در حال اجرا هستند. پیش از تغییر ارائه‌دهنده، منتظر بمانید تا تمام شوند یا آن‌ها را متوقف کنید.",
  "error.agent.waitBeforeClearContext": "پیش از شروع چت جدید، منتظر بمانید تا نوبت فعال و صف به پایان برسند.",
  "error.agent.stopBeforeClearContext":
    "عامل در حال کار است یا پیام‌هایی در صف آن منتظر هستند. عامل را متوقف کنید و پیام‌های منتظر را بردارید، یا صبر کنید تا کارش تمام شود. سپس یک چت جدید شروع کنید.",
  "error.agent.waitBeforeCompactContext": "پیش از فشرده‌سازی زمینه، منتظر بمانید تا نوبت فعال و صف به پایان برسند.",
  "error.agent.waitBeforeDeleteHistory": "پیش از حذف تاریخچه، منتظر بمانید تا نوبت فعال و صف به پایان برسند.",
  "error.agent.compactContextUnavailable": "این عامل اکنون نمی‌تواند زمینه خود را فشرده کند.",
  "error.agent.unknown": "عامل ناشناخته: {id}",
  "error.agent.onlyUserWidensSettings":
    "فقط کاربر می‌تواند به عامل دسترسی کامل بدهد یا کنترل رایانه را روشن کند. از کاربر بخواهید آن را در تنظیمات عامل تغییر دهد.",
  "error.agent.queuedMessageCreateFailed": "ایجاد پیام در صف انجام نشد.",
  "error.agent.messageUnavailable": "این پیام دیگر در دسترس نیست.",
  "error.agent.hostLimit": "یک میزبان حداکثر می‌تواند {limit} عامل داشته باشد.",
  "error.agent.changedWhileDuplicating": "عامل در حین تکثیر تغییر کرد. دوباره تلاش کنید.",
  "error.agent.duplicatedAgentGone": "عامل تکثیرشده دیگر وجود ندارد.",
  "error.agent.stateCorrupt":
    "وضعیت عامل خراب است یا متعلق به نسخه جدیدتری از OpenBot است؛ از بازنویسی آن خودداری می‌شود.",
  "error.agent.oldRoleField":
    "پروفایل‌های ذخیره‌شده عامل از فیلد قدیمی نقش استفاده می‌کنند؛ پیش از راه‌اندازی OpenBot داده‌ها را به‌روزرسانی کنید.",
  "error.agent.duplicateIds": "وضعیت عامل شامل شناسه‌های تکراری است؛ از بازنویسی آن خودداری می‌شود.",
  "error.agent.copyNameFailed": "OpenBot نتوانست یک نام یکتا برای کپی عامل بسازد.",
  "error.agent.endpointRemoved": "نقطه پایانی مورد استفاده این عامل برداشته شده است. مدل دیگری برای آن انتخاب کنید.",
  "error.agent.turnStalled":
    "{provider} دیگر پاسخ نداد، بنابراین OpenBot این نوبت را پایان داد. پیام را دوباره ارسال کنید یا مدل دیگری انتخاب کنید.",
  "error.agent.endpointUnreachable":
    "رایانه‌ای که این عامل را اجرا می‌کند نمی‌تواند به {provider} متصل شود، بنابراین OpenBot این نوبت را پایان داد. مطمئن شوید {provider} در حال اجرا است و این رایانه به آن دسترسی دارد، یا مدل دیگری انتخاب کنید.",
  "error.agent.stepStalled":
    "مرحله «{detail}» مدت طولانی هیچ پیشرفتی نداشت، بنابراین OpenBot این نوبت را پایان داد. پیام را دوباره ارسال کنید.",
  "error.agent.promptCancelled": "{provider} این پیام را پیش از شروع لغو کرد. پیام را دوباره ارسال کنید.",
  "error.agent.toolLoopStopped":
    "{provider} یک مرحله ناموفق را چندین بار تکرار کرد، بنابراین OpenBot این نوبت را متوقف کرد. پیام را دوباره ارسال کنید یا مدل دیگری انتخاب کنید.",
  "error.agent.repeatedStepStopped":
    "{provider} یک مرحله یکسان را چندین بار تکرار کرد، بنابراین OpenBot این نوبت را متوقف کرد. پیام را دوباره ارسال کنید یا مدل دیگری انتخاب کنید.",
  "error.agent.repetitionStopped":
    "{provider} بارها متن یکسانی نوشت، بنابراین OpenBot این نوبت را متوقف کرد. پیام را دوباره ارسال کنید یا مدل دیگری انتخاب کنید.",
  "error.agent.answerCutOff":
    "عامل پیش از تمام کردن پاسخ خود متوقف شد، بنابراین پاسخ کامل نیست. پیام را دوباره ارسال کنید.",
  "error.agent.routineProviderStopped":
    "این روتین متوقف شد زیرا {provider} به‌طور غیرمنتظره متوقف شد. ممکن است کار آن کامل نشده باشد. از عامل بخواهید آن را کامل کند یا روتین را دوباره اجرا کنید.",
  "error.agent.routineRestarted":
    "این روتین متوقف شد زیرا OpenBot راه‌اندازی مجدد شد. ممکن است کار آن کامل نشده باشد. از عامل بخواهید آن را کامل کند یا روتین را دوباره اجرا کنید.",
  "error.agent.compactionConnectionLost":
    "اتصال هنگام فشرده‌سازی زمینه عامل قطع شد، بنابراین کار متوقف شد. اتصال اینترنت خود را بررسی کنید و سپس برای ادامه پیامی ارسال کنید.",
  "error.agent.compactionConnectionLostAddress":
    "اتصال هنگام فشرده‌سازی زمینه عامل قطع شد، بنابراین کار متوقف شد. اتصال اینترنت خود را بررسی کنید. همچنین مطمئن شوید مقدار {variable} در بخش متغیرهای تنظیمات {provider}، نشانی API سرویس مدل شما باشد که معمولاً به /v1 ختم می‌شود. سپس پیامی ارسال کنید.",
  "error.agent.compactionLoopStopped":
    "{provider} بارها زمینه را فشرده کرد و هر بار برای ادامه بیش از حد پر ماند، بنابراین OpenBot این نوبت را متوقف کرد. مدلی با پنجره زمینه بزرگ‌تر انتخاب کنید. اگر شما یا عامل زمان فشرده‌سازی {provider} را تغییر داده‌اید، آن تغییر را برگردانید.",
  "error.agent.compactionLoopFreshSession":
    "{provider} بارها زمینه را فشرده کرد و هر بار برای ادامه بیش از حد پر ماند، بنابراین OpenBot این نوبت را متوقف کرد. پیام بعدی شما یک نشست تازه {provider} در این چت شروع می‌کند. ممکن است عامل برخی جزئیات کارهای قبلی خود را فراموش کند، پس موارد مهم را دوباره بگویید.",
  "error.agent.compactionRepeatStopped":
    "{provider} ناچار شد این چت را بارها در یک نوبت کوتاه کند، زیرا یک فایل یا نتیجه ابزار در پنجره زمینه مدل جا نمی‌شود. OpenBot این نوبت را متوقف کرد. از عامل بخواهید بخش کوچک‌تری از فایل را بخواند یا مدلی با پنجره زمینه بزرگ‌تر انتخاب کنید.",
  "error.agent.selectedGone": "عامل انتخاب‌شده دیگر وجود ندارد.",
  "error.agent.profileEndpointsChanged": "نقاط پایانی سفارشی در حین ساخت پروفایل تغییر کردند. دوباره تلاش کنید.",
  "error.agent.profileInvalid": "ارائه‌دهنده یک پروفایل نامعتبر برگرداند. پرامپت خود را بازنگری کنید.",
  "error.agent.profileSectionUnavailable":
    "بخش ساخته‌شده در دسترس نیست. دوباره تلاش کنید یا یک بخش را به‌صورت دستی انتخاب کنید.",
  "error.agent.profileTimedOut": "مهلت ساخت پروفایل تمام شد. دوباره تلاش کنید.",
  "error.agent.profileDisconnected": "اتصال ارائه‌دهنده در حین ساخت پروفایل قطع شد.",
  "error.agent.profileToolUse": "ارائه‌دهنده تلاش کرد از یک ابزار استفاده کند. پرامپت خود را بازنگری کنید.",
  "error.agent.profileFailed": "ارائه‌دهنده نتوانست پروفایل بسازد. دوباره تلاش کنید.",
  "error.agent.profileTooLarge": "پروفایل ساخته‌شده بیش از حد بزرگ است. پرامپت کوتاه‌تری امتحان کنید.",
  "error.agent.profileNotStarted": "ارائه‌دهنده نتوانست ساخت پروفایل را شروع کند.",
  "error.agent.deletionBusy": "حذف عامل همین حالا در حال انجام است.",
  "error.agent.stopBeforeDelete": "پیش از حذف عامل، آن را متوقف کنید و پیام‌های در صف آن را لغو کنید.",
  "error.agent.setupGuideProtected": "می‌توانید عامل OpenBot را پنهان یا جابه‌جا کنید، اما نمی‌توانید آن را حذف کنید.",
  "error.agent.deleteIncomplete": "داده‌های عامل به‌طور کامل حذف نشدند. حذف عامل را دوباره امتحان کنید.",
  "error.agent.deleteDataDamaged":
    "داده‌های OpenBot روی رایانه‌ای که این عامل را اجرا می‌کند آسیب دیده است، بنابراین حذف عامل ممکن نشد. تلاش دوباره کمکی نمی‌کند. ممکن است برخی فایل‌های این عامل از قبل حذف شده باشند. یک نسخه کپی از پوشه داده‌های OpenBot روی آن رایانه نگه دارید.",
  "error.agent.deleteRepairLater":
    "داده‌های OpenBot روی رایانه‌ای که این عامل را اجرا می‌کند آسیب دیده است و OpenBot اکنون نتوانست آن را ترمیم کند. عامل حذف نشد، اما ممکن است برخی فایل‌های آن از قبل حذف شده باشند. مطمئن شوید رایانه فضای دیسک آزاد دارد و مشغول نیست، سپس بعداً دوباره عامل را حذف کنید.",
  "error.agent.deleteFolderInUse":
    "کار یک عامل دیگر هنوز از پوشه این عامل استفاده می‌کند. پس از پایان آن کار یا بعد از راه‌اندازی مجدد OpenBot دوباره این عامل را حذف کنید.",
  "error.agent.deleteFolderLocked":
    "برنامه دیگری هنوز از پوشه این عامل استفاده می‌کند؛ برای مثال برنامه‌ای که عامل اجرا کرده است. آن برنامه را ببندید یا رایانه‌ای را که این عامل روی آن اجرا می‌شود راه‌اندازی مجدد کنید، سپس دوباره عامل را حذف کنید.",
  "error.agent.deleteFolderNoPermission":
    "OpenBot مجوز برداشتن برخی فایل‌های پوشه این عامل را ندارد. از مدیر رایانه‌ای که این عامل روی آن اجرا می‌شود بخواهید آن‌ها را بردارد، سپس دوباره عامل را حذف کنید.",
  "error.agent.deletedFolderHeld":
    "برنامه دیگری هنوز از پوشه یک عامل حذف‌شده استفاده می‌کند. آن برنامه را ببندید تا OpenBot خودش پوشه را بردارد.",
  "error.agent.deletedFolderRefused":
    "Windows اجازه برداشتن برخی فایل‌های یک عامل حذف‌شده را نداد. برنامه‌هایی را که عامل اجرا کرده ببندید یا رایانه آن را راه‌اندازی مجدد کنید تا OpenBot خودش فایل‌ها را بردارد. اگر فایل‌ها در پوشه «Agents» مربوط به OpenBot باقی ماندند، از مدیر سیستم بخواهید آن‌ها را بردارد.",
  "error.agent.deleteWhenFolderFree":
    "کار دیگری در OpenBot هنوز از پوشه این عامل استفاده می‌کند. OpenBot پس از پایان آن کار این عامل را حذف می‌کند. اگر پیش از آن OpenBot بسته یا راه‌اندازی مجدد شود، دوباره این عامل را حذف کنید.",
  "error.agent.duplicationBusy": "این عامل همین حالا در حال تکثیر است.",
  "error.agent.waitBeforeDuplicate": "پیش از تکثیر عامل، صبر کنید کارش تمام شود و صف آن خالی شود.",
  "error.agent.saveOtherAgent": "این ذخیره متعلق به عامل دیگری است.",
  "error.agent.savedGone": "عامل ذخیره‌شده دیگر وجود ندارد.",
  "error.agent.storedProfileUnreadable":
    "یک پروفایل ذخیره‌شده عامل دارای مقدار ناخوانای «{field}» است؛ پیش از راه‌اندازی OpenBot داده‌ها را به‌روزرسانی کنید.",
  "error.agent.storedProfileUnreadableId":
    "پروفایل ذخیره‌شده عامل {id} دارای مقدار ناخوانای «{field}» است؛ پیش از راه‌اندازی OpenBot داده‌ها را به‌روزرسانی کنید.",
  "error.agent.queueEditRejected": "ویرایش صف رد شد: {reason}",
  "error.agent.computerUseLocalOnly": "کنترل رایانه را فقط روی رایانه‌ای که عامل را اجرا می‌کند می‌توان تغییر داد.",
  "error.agent.automationLocalOnly": "اجرای اسکریپت‌های محلی را فقط روی رایانه‌ای که عامل را اجرا می‌کند می‌توان مجاز کرد.",
  "error.agent.newChatLocalOnly": "فقط رایانه‌ای که عامل را اجرا می‌کند می‌تواند اجازه شروع چت‌های جدید را به آن بدهد.",
  "error.agent.quickAcknowledgementLocalOnly": "فقط رایانه‌ای که عامل را اجرا می‌کند می‌تواند این تنظیم را تغییر دهد.",
  "error.agent.sideQuestionBusy": "سؤال‌های فرعی زیادی در حال اجرا است. کمی بعد دوباره تلاش کنید.",
  "error.agent.sideQuestionFailed": "عامل نتوانست به سؤال فرعی پاسخ دهد. دوباره تلاش کنید.",
  "error.agent.webSearchSignIn": "جستجوی وب به ورود به Codex با حساب ChatGPT نیاز دارد.",
  "error.agent.webSearchBusy": "جستجوها و سؤال‌های فرعی زیادی در حال اجرا است. کمی بعد دوباره تلاش کنید.",
  "error.agent.webSearchFailed": "جستجوی وب به پایان نرسید. دوباره تلاش کنید.",
  "error.agent.webSearchAccount":
    "این حساب {provider} نمی‌تواند از جستجوی وب استفاده کند. طرح آن را بررسی کنید یا با حساب دیگری وارد {provider} شوید.",
  "error.agent.webSearchRefused":
    "{provider} جستجوی وب را رد کرد. ممکن است این شبکه را مسدود کرده باشد: برخی سرویس‌ها VPN، پروکسی یا برخی کشورها را مسدود می‌کنند. همچنین ممکن است حساب اجازه جستجو نداشته باشد. VPN را خاموش کنید یا از شبکه دیگری استفاده کنید، سپس دوباره جستجو کنید. اگر دوباره ناموفق شد، حساب {provider} را بررسی کنید.",
  "error.agent.webSearchProviderBusy": "{provider} شلوغ است. چند دقیقه صبر کنید، سپس دوباره جستجو کنید.",
  "error.agent.webSearchOffline":
    "OpenBot نتوانست برای جستجوی وب به {provider} متصل شود. اتصال اینترنت را بررسی کنید، سپس دوباره جستجو کنید.",
  "error.agent.webSearchUnavailable": "{provider} نتوانست جستجوی وب را انجام دهد.",
  "error.agent.busyMessageModeLocalOnly":
    "رفتار پیام‌ها در هنگام کار عامل را فقط روی رایانه‌ای که عامل را اجرا می‌کند می‌توان تنظیم کرد.",
  "error.agent.backupModelsLocalOnly": "مدل‌های پشتیبان را فقط روی رایانه‌ای که عامل را اجرا می‌کند می‌توان تنظیم کرد.",
  "error.agent.backupModelsAtLimit":
    "هیچ مدل پشتیبانی اکنون نمی‌تواند کار را تحویل بگیرد: همه به سقف مصرف رسیده‌اند یا به‌تازگی ناموفق شده‌اند. مدل‌های یک حساب ممکن است سقف مصرف مشترکی داشته باشند. برای ادامه همین حالا، یک مدل پشتیبان از ارائه‌دهنده یا حساب دیگری اضافه کنید یا منتظر بازنشانی بمانید.",
  "error.agent.backupModelsWorkspaceOnly":
    "هیچ مدل پشتیبانی اکنون نمی‌تواند کار را تحویل بگیرد: در Windows و Linux مدل‌های پشتیبان این عامل با «فقط فضای کار» کار نمی‌کنند. برای ادامه همین حالا، «مجوزها» را در تنظیمات عامل به «دسترسی کامل» تغییر دهید، یک مدل پشتیبان از Claude یا ChatGPT اضافه کنید یا منتظر بازنشانی بمانید.",
  "error.agent.backupModelsProviderPaused":
    "هیچ مدل پشتیبانی اکنون نمی‌تواند کار را تحویل بگیرد: ارائه‌دهنده یک مدل پشتیبان چند بار پیاپی شروع به کار نکرد. OpenBot تلاش می‌کند آن را دوباره راه‌اندازی کند. پس از راه‌اندازی، پیام خود را دوباره ارسال کنید. اگر شروع نشد، ارائه‌دهندگان را تازه‌سازی کنید یا منتظر بازنشانی بمانید.",
  "error.agent.backupNoteAtLimit":
    "{detail}\n\nهیچ مدل پشتیبانی کار را تحویل نگرفت: همه به سقف مصرف رسیده‌اند یا به‌تازگی ناموفق شده‌اند. یک مدل از ارائه‌دهنده دیگری در تنظیمات عامل اضافه کنید.",
  "error.agent.backupNoteWorkspaceOnly":
    "{detail}\n\nهیچ مدل پشتیبانی کار را تحویل نگرفت: مدل پشتیبان در اینجا با «فقط فضای کار» کار نمی‌کند. یک مدل از Claude یا ChatGPT در تنظیمات عامل اضافه کنید.",
  "error.agent.backupNoteProviderPaused":
    "{detail}\n\nهیچ مدل پشتیبانی کار را تحویل نگرفت: ارائه‌دهنده یک مدل پشتیبان چند بار پیاپی شروع به کار نکرد. OpenBot تلاش می‌کند آن را دوباره راه‌اندازی کند.",
  "error.agent.backupNoteStarting":
    "{detail}\n\nهیچ مدل پشتیبانی کار را تحویل نگرفت: ارائه‌دهنده یک مدل پشتیبان هنوز در حال راه‌اندازی بود. لحظه‌ای دیگر دوباره تلاش کنید.",
  "error.agent.backupNoteSignIn":
    "{detail}\n\nهیچ مدل پشتیبانی کار را تحویل نگرفت: باید به ارائه‌دهنده یک مدل پشتیبان وارد شوید. وارد شوید و سپس دوباره تلاش کنید.",
  "error.agent.backupNoteShort": "{detail}\n\nهیچ مدل پشتیبانی آماده نبود.",
  "error.agent.backupNoteUnavailable":
    "{detail}\n\nهیچ مدل پشتیبانی کار را تحویل نگرفت: اکنون هیچ مدلی در دسترس نیست. «مدل‌های پشتیبان» را در تنظیمات عامل بررسی کنید.",
  "error.agent.taskLimitLocalOnly": "محدودیت کارها را فقط روی رایانه‌ای که عامل را اجرا می‌کند می‌توان تنظیم کرد.",
  "error.agent.localScriptsOff": "این عامل اجازه اجرای اسکریپت‌های محلی را نمی‌دهد.",
  "error.agent.localScriptsRateLimited":
    "اسکریپت‌های محلی در یک ساعت گذشته {limit} درخواست پیام یا روتین برای این عامل ارسال کرده‌اند. بعداً دوباره تلاش کنید.",
  "error.agent.automationOff": "این عامل به اسکریپت‌های محلی اجازه اجرای روتین‌هایش را نمی‌دهد.",
  "error.agent.automationPayloadTooLong": "حجم داده بیشتر از {limit} نویسه است.",
  "error.agent.automationRateLimited":
    "اسکریپت‌های محلی در یک ساعت گذشته {limit} بار روتین‌های این عامل را اجرا کرده‌اند. بعداً دوباره تلاش کنید.",
  "error.agent.workspaceOnlyMacOnly":
    "«فقط فضای کار» برای این ارائه‌دهنده فقط روی macOS در دسترس است. در تنظیمات عامل «دسترسی کامل» را انتخاب کنید.",
  "error.agent.lowMemory":
    "حافظه این سرور کم است. پیام شما در صف منتظر می‌ماند و با آزاد شدن حافظه شروع می‌شود. یک طرح بزرگ‌تر حافظه بیشتری به سرور می‌دهد.",
  "error.agent.lowMemoryServer": "حافظه این سرور کم است. پیام شما در صف منتظر می‌ماند و با آزاد شدن حافظه شروع می‌شود.",
  "error.agent.lowMemoryComputer":
    "حافظه این رایانه کم است. پیام شما در صف منتظر می‌ماند و با آزاد شدن حافظه شروع می‌شود. برای آزاد کردن حافظه، برنامه‌هایی را که استفاده نمی‌کنید ببندید.",
  "error.agent.workspaceOnlyToolMissing":
    "«فقط فضای کار» به {tool} نیاز دارد که OpenBot آن را پیدا نکرد. آن را نصب کنید یا در تنظیمات عامل «دسترسی کامل» را انتخاب کنید.",
  "error.agent.codexSandboxUnavailable":
    "«فقط فضای کار» به محیط ایزوله Codex نیاز دارد که Codex نمی‌تواند آن را روی این رایانه راه‌اندازی کند، بنابراین دستورهای عامل ناموفق می‌شوند. در تنظیمات عامل «ابتدا بپرس» یا «دسترسی کامل» را انتخاب کنید.",
  "error.agent.codexSandboxFolderRefused":
    "«فقط فضای کار» نمی‌تواند از پوشه «{folder}» استفاده کند: Windows اجازه نداد Codex از آن محافظت کند. OpenBot آن را کنار گذاشت، پس پیام خود را دوباره ارسال کنید. برای اجازه تغییر فایل‌ها در آنجا، در تنظیمات عامل «ابتدا بپرس» یا «دسترسی کامل» را انتخاب کنید.",
  "error.agent.codexSandboxFoldersFailed":
    "«فقط فضای کار» نتوانست پوشه‌های این عامل را آماده کند، بنابراین دستورهای آن ناموفق می‌شوند. در تنظیمات عامل پوشه‌هایی را که روی دیسک این رایانه نیستند بردارید، یا «ابتدا بپرس» یا «دسترسی کامل» را انتخاب کنید.",
  "error.agent.codexSandboxLinkRefused":
    "«فقط فضای کار» نمی‌تواند از یکی از پوشه‌های این عامل استفاده کند، زیرا مسیر آن از پیوندی می‌گذرد که عامل «فقط فضای کار» می‌تواند آن را تغییر دهد. آن پیوند را بردارید یا در تنظیمات عامل «ابتدا بپرس» یا «دسترسی کامل» را انتخاب کنید.",
  "error.agent.claudeSandboxUnavailable":
    "«فقط فضای کار» به محیط ایزوله Claude نیاز دارد که Claude نمی‌تواند آن را روی این رایانه راه‌اندازی کند: {reason}. در تنظیمات عامل «دسترسی کامل» یا ارائه‌دهنده دیگری را انتخاب کنید.",
  "error.agent.claudeNoSandbox":
    "Claude نمی‌تواند روی این رایانه از محیط ایزوله استفاده کند، بنابراین «فقط فضای کار» برای آن کار نمی‌کند. در تنظیمات عامل «دسترسی کامل» یا ارائه‌دهنده دیگری را انتخاب کنید.",
  "error.agent.claudeSandboxBlocked":
    "«فقط فضای کار» به محیط ایزوله Claude نیاز دارد که Claude نمی‌تواند آن را روی این رایانه راه‌اندازی کند، بنابراین دستورهای عامل ناموفق می‌شوند. در تنظیمات عامل «دسترسی کامل» یا ارائه‌دهنده دیگری را انتخاب کنید.",
  "error.agent.claudeSandboxConnectionBlocked":
    "یک دستور نتوانست به رایانه دیگری متصل شود. در «فقط فضای کار»، محیط ایزوله Claude اجازه نمی‌دهد دستورها مستقیماً به رایانه‌های دیگر متصل شوند، مثلاً با ssh یا به یک پایگاه داده. برای اجازه دادن به این اتصال‌ها، در تنظیمات عامل «دسترسی کامل» یا ارائه‌دهنده دیگری را انتخاب کنید.",
  "error.agent.claudeModelRestricted":
    "سازمان شما اجازه استفاده از {requested} را نمی‌دهد، بنابراین Claude از {effective} استفاده می‌کند.",
  "error.agent.claudeSkillsBlocked":
    "تنظیمات Claude سازمان شما به این عامل اجازه نمی‌دهد از مهارت‌های خود روی این رایانه استفاده کند. عامل همچنان می‌تواند چت کند و از ابزارهای دیگرش استفاده کند.",
  "error.agent.screenCaptureOff":
    "ضبط صفحه برای این عامل خاموش است. کاربر می‌تواند «کنترل رایانه» را در تنظیمات عامل روشن کند.",
  "error.agent.screenCaptureUnavailable": "ضبط صفحه روی این رایانه در دسترس نیست.",
  "error.agent.screenCaptureShared":
    "ضبط صفحه در گفت‌وگوی Slack، Discord یا Telegram کار نمی‌کند، زیرا افراد دیگر فایل‌های آن را دریافت می‌کنند.",
  "error.agent.screenCaptureDeclined": "کاربر اجازه این ضبط صفحه را نداد. چیزی ضبط نشد.",
  "error.agent.creditMediaDeclined": "کاربر اجازه این تولید را نداد. اعتباری مصرف نشد.",
  "error.agent.creditMediaNotSaved": "فایل ساخته شد، اما OpenBot نتوانست آن را در چت ذخیره کند.",
  "error.agent.cardDiskFull":
    "کارت نمایش داده نشد، زیرا دیسک رایانه‌ای که OpenBot را اجرا می‌کند پر است. کاری انجام نشد. به کاربر بگویید فضای دیسک آزاد کند و سپس دوباره درخواست دهد.",
  "error.agent.cardNotSaved":
    "کارت نمایش داده نشد، زیرا OpenBot نتوانست آن را ذخیره کند. کاری انجام نشد. دوباره تلاش کنید.",
  "error.agent.mcpServerDeclined": "کاربر اجازه این تغییر سرور MCP را نداد. چیزی تغییر نکرد.",
  "error.agent.mcpToolDeclined": "کاربر اجازه این فراخوانی ابزار MCP را نداد. ابزار اجرا نشد.",
  "error.agent.mcpServerNotForAgent":
    "برنامه {name} برای این عامل روشن نیست. کاربر می‌تواند در فروشگاه، برنامه‌ها، {name}، عامل‌ها تعیین کند کدام عامل‌ها اجازه استفاده از آن را دارند.",
  "error.agent.mcpServerNotSaved": "سرور MCP پاسخ نداد، بنابراین ذخیره نشد. {error}",
  "error.agent.mcpServerKeysMove":
    "سرور MCP به نام {name} دارای کلیدهایی برای سرور فعلی خود است. از کاربر بخواهید نشانی، دستور، آرگومان‌ها یا نوع انتقال آن را در فروشگاه، برنامه‌ها، {name} تغییر دهد.",
  "error.agent.mcpServerHeadersNeedHttp":
    "سرور MCP به نام {name} یک دستور محلی اجرا می‌کند، بنابراین هدر نمی‌پذیرد. از کاربر بخواهید کلیدهای آن را در فروشگاه، برنامه‌ها، {name} وارد کند.",
  "error.agent.mcpServerHeadersNeedPerson":
    "فقط کاربر این OpenBot، در چت با شما، می‌تواند کلیدهای سرور MCP به نام {name} را وارد کند. از کاربر بخواهید آن‌ها را در فروشگاه، برنامه‌ها، {name} وارد کند.",
  "error.agent.mcpServerBuiltIn":
    "{name} بخشی از OpenBot است، بنابراین ابزارهای MCP نمی‌توانند آن را آزمایش، روشن یا خاموش، یا حذف کنند. کاربر آن را روی رایانه‌ای که OpenBot را اجرا می‌کند کنترل می‌کند: اتصال GitHub در فروشگاه، برنامه‌ها، GitHub، و کنترل رایانه در تنظیمات، کنترل رایانه.",
  "error.agent.mcpServerUnknown":
    "هیچ سرور MCP با نام {name} وجود ندارد. برای دریافت نام‌ها list_mcp_servers را فراخوانی کنید.",
  "error.agent.screenCaptureWindowMissing":
    "آن پنجره اکنون باز نیست. برای دریافت شناسه پنجره‌های فعلی، list_capture_sources را فراخوانی کنید.",
  "error.agent.screenCaptureDisplayMissing":
    "آن نمایشگر اکنون متصل نیست. برای دریافت شناسه نمایشگرهای فعلی، list_capture_sources را فراخوانی کنید.",
  "error.agent.screenCaptureRegionOutside":
    "محدوده انتخابی داخل یک نمایشگر قرار ندارد. از مختصات دسکتاپ داخل محدوده یکی از نمایشگرهای list_capture_sources استفاده کنید.",
  "error.agent.screenCapturePermissionMissing":
    "OpenBot مجوز ضبط صفحه را ندارد. از کاربر بخواهید System Settings > Privacy & Security > Screen & System Audio Recording را باز کند، OpenBot را روشن کند، سپس OpenBot را ببندد و دوباره باز کند.",
  "error.agent.screenCaptureListPermission":
    "OpenBot هنوز مجوز ضبط صفحه را ندارد، بنابراین نمی‌تواند پنجره‌ها را فهرست کند. برای ضبط یک نمایشگر، capture_screen را با هدف screen فراخوانی کنید. ابتدا کاربر ضبط را تأیید می‌کند و سپس macOS می‌تواند مجوز را از کاربر درخواست کند.",
  "error.agent.screenCaptureEmptyWindows":
    "Windows تصویر خالی برگرداند. از کاربر بخواهید قفل رایانه را باز کند و محتوای محافظت‌شده را ببندد. سیاست سازمان نیز ممکن است ضبط صفحه را متوقف کند.",
  "error.agent.screenCaptureFailed": "ضبط صفحه ناموفق بود. دوباره تلاش کنید.",
  "error.agent.screenCaptureDenied":
    "دسکتاپ شما به OpenBot اجازه گرفتن اسکرین‌شات را نداد. در تنظیمات حریم خصوصی دسکتاپ خود اسکرین‌شات را برای OpenBot مجاز کنید، سپس دوباره تلاش کنید.",
  "error.agent.screenCaptureMonitorUnknown":
    "OpenBot نمی‌تواند تشخیص دهد سیستم از کدام نمایشگر ضبط کرده است. به‌جای آن، یک اسکرین‌شات به چت پیوست کنید.",
  "error.agent.terminalNoAgent": "پوشه این عامل روی این رایانه نیست.",
  "error.agent.terminalFailed": "ترمینال نتوانست اجرا شود.",
  "error.agent.retryUnavailable": "اکنون نمی‌توان این نوبت را دوباره امتحان کرد.",
  "error.agent.retryModelUnavailable": "این مدل اکنون برای این عامل در دسترس نیست.",
  "error.agent.memorySourceAccount": "ابتدا وارد برنامه حافظه این عامل شوید.",
} as const satisfies PartialTranslation<typeof source>;
