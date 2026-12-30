import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/import";

export const messages = {
  "error.import.manifestNotJson": "{manifest} یک JSON معتبر نیست.",
  "error.import.notAgentExport": "{manifest} یک فایل خروجی عامل OpenBot نیست.",
  "error.import.newerExportSkill":
    "این خروجی با نسخه جدیدتری از مهارت خروجی گرفتن ساخته شده است. OpenBot را به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.import.noAgents": "این خروجی هیچ عاملی ندارد.",
  "error.import.tooManyAgents": "این خروجی بیش از {limit} عامل دارد.",
  "error.import.tooManyChannels": "این خروجی بیش از {limit} کانال دارد.",
  "error.import.channelSkipped": "{name}: این کانال رد شد چون هیچ‌یک از عامل‌های آن در فایل خروجی نیستند.",
  "error.import.membersLeftOut": "{name}: اعضایی که عامل موجود در این خروجی نیستند نادیده گرفته شدند.",
  "error.import.leadNotMember": "{name}: سرپرست عضو نیست، بنابراین کانال سرپرستی ندارد.",
  "error.import.routineLimit": "{name}: فقط {limit} روتین اول درون‌ریزی می‌شوند.",
  "error.import.routineInvalid": "{name}: روتین «{routine}» رد شد چون نام، متن یا زمان‌بندی آن نامعتبر است.",
  "error.import.memoriesSkipped": {
    one: "{name}: {count} حافظه رد شد چون خالی یا طولانی‌تر از {limit} نویسه است.",
    other: "{name}: {count} حافظه رد شدند چون خالی یا طولانی‌تر از {limit} نویسه هستند.",
  },
  "error.import.memoryLimit": "{name}: فقط {limit} حافظه اول درون‌ریزی می‌شوند.",
  "error.import.memoryInclusionReset":
    "{name}: OpenBot نتوانست بازیابی کند کدام حافظه‌ها در هر چت استفاده می‌شوند، بنابراین دوباره آن‌ها را انتخاب کرد.",
  "error.import.manifestMissing": "خروجی باید شامل {manifest} باشد.",
  "error.import.skillFolderMissing": "{name}: پوشه مهارت {skill} فایل SKILL.md ندارد.",
  "error.import.avatarSkipped": "{name}: آواتار رد شد چون فایل PNG، JPEG یا WebP با حجم کمتر از 512 KB نیست.",
  "error.import.exportClosed": "فایل خروجی دیگر باز نیست. دوباره آن را انتخاب کنید.",
  "error.import.agentNotInExport": "مورد انتخاب‌شده نام عاملی را دارد که در خروجی وجود ندارد.",
  "error.import.channelNotInExport": "مورد انتخاب‌شده نام کانالی را دارد که در خروجی وجود ندارد.",
  "error.import.serverAgentLimit": "هر سرور می‌تواند حداکثر {limit} عامل داشته باشد.",
  "error.import.exportChanged": "خروجی پس از بررسی تغییر کرده است. دوباره آن را انتخاب کنید.",
  "error.import.noMembersImported": "هیچ‌یک از عامل‌های آن درون‌ریزی نشدند.",
  "error.import.leadNotImported": "{name}: سرپرست آن درون‌ریزی نشد، بنابراین سرپرستی ندارد.",
  "error.import.routineSkipped": "{name}: روتین «{routine}» رد شد. {reason}",
  "error.import.fileRenamed": "{name}: {file} از قبل وجود دارد، بنابراین این نسخه با نام {saved} ذخیره شد.",
  "error.import.fileSkipped": "{name}: فایل {file} رد شد. {reason}",
  "error.import.chooseZip": "یک فایل .zip انتخاب کنید.",
  "error.import.unsafeFile": "خروجی شامل یک فایل ناامن است: {name}",
  "error.import.tooManyFiles": "خروجی باید {limit} فایل یا کمتر داشته باشد.",
  "error.import.diskSpace":
    "{name}: فایل‌های آن به {size} GB فضای آزاد دیسک نیاز دارند و فقط {free} GB آزاد است. فضا را آزاد کنید، سپس عامل را دوباره درون‌ریزی کنید.",
  "error.import.remoteExpandedTooLarge": "خروجی پس از باز شدن باید کمتر از 500 MB و {limit} فایل باشد.",
  "error.import.zipInvalid":
    "فایل انتخاب‌شده یک .zip معتبر نیست. اگر Grok Bot هنوز در حال ذخیره آن است، صبر کنید و دوباره آن را انتخاب کنید.",
  "error.import.entryDamaged": "این فایل در خروجی آسیب دیده است.",
  "error.import.foldersSkipped": {
    one: "{count} فایل در پوشه‌های .git و node_modules نادیده گرفته شد. یک ابزار می‌تواند آن را دوباره بسازد.",
    other: "{count} فایل در پوشه‌های .git و node_modules نادیده گرفته شدند. یک ابزار می‌تواند آن‌ها را دوباره بسازد.",
  },
  "error.import.fullPathsSkipped": {
    one: "{count} فایل نادیده گرفته شد چون نام آن یک مسیر کامل رایانه است.",
    other: "{count} فایل نادیده گرفته شدند چون نام آن‌ها مسیر کامل رایانه است.",
  },
  "error.import.fullPathSkillsSkipped": {
    one: "{name}: {count} مهارت نادیده گرفته شد چون نام پوشه آن یک مسیر کامل رایانه است.",
    other: "{name}: {count} مهارت نادیده گرفته شدند چون نام پوشه آن‌ها مسیر کامل رایانه است.",
  },
  "error.import.onlyFullPaths":
    "همه نام‌های فایل در خروجی مسیر کامل رایانه هستند، بنابراین هیچ چیزی قابل درون‌ریزی نیست. خروجی را دوباره با عامل خروجی OpenBot بسازید.",
  "error.import.transferChannelThreadsLeftOut": "رشته‌های {name} منتقل نمی‌شوند. چت اصلی آن منتقل می‌شود.",
  "error.import.transferFoldersLeftOut":
    "پوشه‌هایی مانند node_modules، .venv و .git از فایل‌های فضای کار کنار گذاشته می‌شوند.",
  "error.import.empty": "خروجی خالی است.",
  "error.import.remoteZipTooLarge":
    "برای درون‌ریزی به سروری که به آن پیوسته‌اید، فایل خروجی باید یک فایل .zip کمتر از 100 MB باشد.",
  "error.import.hostBusy": "سرور در حال خواندن خروجی‌های دیگری است. چند دقیقه دیگر دوباره تلاش کنید.",
  "error.import.uploadDiskSpace":
    "این خروجی به {size} GB فضای آزاد دیسک روی سرور نیاز دارد و فقط {free} GB آزاد است. فضا را روی سرور آزاد کنید، سپس دوباره خروجی را انتخاب کنید.",
  "error.import.remoteZipTooLargeOldHost":
    "این سرور خروجی تا سقف 100 MB را می‌پذیرد. برای درون‌ریزی خروجی بزرگ‌تر، OpenBot را روی سرور به‌روزرسانی کنید.",
  "error.import.skillKept":
    "{name}: سرور از قبل مهارت «{skill}» را دارد، بنابراین عامل از همان مهارت استفاده می‌کند. از یک مدیر بخواهید آن را به‌روزرسانی کند.",
  "error.import.skillRenamed":
    "{name}: نام مهارت «{skill}» بیش از حد شبیه نام مهارت دیگری است، بنابراین با نام «{renamed}» ذخیره شد.",
  "error.import.hermesNoProfiles":
    "این پوشه هیچ پروفایل Hermes ندارد. پوشه Hermes را که شامل config.yaml یا SOUL.md است انتخاب کنید.",
  "error.import.hermesClosed": "پروفایل‌های Hermes دیگر باز نیستند. دوباره آن‌ها را بخوانید.",
  "error.import.hermesProfileMissing": "مورد انتخاب‌شده نام پروفایل Hermes را دارد که خوانده نشده است.",
  "error.import.hermesSoulLong":
    "{name}: فایل SOUL.md طولانی‌تر از {limit} نویسه است، بنابراین دستورالعمل‌ها ابتدای آن را نگه می‌دارند. فایل کامل در imported/hermes/SOUL.md قرار دارد.",
  "error.import.hermesSkillSkipped": "{name}: مهارت «{skill}» رد شد. {reason}",
  "error.import.hermesSkillCodeAdded":
    "این مهارت کدی دارد که هنگام خواندن پروفایل‌ها وجود نداشت. برای اجازه دادن به آن، پروفایل‌ها را دوباره بخوانید.",
  "error.import.hermesLinkNotSaved":
    "{name}: OpenBot نتوانست ذخیره کند کدام عامل از این پروفایل آمده است، بنابراین در درون‌ریزی بعدی به‌عنوان عامل جدید اضافه می‌شود.",
  "error.import.transferRemoteTooLarge":
    "فایل انتقال برای سروری که به آن پیوسته‌اید باید کمتر از 100 MB باشد. فایل‌های فضای کار را غیرفعال کنید یا عامل‌های کمتری خروجی بگیرید.",
  "error.import.transferNotFile": "این فایل یک فایل انتقال OpenBot نیست.",
  "error.import.transferNewer":
    "نسخه جدیدتری از OpenBot این فایل را ساخته است. OpenBot را به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.import.transferEmpty": "این فایل هیچ عامل و تنظیمی ندارد.",
  "error.import.transferTooLarge":
    "یک فایل انتقال باید کمتر از 2 GB و 50,000 فایل باشد. فایل‌های فضای کار را غیرفعال کنید یا عامل‌های کمتری خروجی بگیرید.",
  "error.import.transferOverLimit":
    "یک فایل انتقال باید کمتر از 64 GB و 500,000 فایل باشد. فایل‌های فضای کار را غیرفعال کنید یا عامل‌های کمتری خروجی بگیرید.",
  "error.import.transferHostUpdate":
    "این سرور فایل‌های انتقال کمتر از 2 GB و 50,000 فایل را می‌پذیرد. برای ارسال فایل بزرگ‌تر، سرور را به‌روزرسانی کنید.",
  "error.import.transferAgentInvalid": "عامل {number} در فایل نامعتبر است، بنابراین رد شد.",
  "error.import.transferSettingsInvalid": "تنظیمات برنامه در فایل نامعتبر هستند، بنابراین درون‌ریزی نشدند.",
  "error.import.transferModelMissing":
    "{name}: مدل «{model}» هنوز اینجا در دسترس نیست، بنابراین عامل از مدل پیش‌فرض استفاده می‌کند. پس از آماده شدن ارائه‌دهنده، مدل را دوباره انتخاب کنید.",
  "error.import.transferModelWaits":
    "{name}: عامل مدل «{model}» خود را حفظ می‌کند. برای استفاده از عامل، {provider} را متصل کنید.",
  "error.import.transferAgentSettingSkipped": "{name}: یکی از تنظیمات عامل اعمال نشد. {reason}",
  "error.import.transferChannelInstructionsCut":
    "{name}: فقط {limit} نویسه اول دستورالعمل‌های کانال در فایل قرار دارد، چون یک کانال جدید می‌تواند {limit} نویسه داشته باشد.",
  "error.import.transferSettingSkipped": "{name} درون‌ریزی نشد. {reason}",
  "error.import.transferRoutineModelMissing":
    "{name}: مدل «{model}» در روتین «{routine}» هنوز اینجا در دسترس نیست، بنابراین روتین از مدل عامل استفاده می‌کند.",
  "error.import.transferRunsSkipped": "{name}: تاریخچه اجرای روتین «{routine}» درون‌ریزی نشد.",
  "error.import.transferSharedSkillsSkipped": "مهارت‌های اشتراکی قابل خواندن نبودند، بنابراین در فایل نیستند.",
  "error.import.transferThreadModelMissing":
    "{name}: مدل «{model}» در رشته «{thread}» هنوز اینجا در دسترس نیست، بنابراین رشته از مدل عامل استفاده می‌کند.",
  "error.import.transferSharedSkillsNotAdded": "مهارت‌های اشتراکی موجود در فایل به این سرور اضافه نشدند.",
  "error.import.transferMemberPreferencesSkipped": {
    one: "انتخاب‌های {count} عضو ذخیره نشد.",
    other: "انتخاب‌های {count} عضو ذخیره نشد.",
  },
  "error.import.transferSharedSkillExists":
    "یک مهارت اشتراکی با این نام و فایل‌های متفاوت از قبل روی این سرور وجود دارد.",
  "error.import.transferServerPreferencesSkipped": {
    one: "{count} ترجیح سرور در فایل اینجا معتبر نیست، بنابراین درون‌ریزی نشد.",
    other: "{count} ترجیح سرور در فایل اینجا معتبر نیستند، بنابراین درون‌ریزی نشدند.",
  },
  "error.import.transferRoutineFlowSkipped": "درون‌ریزی یک جریان روتین را نادیده گرفت. {reason}",
  "error.import.transferCustomAgentCommand":
    "{name}: عامل‌های سفارشی درون‌ریزی نمی‌شوند چون یک دستور اجرا می‌کنند. دستور «{command}» را بررسی کنید و عامل را دوباره در تنظیمات اضافه کنید.",
  "error.import.transferOlderSkillLimit": "نسخه قدیمی‌تر OpenBot فقط {limit} مهارت اول هر عامل را درون‌ریزی می‌کند.",
  "error.import.transferSkillLimit":
    "{name}: فقط {limit} مهارت اول از مجموع {total} مهارت آن در فایل قرار دارد، چون هر عامل می‌تواند {limit} مهارت داشته باشد.",
  "error.import.transferFilesGone": {
    one: "{count} فایل هنگام خروجی گرفتن حذف شد، بنابراین در فایل نیست.",
    other: "{count} فایل هنگام خروجی گرفتن حذف شدند، بنابراین در فایل نیستند.",
  },
  "error.import.transferFileBusy":
    "برنامه دیگری از «{item}» استفاده می‌کند، بنابراین فرایند خروجی نمی‌تواند آن را بخواند. آن برنامه را ببندید و دوباره تلاش کنید.",
  "error.import.transferFileNoAccess":
    "OpenBot اجازه خواندن «{item}» را ندارد. مجوزها را تغییر دهید و دوباره تلاش کنید.",
  "error.import.transferFilePathLong":
    "مسیر «{item}» بیش از حد طولانی است، بنابراین فرایند خروجی نمی‌تواند آن را بخواند. آن را جابه‌جا کنید یا تغییر نام دهید تا مسیر کوتاه‌تر شود، سپس دوباره تلاش کنید.",
  "error.import.transferFileUnreadable":
    "فرایند خروجی نمی‌تواند «{item}» را بخواند. برنامه‌هایی را که از آن استفاده می‌کنند ببندید یا آن را از این پوشه خارج کنید، سپس دوباره تلاش کنید.",
  "error.import.transferProviderKey": "{name}: کلید API آن را دوباره در تنظیمات وارد کنید.",
  "error.import.transferAgentEnv": "{name}: مقادیر {names} را دوباره در تنظیمات وارد کنید.",
  "error.import.transferMcpValues":
    "{name}: سرور MCP به‌صورت خاموش اضافه شد. دستور آن را بررسی کنید، مقادیر و نشانی کامل آن را دوباره وارد کنید و در «فروشگاه > برنامه‌ها» آن را روشن کنید.",
  "error.import.transferMcpSignIn":
    "{name}: این برنامه به‌صورت خاموش اضافه شد. دوباره آن را متصل کنید و در «فروشگاه > برنامه‌ها» روشن کنید.",
  "error.import.transferValuesCleared":
    "{name}: مقادیری که ممکن بود شامل اطلاعات محرمانه باشند از آرگومان‌ها یا نشانی آن حذف شدند. آن‌ها را دوباره در تنظیمات وارد کنید.",
  "error.import.transferSharedKept": {
    one: "{count} فایل در پوشه اشتراکی از قبل اینجا وجود دارد، بنابراین به همان شکل نگه داشته شد.",
    other: "{count} فایل در پوشه اشتراکی از قبل اینجا وجود دارند، بنابراین به همان شکل نگه داشته شدند.",
  },
  "error.import.transferPartSkipped":
    "بعضی بخش‌های فایل درون‌ریزی نشدند. بخش‌های دیگر روی این سرور هستند، بنابراین فایل را دوباره درون‌ریزی نکنید.",
  "error.import.transferChannelInvalid": "کانال {number} در فایل نامعتبر است، بنابراین رد شد.",
  "error.import.transferChannelLimit": "فقط {limit} کانال اول در فایل قرار دارند.",
  "error.import.transferWorkflowInvalid": "یک گردش کار در فایل نامعتبر است، بنابراین رد شد.",
  "error.import.transferRoutineWebhook":
    "{name}: روتین «{routine}» یک نشانی وب‌هوک جدید دارد. آن را باز کنید، یک کلید محرمانه جدید بسازید و هر دو را به فرستنده بدهید.",
  "error.import.transferWorkflowWebhook":
    "{name}: گردش کار به یک نشانی وب‌هوک جدید نیاز دارد. آن را باز کنید، نشانی را دوباره بسازید و به فرستنده بدهید.",
  "error.import.transferWorkflowConnection":
    "{name}: پس از اتصال Slack، Discord یا Telegram در اینجا، دوباره اتصال گردش کار را انتخاب کنید.",
  "error.import.transferWorkflowNewer":
    "{name}: برخی مراحل به نسخه جدیدتری از OpenBot نیاز دارند. این مراحل به‌صورت یادداشت‌های قفل‌شده نگه داشته شده‌اند.",
  "error.import.transferWorkflowNewerSettings":
    "{name}: برخی تنظیمات به نسخه جدیدتری از OpenBot نیاز دارند. گردش کار را باز کنید و مراحل آن را بررسی کنید.",
  "error.import.transferWorkflowPaused":
    "گردش کارهای درون‌ریزی‌شده متوقف شده‌اند. هر گردش کار را بررسی کنید و سپس آن را از سر بگیرید.",
  "error.import.transferHistorySkipped": "{name}: تاریخچه چت در فایل نامعتبر است، بنابراین درون‌ریزی نشد.",
  "error.import.transferChatsSkipped": {
    one: "{name}: {count} چت درون‌ریزی نشد.",
    other: "{name}: {count} چت درون‌ریزی نشدند.",
  },
  "error.import.transferLocalScripts":
    "{name}: گزینه «اسکریپت‌های محلی» برای این عامل فعال بود. اگر به این فایل اعتماد دارید، آن را دوباره در تنظیمات عامل فعال کنید.",
  "error.import.transferAgentNewChats":
    "{name}: گزینه «عامل چت‌های جدید را شروع می‌کند» برای این عامل فعال بود. اگر به این فایل اعتماد دارید، آن را دوباره در تنظیمات عامل فعال کنید.",
  "error.import.transferAlwaysAllow":
    "{name}: در رایانه قبلی به این عامل اجازه همیشگی داده بودید. در اینجا تا زمانی که دوباره اجازه ندهید، ابتدا سؤال می‌پرسد.",
  "error.import.transferFolders": {
    one: "{name}: از {count} پوشه خارج از فضای کار خود استفاده می‌کرد. آن را دوباره در تنظیمات عامل، در بخش «پوشه‌ها» اضافه کنید.",
    other:
      "{name}: از {count} پوشه خارج از فضای کار خود استفاده می‌کرد. آن‌ها را دوباره در تنظیمات عامل، در بخش «پوشه‌ها» اضافه کنید.",
  },
  "error.import.transferPartsClosed": "انتقال با سرور متوقف شد. دوباره تلاش کنید.",
  "error.import.transferPartInvalid": "بخشی از فایل انتقال به‌درستی نرسید. دوباره تلاش کنید.",
  "error.import.transferStalled": "آپلود متوقف شد چون سرور پاسخ نداد. اتصال را بررسی کنید و دوباره تلاش کنید.",
  "error.import.transferStepFailed": "این سرور آن را ذخیره نکرد.",
  "error.import.transferNoSpace": "فضای آزاد دیسک روی سرور برای این فایل انتقال کافی نیست.",
  "error.import.transferDiskFull":
    "فضای آزاد دیسک روی سرور برای این فایل انتقال کافی نیست. فضا را روی سرور آزاد کنید و دوباره تلاش کنید.",
  "error.import.transferQuotaReached":
    "سرور به سقف ذخیره‌سازی خود رسیده است، بنابراین نمی‌تواند فایل انتقال را ذخیره کند. فضا را روی سرور آزاد کنید و دوباره تلاش کنید.",
  "error.import.transferStillPreparing":
    "سرور هنوز در حال آماده‌سازی فایل است. چند دقیقه صبر کنید و دوباره با همان انتخاب‌ها تلاش کنید.",
} as const satisfies PartialTranslation<typeof source>;
