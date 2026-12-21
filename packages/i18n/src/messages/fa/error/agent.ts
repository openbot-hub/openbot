import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/agent";

export const messages = {
  "error.agent.followUpsChange": "Proactivity تغییر نکرد. دسترسی خود را بررسی کنید و دوباره امتحان کنید.",
  "error.agent.followUpsStale": "فعال بودن در دستگاه دیگری تغییر کرد. دوباره آن را بارگذاری کنید.",
  "error.agent.followUpsRead": "Proactivity بارگیری نشد.",
  "error.agent.historyUnavailable":
    "سابقه برای این درخواست در دسترس نیست. تاریخچه اخیر را دوباره بخوانید یا از channel_history برای کار کانال استفاده کنید.",
  "error.agent.historyArgumentsInvalid":
    "آرگومان‌های تاریخچه نادرست: {detail} آرگومان‌ها را تصحیح کنید و دوباره امتحان کنید. openbot.tool_describe طرحواره را می دهد.",
  "error.agent.toolRequestInvalid":
    "آرگومان‌های کشف ابزار نامعتبر. از طرح اعلام شده و نام ابزار واجد شرایط اصلی استفاده کنید.",
  "error.agent.toolCallArgumentsNotObject":
    "ابزار اجرا نشد. در tool_call، آرگومان‌ها باید یک شی JSON باشند، نه متن. دوباره تماس را با آرگومان‌ها به عنوان یک شی ارسال کنید.",
  "error.agent.toolCallDiscoveryTool":
    "ابزار اجرا نشد. tool_call نمی‌تواند openbot.tool_search یا openbot.tool_describe را اجرا کند. آنها را مستقیماً با همان استدلال‌ها صدا کنید.",
  "error.agent.toolCallEnvelopeKeys":
    "ابزار اجرا نشد. tool_call فقط نام و آرگومان‌ها را می گیرد. آرگومان‌های ابزار را به عنوان یک شی در آرگومان‌ها قرار دهید و دوباره فراخوانی را ارسال کنید.",
  "error.agent.toolCallMissingName":
    "ابزار اجرا نشد. tool_call نامی ندارد. نام واجد شرایطی را که tool_search در نام می دهد، مانند openbot.history_read قرار دهید و دوباره تماس را ارسال کنید.",
  "error.agent.toolCallUnknownTool":
    "ابزار اجرا نشد. tool_call هیچ ابزاری با این نام پیدا نکرد. از نام واجد شرایطی که tool_search می دهد، مانند openbot_browser.snapshot استفاده کنید.",
  "error.agent.toolCallUnknownToolSuggest":
    "ابزار اجرا نشد. tool_call هیچ ابزاری با این نام پیدا نکرد. نام واجد شرایط احتمالاً {name} است. اگر هست، دوباره با آن نام تماس را ارسال کنید.",
  "error.agent.toolCallNullValue":
    "ابزار اجرا نشد. {name} به یک شی یا یک لیست در {paths} نیاز دارد، اما هر یک از این موارد لیست به عنوان پوچ دریافت شدند. دوباره تماس را ارسال کنید و هر یک از این موارد را به عنوان رشته ای که JSON خود را نگه می دارد، بدهید.",
  "error.agent.toolDescribeUnknownNames":
    "tool_describe هیچ ابزار OpenBot با نام {names} یافت نشد. فقط OpenBot و ابزارهای مرورگری را که openbot.tool_search لیست می‌کند، توصیف می‌کند، نه ابزار MCP.",
  "error.agent.toolDescribeDiscoveryNames":
    "مستقیماً با {names} تماس بگیرید. tool_describe ابزارهای کشف را توصیف نمی‌کند.",
  "error.agent.routineScheduleArgumentsInvalid":
    "زمان‌بندی معمول نامعتبر است: {detail} زمان‌بندی را تصحیح کنید و دوباره امتحان کنید. openbot.tool_describe طرحواره را می دهد.",
  "error.agent.approvalWhileDeleting": "در حالی که عامل در حال حذف است نمی توان تأییدیه داد.",
  "error.agent.accessLocalOnly": "دسترسی عامل را فقط می توان در رایانه ای که عامل را اجرا می کند تغییر داد.",
  "error.agent.duplicateCleanupFailed": "کپی عامل انجام نشد و کپی ناقص حذف نشد.",
  "error.agent.commitEffectsFailed": "تراکنش انجام شد، اما اثرات ذخیره شده آن شکست خورد.",
  "error.agent.settingsLocalOnly": "تنظیمات عامل را فقط می توان در رایانه ای که عامل را اجرا می کند تغییر داد.",
  "error.agent.skillsLocalOnly": "مهارت‌ها را فقط می توان در رایانه ای که عامل را اجرا می کند تغییر داد.",
  "error.agent.addLocalOnly": "عوامل را فقط می توان در رایانه ای که آنها را اجرا می کند اضافه کرد.",
  "error.agent.joinedServerUpdate": "یک عامل در سرور متصل از اینجا نمی‌تواند به‌روز شود.",
  "error.agent.searchQueryRequired": "درخواست جست‌وجو مورد نیاز است.",
  "error.agent.searchTimedOut": "جست‌وجو خیلی طول کشید. از کلمات خاص تر استفاده کنید و دوباره امتحان کنید.",
  "error.agent.searchBusy": "اکنون جست‌وجوهای زیادی انجام می شود. به زودی دوباره امتحان کنید.",
  "error.agent.messageTooLong": "پیام خیلی طولانی است",
  "error.agent.messageOrAttachmentRequired": "پیام یا پیوست مورد نیاز است.",
  "error.agent.promptAnswersTooLong": "پاسخ‌های سریع خیلی طولانی هستند.",
  "error.agent.gone": "این عامل دیگر وجود ندارد.",
  "error.agent.instructionsTooLarge":
    "فایل دستورالعمل برای باز کردن اینجا خیلی بزرگ است. آن را در یک ویرایشگر متن کوتاه کنید.",
  "error.agent.instructionsOutside":
    "فایل دستورالعمل به مکانی خارج از فضای کاری عامل پیوند دارد، بنابراین OpenBot آن را باز نمی‌کند.",
  "error.agent.instructionsReadFailed": "نمی توان فایل دستورالعمل را خواند.",
  "error.agent.instructionsSaveFailed": "فایل دستورالعمل ذخیره نشد.",
  "error.agent.profileGenerationBusy": "تولید نمایه مشغول است. به زودی دوباره امتحان کنید.",
  "error.agent.instructionsHiddenSecrets":
    "دستورالعمل‌ها حاوی رازهایی هستند که اسکریپت‌ها نمی‌توانند آنها را ببینند. آنها را در تنظیمات عامل در OpenBot تغییر دهید.",
  "error.agent.instructionsChanged": "عامل فایل دستورالعمل را تغییر داد. آخرین تغییر شما ذخیره نشد. دوباره درستش کن",
  "error.agent.initialMessageRequired": "ارسال پیام اولیه الزامی است",
  "error.agent.initialMessageTooLong": "پیام اولیه خیلی طولانی است.",
  "error.agent.setupCleanupFailed": "تنظیم عامل انجام نشد و عامل ناقص حذف نشد.",
  "error.agent.modelUnavailable": "مدل عامل انتخاب شده در دسترس نیست.",
  "error.agent.modelProviderNotConnected": 'مدل عامل انتخاب شده "{model}" در دسترس نیست: {provider} متصل نیست.',
  "error.agent.modelProviderFailed": 'مدل عامل انتخاب شده "{model}" در دسترس نیست. {provider} یک خطا دارد: {detail}',
  "error.agent.modelProviderFailedCheck":
    'مدل عامل انتخاب شده "{model}" در دسترس نیست. {provider} را در تنظیمات سرور > ارائه دهندگان علامت بزنید، سپس دوباره امتحان کنید. آخرین خطا: {detail}',
  "error.agent.modelProviderSignInRequired":
    'مدل عامل انتخاب شده "{model}" در دسترس نیست: {provider} نیاز به ورود به سیستم دارد. وارد {provider} شوید، سپس دوباره امتحان کنید.',
  "error.agent.modelProviderNotInstalled": 'مدل عامل انتخاب شده "{model}" در دسترس نیست: {provider} نصب نشده است.',
  "error.agent.modelProviderOutdated":
    'مدل عامل انتخاب شده "{model}" در دسترس نیست: {provider} به به‌روز رسانی نیاز دارد.',
  "error.agent.modelListEmpty":
    'مدل عامل انتخاب شده "{model}" در دسترس نیست: {provider} هیچ مدلی را فهرست نکرده است. آخرین خطا: {detail}',
  "error.agent.modelListEmptyNoError":
    'مدل عامل انتخاب شده "{model}" در دسترس نیست: {provider} هیچ مدلی را فهرست نکرده است.',
  "error.agent.modelNotInProviderList": 'مدل عامل انتخاب شده "{model}" در دسترس نیست: {provider} آن را فهرست نمی‌کند.',
  "error.agent.modelVariantNotListed":
    'مدل عامل انتخاب شده "{model}" در دسترس نیست: {provider} آن را فهرست نمی‌کند. از یکی از این مقادیری که {provider} برای این مدل فهرست می کند استفاده کنید: {models}.',
  "error.agent.modelProviderMismatch": "مدل انتخاب شده به آن ارائه دهنده تعلق ندارد.",
  "error.agent.modelNotListed": 'مدل "{model}" در دسترس نیست. مدل‌های موجود: {models} .',
  "error.agent.providerNotListed":
    "هیچ مدل {provider} در حال حاضر موجود نیست. برای دیدن مدل‌های موجود با list_models تماس بگیرید.",
  "error.agent.providerNotReady": "{provider} اکنون نمی‌تواند اجرا شود: {reason} کاربر آن را در {settings} رفع می کند.",
  "error.agent.providerOff": "{provider} خاموش است. کاربر آن را در {settings} روشن می کند.",
  "error.agent.creatorModelNotListed":
    'مدل شما "{model}" اکنون در لیست مدل نیست، بنابراین عامل جدید نمی‌تواند روی آن شروع به کار کند. چند ثانیه دیگر دوباره امتحان کنید یا ارائه دهنده و مدل را روی مدلی تنظیم کنید که list_models نشان می دهد.',
  "error.agent.reasoningEffortUnsupported":
    'مدل "{model}" از تلاش استدلالی "{effort}" پشتیبانی نمی‌کند. تلاش‌های پشتیبانی شده: {efforts}.',
  "error.agent.reasoningEffortNotConfigurable":
    'مدل "{model}" تنظیم تلاش استدلالی ندارد، بنابراین نمی توانید تلاش آن را تغییر دهید.',
  "error.agent.noStartingModelInSettings":
    "{provider} هیچ مدلی در دسترس ندارد و هیچ ارائه‌دهنده دیگری که به سیستم وارد شده است، مدلی ندارد. به یک ارائه دهنده وارد شوید یا ارائه دهنده پیش‌فرض را در تنظیمات سرور ← ارائه دهندگان تغییر دهید.",
  "error.agent.noStartingModel":
    "{provider} هیچ مدلی در دسترس ندارد و هیچ ارائه‌دهنده دیگری که به سیستم وارد شده است، مدلی ندارد. به یک ارائه‌دهنده وارد شوید یا ارائه‌دهنده پیش‌فرض را در ارائه‌دهنده‌ها و مجوزها تغییر دهید.",
  "error.agent.waitBeforeProviderChange": "قبل از تغییر ارائه دهنده منتظر بمانید تا نوبت و صف فعال تمام شود.",
  "error.agent.waitForTasksBeforeProviderChange":
    "وظایف این عامل در حال اجراست. قبل از تغییر ارائه دهنده، منتظر بمانید تا کارشان تمام شود، یا آنها را متوقف کنید.",
  "error.agent.waitBeforeClearContext": "قبل از شروع یک چت جدید منتظر بمانید تا نوبت و صف فعال تمام شود.",
  "error.agent.waitBeforeCompactContext": "قبل از فشرده کردن زمینه، منتظر بمانید تا نوبت و صف فعال تمام شود.",
  "error.agent.waitBeforeDeleteHistory": "قبل از حذف تاریخچه منتظر بمانید تا نوبت و صف فعال تمام شود.",
  "error.agent.compactContextUnavailable": "این عامل اکنون نمی‌تواند زمینه خود را فشرده کند.",
  "error.agent.unknown": "عامل ناشناس: {id}",
  "error.agent.onlyUserWidensSettings":
    "فقط کاربر می تواند به یک عامل دسترسی کامل بدهد یا استفاده از رایانه را روشن کند. از کاربر بخواهید آن را در تنظیمات عامل تغییر دهد.",
  "error.agent.queuedMessageCreateFailed": "امکان ایجاد پیام در صف وجود ندارد.",
  "error.agent.messageUnavailable": "پیام دیگر در دسترس نیست.",
  "error.agent.hostLimit": "یک هاست می تواند تا Agent {limit} داشته باشد.",
  "error.agent.changedWhileDuplicating": "عامل تغییر کرد در حالی که در حال تکرار بود. دوباره امتحان کنید.",
  "error.agent.duplicatedAgentGone": "عامل تکراری دیگر وجود ندارد.",
  "error.agent.stateCorrupt": "وضعیت عامل خراب است یا از نسخه جدیدتر OpenBot است. امتناع از بازنویسی آن",
  "error.agent.oldRoleField":
    "پروفایل‌های عامل ذخیره شده از فیلد نقش قدیمی استفاده می کنند. قبل از شروع OpenBot داده‌ها را به‌روز کنید.",
  "error.agent.duplicateIds": "حالت عامل شامل شناسه‌های عامل تکراری است. امتناع از بازنویسی آن",
  "error.agent.copyNameFailed": "OpenBot نتوانست یک نام کپی عامل منحصر به فرد ایجاد کند.",
  "error.agent.endpointRemoved": "نقطه پایانی که این عامل استفاده می‌کرد حذف شد. مدل دیگری برای آن انتخاب کنید.",
  "error.agent.turnStalled":
    "{provider} دیگر پاسخ نمی‌دهد، بنابراین OpenBot به این نوبت پایان داد. دوباره پیام را ارسال کنید یا مدل دیگری را انتخاب کنید.",
  "error.agent.stepStalled":
    'مرحله "{detail}" برای مدت طولانی هیچ پیشرفتی نشان نداد، بنابراین OpenBot به این چرخش پایان داد. دوباره پیام را ارسال کنید.',
  "error.agent.promptCancelled": "{provider} این پیام را قبل از شروع لغو کرد. دوباره پیام را ارسال کنید.",
  "error.agent.toolLoopStopped":
    "{provider} یک مرحله ناموفق را بارها تکرار کرد، بنابراین OpenBot این چرخش را متوقف کرد. دوباره پیام را ارسال کنید یا مدل دیگری را انتخاب کنید.",
  "error.agent.repeatedStepStopped":
    "{provider} همان مرحله را بارها تکرار کرد، بنابراین OpenBot این چرخش را متوقف کرد. دوباره پیام را ارسال کنید یا مدل دیگری را انتخاب کنید.",
  "error.agent.answerCutOff":
    "عامل قبل از اینکه پاسخ خود را تمام کند متوقف شد، بنابراین پاسخ کامل نیست. دوباره پیام را ارسال کنید.",
  "error.agent.compactionConnectionLost":
    "اتصال متوقف شد در حالی که عامل زمینه خود را فشرده می کرد، بنابراین کار متوقف شد. اتصال اینترنت خود را بررسی کنید، سپس برای ادامه پیامی ارسال کنید.",
  "error.agent.compactionConnectionLostAddress":
    "اتصال متوقف شد در حالی که عامل زمینه خود را فشرده می کرد، بنابراین کار متوقف شد. اتصال اینترنت خود را بررسی کنید. همچنین مطمئن شوید که {variable} در قسمت Variables در تنظیمات {provider} آدرس API سرویس مدل شما است که اغلب به /v1 ختم می شود. سپس یک پیام ارسال کنید.",
  "error.agent.compactionLoopStopped":
    "{provider} بارها و بارها زمینه را فشرده می کرد و هر بار برای ادامه آن بیش از حد پر می ماند، بنابراین OpenBot این چرخش را متوقف کرد. مدلی با پنجره زمینه بزرگتر انتخاب کنید. اگر شما یا عامل هنگام فشرده شدن {provider} تغییر کردید، آن تغییر را لغو کنید.",
  "error.agent.compactionLoopFreshSession":
    "{provider} بارها و بارها زمینه را فشرده می کرد و هر بار برای ادامه آن بیش از حد پر می ماند، بنابراین OpenBot این چرخش را متوقف کرد. پیام بعدی شما یک جلسه جدید {provider} را در این چت شروع می کند. عامل می تواند برخی از جزئیات کار قبلی خود را فراموش کند، بنابراین آنچه مهم است را تکرار کنید.",
  "error.agent.compactionRepeatStopped":
    "{provider} مجبور شد این چت را بارها و بارها در یک نوبت کوتاه کند، زیرا یک فایل یا یک نتیجه ابزار در پنجره زمینه مدل قرار نمی‌گیرد. OpenBot این چرخش را متوقف کرد. از عامل بخواهید قسمت کوچکتری از فایل را بخواند یا مدلی با پنجره زمینه بزرگتر انتخاب کند.",
  "error.agent.selectedGone": "عامل انتخاب شده دیگر وجود ندارد.",
  "error.agent.profileEndpointsChanged": "در حین تولید، نقاط پایانی سفارشی تغییر کردند. دوباره امتحان کنید.",
  "error.agent.profileInvalid": "ارائه دهنده یک نمایه نامعتبر را برگرداند. سعی کنید درخواست خود را اصلاح کنید.",
  "error.agent.profileSectionUnavailable":
    "بخش ایجاد شده در دسترس نیست. دوباره امتحان کنید یا یک بخش را به صورت دستی انتخاب کنید.",
  "error.agent.profileTimedOut": "زمان تولید نمایه تمام شد. دوباره امتحان کنید.",
  "error.agent.profileDisconnected": "هنگام تولید نمایه، ارتباط ارائه‌دهنده قطع شد.",
  "error.agent.profileToolUse": "ارائه دهنده سعی کرد از یک ابزار استفاده کند. سعی کنید درخواست خود را اصلاح کنید.",
  "error.agent.profileFailed": "ارائه دهنده نتوانست نمایه ایجاد کند. دوباره امتحان کنید.",
  "error.agent.profileTooLarge": "نمایه تولید شده خیلی بزرگ است. یک دستور کوتاه تر را امتحان کنید.",
  "error.agent.profileNotStarted": "ارائه دهنده نتوانست تولید نمایه را شروع کند.",
  "error.agent.deletionBusy": "حذف عامل از قبل در حال انجام است.",
  "error.agent.stopBeforeDelete": "عامل را متوقف کنید و پیام‌های در صف آن را قبل از حذف آن لغو کنید.",
  "error.agent.deleteIncomplete": "داده‌های عامل را نمی توان به‌طور کامل حذف کرد. دوباره سعی کنید عامل را حذف کنید.",
  "error.agent.deleteFolderInUse":
    "کار یک عامل دیگر همچنان از پوشه این عامل استفاده می کند. پس از پایان کار یا پس از راه‌اندازی مجدد OpenBot، این عامل را دوباره حذف کنید.",
  "error.agent.deleteFolderLocked":
    "برنامه دیگری همچنان از پوشه این عامل استفاده می کند، برای مثال برنامه ای که عامل شروع کرده است. آن برنامه را ببندید یا رایانه ای را که این عامل روی آن اجرا می شود مجدداً راه‌اندازی کنید، سپس عامل را دوباره حذف کنید.",
  "error.agent.deleteFolderNoPermission":
    "OpenBot اجازه حذف برخی از فایل‌های موجود در پوشه این عامل را ندارد. از سرپرست رایانه ای که این عامل روی آن اجرا می شود بخواهید آنها را حذف کند، سپس دوباره عامل را حذف کنید.",
  "error.agent.deleteWhenFolderFree":
    "کار یک عامل دیگر همچنان از پوشه این عامل استفاده می کند. OpenBot پس از پایان کار، این عامل را حذف می کند.",
  "error.agent.duplicationBusy": "این عامل قبلاً در حال تکرار است.",
  "error.agent.waitBeforeDuplicate": "منتظر بمانید تا عامل به پایان برسد و قبل از کپی کردن، صف آن را پاک کنید.",
  "error.agent.saveOtherAgent": "این ذخیره متعلق به یک عامل دیگر است.",
  "error.agent.savedGone": "عامل ذخیره شده دیگر وجود ندارد.",
  "error.agent.storedProfileUnreadable":
    'یک نمایه عامل ذخیره شده دارای مقدار "{field}" غیرقابل خواندن است. قبل از شروع OpenBot داده‌ها را به‌روز کنید.',
  "error.agent.storedProfileUnreadableId":
    'نمایه عامل ذخیره شده {id} دارای مقدار "{field}" غیرقابل خواندن است. قبل از شروع OpenBot داده‌ها را به‌روز کنید.',
  "error.agent.queueEditRejected": "ویرایش صف رد شد: {reason}",
  "error.agent.computerUseLocalOnly": "استفاده از رایانه فقط در رایانه ای که عامل را اجرا می کند قابل تغییر است.",
  "error.agent.automationLocalOnly": "اسکریپت‌های محلی فقط روی رایانه ای که عامل را اجرا می کند مجاز است.",
  "error.agent.newChatLocalOnly":
    "فقط رایانه ای که عامل را اجرا می کند می تواند به آن اجازه دهد چت‌های جدیدی را شروع کند.",
  "error.agent.quickAcknowledgementLocalOnly": "فقط رایانه ای که عامل را اجرا می کند می تواند این تنظیم را تغییر دهد.",
  "error.agent.sideQuestionBusy": "سوالات جانبی زیادی در حال اجرا هستند. به زودی دوباره امتحان کنید.",
  "error.agent.sideQuestionFailed": "عامل نتوانست به سوال جانبی پاسخ دهد. دوباره امتحان کنید.",
  "error.agent.webSearchSignIn": "جست‌وجوی وب نیاز به ورود به سیستم Codex با یک حساب ChatGPT دارد.",
  "error.agent.webSearchBusy": "جست‌وجوها و سوالات جانبی بسیار زیادی در حال اجرا هستند. به زودی دوباره امتحان کنید.",
  "error.agent.webSearchFailed": "جست‌وجوی وب به پایان نرسید. دوباره امتحان کنید.",
  "error.agent.busyMessageModeLocalOnly":
    "کاری که پیام‌ها در حین کار کردن عامل انجام می‌دهند را فقط می‌توان در رایانه‌ای که عامل را اجرا می‌کند تنظیم کرد.",
  "error.agent.backupModelsLocalOnly": "مدل‌های پشتیبان را فقط می‌توان روی رایانه‌ای تنظیم کرد که عامل را اجرا می‌کند.",
  "error.agent.backupModelsAtLimit":
    "هیچ مدل پشتیبان‌گیری نمی‌تواند اکنون کنترل شود: هر کدام به حد مجاز استفاده خود رسیده یا مدت کوتاهی پیش شکست خورده است. مدل‌های یک حساب می‌توانند یک محدودیت مشترک داشته باشند. اکنون برای ادامه، یک مدل پشتیبان از ارائه‌دهنده دیگر یا حساب دیگری اضافه کنید یا منتظر بازنشانی باشید.",
  "error.agent.backupModelsWorkspaceOnly":
    "هیچ مدل پشتیبان‌گیری نمی‌تواند اکنون کنترل شود: در Windows و Linux، مدل‌های پشتیبان این عامل فقط با Workspace کار نمی‌کنند. اکنون برای ادامه، مجوزها را به دسترسی کامل در تنظیمات عامل تغییر دهید، یک مدل پشتیبان از Claude یا ChatGPT اضافه کنید، یا منتظر تنظیم مجدد باشید.",
  "error.agent.taskLimitLocalOnly": "محدودیت کار را فقط می توان در رایانه ای تنظیم کرد که عامل را اجرا می کند.",
  "error.agent.localScriptsOff": "این عامل به اسکریپت‌های محلی اجازه نمی‌دهد.",
  "error.agent.localScriptsRateLimited":
    "اسکریپت‌های محلی این عامل {limit} پیام یا درخواست‌های معمول را در یک ساعت گذشته ارسال کردند. بعداً دوباره امتحان کنید.",
  "error.agent.automationOff": "این عامل به اسکریپت‌های محلی اجازه نمی‌دهد روال‌های خود را اجرا کنند.",
  "error.agent.automationPayloadTooLong": "محموله بیشتر از کاراکترهای {limit} است.",
  "error.agent.automationRateLimited":
    "اسکریپت‌های محلی در یک ساعت گذشته، روال‌های این عامل را {limit} بارها اجرا کردند. بعداً دوباره امتحان کنید.",
  "error.agent.workspaceOnlyMacOnly":
    "فقط فضای کاری برای این ارائه دهنده فقط در macOS در دسترس است. دسترسی کامل را در تنظیمات عامل انتخاب کنید.",
  "error.agent.lowMemory":
    "حافظه این سرور کم است. پیام شما در صف منتظر می ماند و زمانی که حافظه آزاد شد شروع می شود. یک طرح بزرگتر به سرور حافظه بیشتری می دهد.",
  "error.agent.lowMemoryServer":
    "حافظه این سرور کم است. پیام شما در صف منتظر می ماند و زمانی که حافظه آزاد شد شروع می شود.",
  "error.agent.workspaceOnlyToolMissing":
    "فضای کاری فقط به {tool} نیاز دارد که OpenBot آن را پیدا نکرد. آن را نصب کنید یا دسترسی کامل را در تنظیمات عامل انتخاب کنید.",
  "error.agent.codexSandboxUnavailable":
    "Workspace فقط به جعبه شنی Codex نیاز دارد که Codex نمی‌تواند آن را در این رایانه راه‌اندازی کند، بنابراین دستورات عامل با شکست مواجه می شوند. در تنظیمات عامل گزینه Ask first یا Full access را انتخاب کنید.",
  "error.agent.codexSandboxLinkRefused":
    "فقط Workspace نمی‌تواند از یکی از پوشه‌های این عامل استفاده کند، زیرا مسیر آن از طریق پیوندی می گذرد که فقط یک عامل Workspace می تواند آن را تغییر دهد. آن پیوند را حذف کنید یا در تنظیمات عامل، ابتدا درخواست یا دسترسی کامل را انتخاب کنید.",
  "error.agent.claudeSandboxUnavailable":
    "Workspace فقط به جعبه ایمنی Claude نیاز دارد که Claude نمی‌تواند در این رایانه راه‌اندازی کند: {reason}. دسترسی کامل یا ارائه دهنده دیگری را در تنظیمات عامل انتخاب کنید.",
  "error.agent.claudeNoSandbox":
    "Claude نمی‌تواند از جعبه ایمنی در این رایانه استفاده کند، بنابراین Workspace فقط برای آن کار نمی‌کند. دسترسی کامل یا ارائه دهنده دیگری را در تنظیمات عامل انتخاب کنید.",
  "error.agent.claudeSandboxBlocked":
    "Workspace فقط به جعبه شنی Claude نیاز دارد، که Claude نمی‌تواند در این رایانه راه‌اندازی کند، بنابراین دستورات عامل با شکست مواجه می شوند. دسترسی کامل یا ارائه دهنده دیگری را در تنظیمات عامل انتخاب کنید.",
  "error.agent.screenCaptureOff":
    "ضبط صفحه برای این عامل خاموش است. کاربر می تواند استفاده از رایانه را در تنظیمات عامل روشن کند.",
  "error.agent.screenCaptureUnavailable": "ضبط صفحه در این رایانه در دسترس نیست.",
  "error.agent.screenCaptureShared":
    "ضبط صفحه در مکالمه Slack، Discord یا Telegram کار نمی‌کند، زیرا افراد دیگر فایل‌های آن را دریافت می کنند.",
  "error.agent.screenCaptureDeclined": "کاربر اجازه این تصویربرداری از صفحه را نداد. چیزی دستگیر نشد.",
  "error.agent.creditMediaDeclined": "کاربر اجازه این نسل را نداد. اعتباری خرج نشد.",
  "error.agent.creditMediaNotSaved": "فایل ساخته شد، اما OpenBot نتوانست آن را در چت ذخیره کند.",
  "error.agent.mcpServerDeclined": "کاربر اجازه این تغییر سرور MCP را نداد. هیچ چیز تغییر نکرد.",
  "error.agent.mcpToolDeclined": "کاربر اجازه این تماس ابزار MCP را نداد. ابزار اجرا نشد.",
  "error.agent.mcpServerNotSaved": "سرور MCP پاسخ نداد، بنابراین ذخیره نشد. {error}",
  "error.agent.mcpServerKeysMove":
    "سرور MCP {name} کلیدهای سرور فعلی خود را نگه می دارد. از کاربر بخواهید آدرس، فرمان، آرگومان‌ها یا انتقال خود را در Marketplace، Apps، {name} تغییر دهد.",
  "error.agent.mcpServerHeadersNeedHttp":
    "سرور MCP {name} یک فرمان محلی را اجرا می کند، بنابراین هیچ هدری نمی‌گیرد. از کاربر بخواهید کلیدهای خود را در Marketplace، Apps، {name} وارد کند.",
  "error.agent.mcpServerHeadersNeedPerson":
    "فقط کاربر این OpenBot در چت با شما می تواند کلیدهای سرور MCP {name} را بدهد. از کاربر بخواهید آنها را در Marketplace، Apps، {name} وارد کند.",
  "error.agent.mcpServerBuiltIn":
    "{name} بخشی از OpenBot است، بنابراین ابزارهای MCP نمی‌توانند آن را آزمایش، روشن یا خاموش یا حذف کنند. کاربر آن را روی رایانه‌ای که OpenBot اجرا می‌کند کنترل می‌کند: اتصال GitHub در بازار، برنامه‌ها، GitHub و استفاده از رایانه در تنظیمات، استفاده از رایانه.",
  "error.agent.mcpServerUnknown": "هیچ سرور MCP {name} نام ندارد. لیست_mcp_servers را برای نام‌ها فراخوانی کنید.",
  "error.agent.screenCaptureWindowMissing":
    "اون پنجره الان باز نیست برای دریافت شناسه‌های پنجره فعلی با list_capture_sources تماس بگیرید.",
  "error.agent.screenCaptureDisplayMissing":
    "آن نمایشگر در حال حاضر متصل نیست. برای دریافت شناسه‌های نمایش فعلی با list_capture_sources تماس بگیرید.",
  "error.agent.screenCaptureRegionOutside":
    "منطقه داخل یک نمایشگر نیست. از نقاط دسکتاپ در محدوده یک نمایشگر از list_capture_sources استفاده کنید.",
  "error.agent.screenCapturePermissionMissing":
    "OpenBot مجوز ضبط صفحه را ندارد. از کاربر بخواهید تنظیمات سیستم > حریم خصوصی و امنیت > ضبط صدای صفحه و سیستم را باز کند، OpenBot را روشن کند، سپس خارج شود و OpenBot را دوباره باز کند.",
  "error.agent.screenCaptureListPermission":
    "OpenBot هنوز مجوز ضبط صفحه را ندارد، بنابراین نمی‌تواند ویندوزها را فهرست کند. برای گرفتن یک نمایشگر، capture_screen را با صفحه هدف تماس بگیرید. کاربر ابتدا عکسبرداری را تایید می کند و سپس macOS می تواند از کاربر اجازه بخواهد.",
  "error.agent.screenCaptureEmptyWindows":
    "Windows یک تصویر خالی داد. از کاربر بخواهید قفل رایانه را باز کند و محتوای محافظت شده را ببندد. خط مشی سازمان همچنین می تواند ضبط صفحه را متوقف کند.",
  "error.agent.screenCaptureFailed": "ضبط صفحه نمایش ناموفق بود. دوباره امتحان کنید.",
  "error.agent.screenCaptureDenied":
    "دسکتاپ شما به OpenBot اجازه اسکرین شات گرفتن را نداد. در تنظیمات حریم خصوصی دسکتاپ خود، تصاویر صفحه را برای OpenBot مجاز کنید، سپس دوباره امتحان کنید.",
  "error.agent.terminalNoAgent": "پوشه این عامل در این رایانه نیست.",
  "error.agent.terminalFailed": "ترمینال نمی‌تواند راه‌اندازی شود.",
  "error.agent.retryUnavailable": "اکنون نمی توان این نوبت را دوباره امتحان کرد.",
  "error.agent.retryModelUnavailable": "این مدل در حال حاضر برای این عامل موجود نیست.",
  "error.agent.memorySourceAccount": "ابتدا به برنامه حافظه این عامل وارد شوید.",
} as const satisfies PartialTranslation<typeof source>;
