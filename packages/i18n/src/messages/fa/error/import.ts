import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/import";

export const messages = {
  "error.import.manifestNotJson": "{manifest} JSON معتبر نیست.",
  "error.import.notAgentExport": "{manifest} یک عامل صادراتی OpenBot نیست.",
  "error.import.newerExportSkill":
    "این صادرات توسط یک مهارت صادراتی جدیدتر انجام شد. OpenBot را به‌روز کنید و دوباره امتحان کنید.",
  "error.import.noAgents": "صادرات حاوی هیچ عاملی نیست.",
  "error.import.tooManyAgents": "صادرات حاوی بیش از عوامل {limit} است.",
  "error.import.tooManyChannels": "صادرات شامل بیش از کانال {limit} است.",
  "error.import.channelSkipped": "{name}: کانال حذف می شود زیرا هیچ یک از عوامل آن در صادرات نیستند.",
  "error.import.membersLeftOut": "{name}: اعضایی که در این صادرات عامل نیستند کنار گذاشته می شوند.",
  "error.import.leadNotMember": "{name}: لید عضو نیست، بنابراین کانال هیچ لید ندارد.",
  "error.import.routineLimit": "{name}: فقط اولین روتین‌های {limit} وارد می شوند.",
  "error.import.routineInvalid":
    '{name}: روال "{routine}" نادیده گرفته می شود زیرا نام، متن یا زمان بندی آن نامعتبر است.',
  "error.import.memoriesSkipped":
    "{name}: حافظه‌های {skipped} به دلیل خالی بودن یا طولانی تر از نویسه‌های {limit} حذف می شوند.",
  "error.import.memoryLimit": "{name}: فقط اولین حافظه‌های {limit} وارد می شوند.",
  "error.import.manifestMissing": "صادرات باید حاوی {manifest} باشد.",
  "error.import.skillFolderMissing": "{name}: پوشه مهارت {skill} SKILL.md ندارد.",
  "error.import.avatarSkipped": "{name}: آواتار نادیده گرفته می شود زیرا PNG، JPEG یا WebP زیر 512 کیلوبایت نیست.",
  "error.import.exportClosed": "صادرات دیگر باز نیست. دوباره انتخابش کن",
  "error.import.agentNotInExport": "انتخاب عاملی را نام می برد که در صادرات نیست.",
  "error.import.channelNotInExport": "انتخاب کانالی را نامگذاری می کند که در صادرات نیست.",
  "error.import.serverAgentLimit": "یک سرور حداکثر می تواند عامل {limit} داشته باشد.",
  "error.import.exportChanged": "صادرات پس از بررسی تغییر کرد. دوباره انتخابش کن",
  "error.import.noMembersImported": "هیچ یک از نمایندگی‌های آن وارداتی نبود.",
  "error.import.leadNotImported": "{name}: سرب آن وارد نشده است، بنابراین سرب ندارد.",
  "error.import.routineSkipped": '{name}: روال "{routine}" حذف شده است. {reason}',
  "error.import.fileRenamed": "{name}: {file} از قبل وجود دارد، بنابراین این کپی به عنوان {saved} ذخیره می شود.",
  "error.import.fileSkipped": "{name}: فایل {file} حذف می شود. {reason}",
  "error.import.chooseZip": "یک فایل .zip را انتخاب کنید.",
  "error.import.unsafeFile": "صادرات حاوی یک فایل ناامن است: {name}",
  "error.import.tooManyFiles": "صادرات باید فایل‌های {limit} یا کمتر داشته باشد.",
  "error.import.diskSpace":
    "{name}: فایل‌های آن به {size} گیگابایت فضای دیسک رایگان نیاز دارند و {free} گیگابایت رایگان است. فضا را آزاد کنید، سپس عامل را دوباره وارد کنید.",
  "error.import.remoteExpandedTooLarge": "صادرات باید به کمتر از 500 مگابایت و فایل‌های {limit} گسترش یابد.",
  "error.import.zipInvalid":
    "فایل انتخابی یک .zip معتبر نیست. اگر ربات Grok هنوز آن را ذخیره می کند، صبر کنید و دوباره آن را انتخاب کنید.",
  "error.import.entryDamaged": "فایل در صادرات آسیب دیده است.",
  "error.import.foldersSkipped":
    "فایل‌های {number} در پوشه‌های .git و node_modules حذف می‌شوند. یک ابزار می تواند آنها را دوباره بسازد.",
  "error.import.empty": "صادرات خالی است",
  "error.import.remoteZipTooLarge": "برای وارد کردن به یک سرور متصل، صادرات باید یک .zip کمتر از 100 مگابایت باشد.",
  "error.import.hostBusy": "سرور در حال خواندن سایر صادرات است. چند دقیقه دیگر دوباره امتحان کنید.",
  "error.import.uploadDiskSpace":
    "صادرات به {size} گیگابایت فضای دیسک رایگان روی سرور نیاز دارد و {free} گیگابایت رایگان است. فضای سرور را آزاد کنید، سپس صادرات را دوباره انتخاب کنید.",
  "error.import.remoteZipTooLargeOldHost":
    "این سرور صادرات تا 100 مگابایت را می پذیرد. برای وارد کردن صادرات بزرگتر، OpenBot را در سرور به‌روز کنید.",
  "error.import.skillKept":
    '{name}: سرور از قبل مهارت "{skill}" را دارد، بنابراین عامل از آن مهارت استفاده می کند. از یک مدیر بخواهید آن را به‌روز کند.',
  "error.import.skillRenamed":
    '{name}: نام مهارت "{skill}" بسیار شبیه به نام یک مهارت دیگر است، بنابراین به عنوان "{renamed}" ذخیره می شود.',
  "error.import.hermesNoProfiles":
    "این پوشه پروفایل هرمس ندارد. پوشه Hermes را انتخاب کنید که حاوی config.yaml یا SOUL.md است.",
  "error.import.hermesClosed": "نمایه‌های Hermes دیگر باز نیستند. آنها را دوباره بخوانید.",
  "error.import.hermesProfileMissing": "انتخاب یک نمایه Hermes نامگذاری شده است که خوانده نشده است.",
  "error.import.hermesSoulLong":
    "{name}: SOUL.md طولانی تر از کاراکترهای {limit} است، بنابراین دستورالعمل‌ها شروع خود را حفظ می کنند. فایل کامل در imported/hermes/SOUL.md است.",
  "error.import.hermesSkillSkipped": '{name}: مهارت "{skill}" نادیده گرفته می شود. {reason}',
  "error.import.hermesSkillCodeAdded":
    "دارای کدهایی است که هنگام خواندن پروفایل‌ها نداشت. آنها را دوباره بخوانید تا اجازه دهید.",
  "error.import.hermesLinkNotSaved":
    "{name}: OpenBot نتوانست عاملی را ذخیره کند که از این نمایه آمده است، بنابراین وارد کردن بعدی آن را به عنوان یک عامل جدید اضافه می کند.",
  "error.import.transferRemoteTooLarge":
    "فایل انتقال برای یک سرور متصل باید کمتر از 100 مگابایت باشد. فایل‌های فضای کاری را خاموش کنید یا عوامل کمتری صادر کنید.",
  "error.import.transferNotFile": "این فایل یک فایل انتقال OpenBot نیست.",
  "error.import.transferNewer":
    "نسخه جدیدتر OpenBot این فایل را ساخته است. OpenBot را به‌روز کنید و دوباره امتحان کنید.",
  "error.import.transferEmpty": "فایل حاوی هیچ عامل و تنظیماتی نیست.",
  "error.import.transferTooLarge":
    "یک فایل انتقال باید کمتر از 2 گیگابایت و 50000 فایل باشد. فایل‌های فضای کاری را خاموش کنید یا عوامل کمتری صادر کنید.",
  "error.import.transferOverLimit":
    "یک فایل انتقال باید کمتر از 64 گیگابایت و 500000 فایل باشد. فایل‌های فضای کاری را خاموش کنید یا عوامل کمتری صادر کنید.",
  "error.import.transferHostUpdate":
    "این سرور فایل‌های زیر 2 گیگابایت و 50000 فایل را انتقال می دهد. سرور را برای ارسال فایل بزرگتر به‌روز کنید.",
  "error.import.transferAgentInvalid": "عامل {number} در فایل نامعتبر است، بنابراین از آن صرفنظر می شود.",
  "error.import.transferSettingsInvalid": "تنظیمات برنامه در فایل نامعتبر است، بنابراین وارد نمی‌شوند.",
  "error.import.transferModelMissing":
    '{name}: مدل "{model}" هنوز در اینجا موجود نیست، بنابراین عامل از مدل پیش‌فرض استفاده می کند. وقتی ارائه دهنده آن آماده شد، دوباره مدل را انتخاب کنید.',
  "error.import.transferAgentSettingSkipped": "{name}: تنظیم عامل اعمال نمی‌شود. {reason}",
  "error.import.transferChannelInstructionsCut":
    "{name}: فقط اولین کاراکترهای {limit} دستورالعمل‌های کانال در فایل موجود است، زیرا یک کانال جدید می تواند {limit} داشته باشد.",
  "error.import.transferSettingSkipped": "{name} وارد نشده است. {reason}",
  "error.import.transferRunsSkipped": '{name}: سابقه اجرای روتین "{routine}" وارد نشده است.',
  "error.import.transferSharedSkillsSkipped": "مهارت‌های مشترک خوانده نمی‌شوند، بنابراین در فایل نیستند.",
  "error.import.transferSharedSkillsNotAdded":
    "مهارت‌های به اشتراک گذاشته شده در فایل را نمی توان به این سرور اضافه کرد.",
  "error.import.transferMemberPreferencesSkipped": {
    one: "انتخاب‌های عضو {count} ذخیره نشد.",
    other: "انتخاب‌های اعضای {count} ذخیره نشدند.",
  },
  "error.import.transferSharedSkillExists":
    "یک مهارت مشترک با این نام و فایل‌های دیگر در حال حاضر در این سرور وجود دارد.",
  "error.import.transferServerPreferencesSkipped": {
    one: "اولویت سرور {count} در فایل در اینجا معتبر نیست، بنابراین وارد نمی‌شود.",
    other: "تنظیمات برگزیده سرور {count} در فایل در اینجا معتبر نیستند، بنابراین وارد نمی‌شوند.",
  },
  "error.import.transferRoutineFlowSkipped": "واردات یک جریان معمول را کنار گذاشت. {reason}",
  "error.import.transferCustomAgentCommand":
    '{name}: عوامل سفارشی وارد نمی‌شوند، زیرا آنها یک فرمان را اجرا می کنند. دستور "{command}" را بررسی کنید و دوباره عامل را در تنظیمات اضافه کنید.',
  "error.import.transferSkillLimit":
    "{name}: فقط اولین {limit} از مهارت‌های {total} آن در فایل موجود است، زیرا یک عامل می تواند مهارت‌های {limit} را داشته باشد.",
  "error.import.transferFilesGone": "فایل‌های {number} هنگام صادرات حذف شدند، بنابراین در فایل نیستند.",
  "error.import.transferProviderKey": "{name}: کلید API خود را دوباره در تنظیمات وارد کنید.",
  "error.import.transferAgentEnv": "{name}: مقادیر {names} را دوباره در تنظیمات وارد کنید.",
  "error.import.transferMcpValues":
    "{name}: سرور MCP اضافه شده است خاموش است. دستور آن را بررسی کنید، مقادیر و آدرس کامل آن را دوباره وارد کنید و آن را در Marketplace، Apps روشن کنید.",
  "error.import.transferMcpSignIn":
    "{name}: برنامه اضافه شده خاموش می شود. دوباره آن را وصل کنید و آن را در Marketplace، Apps روشن کنید.",
  "error.import.transferValuesCleared":
    "{name}: مقادیری که می توانند یک راز را نگه دارند از آرگومان‌ها یا آدرس آن حذف شدند. آنها را دوباره در تنظیمات وارد کنید.",
  "error.import.transferSharedKept":
    "فایل‌های {number} در پوشه Shared از قبل اینجا هستند، بنابراین همانطور که هستند نگه‌داری می‌شوند.",
  "error.import.transferPartSkipped":
    "برخی از قسمت‌های فایل نمی‌تواند وارد شود. سایر قسمت‌ها در این سرور هستند، بنابراین فایل را دوباره وارد نکنید.",
  "error.import.transferChannelInvalid": "کانال {number} در فایل نامعتبر است، بنابراین از آن صرفنظر می شود.",
  "error.import.transferChannelLimit": "فقط اولین کانال‌های {limit} در فایل موجود است.",
  "error.import.transferWorkflowInvalid": "یک گردش کار در فایل نامعتبر است، بنابراین از آن صرفنظر می شود.",
  "error.import.transferRoutineWebhook":
    '{name}: روال "{routine}" یک آدرس وب هوک جدید دارد. آن را باز کنید، یک راز جدید ایجاد کنید و هر دو را به فرستنده بدهید.',
  "error.import.transferWorkflowWebhook":
    "{name}: گردش کار به یک آدرس وب هوک جدید نیاز دارد. آن را باز کنید و دوباره آدرس را بسازید و به فرستنده بدهید.",
  "error.import.transferWorkflowConnection":
    "{name}: اتصال Slack، Discord، یا Telegram جریان کار را پس از اتصال به اینجا دوباره انتخاب کنید.",
  "error.import.transferWorkflowNewer":
    "{name}: برخی از مراحل نیاز به نسخه جدیدتر OpenBot دارند. آنها به عنوان یادداشت‌های قفل شده نگهداری می شوند.",
  "error.import.transferWorkflowNewerSettings":
    "{name}: برخی تنظیمات نیاز به نسخه جدیدتر OpenBot دارند. گردش کار را باز کنید و مراحل آن را بررسی کنید.",
  "error.import.transferWorkflowPaused":
    "گردش کار وارد شده متوقف شده است. هر گردش کار را بررسی کنید، سپس آن را از سر بگیرید.",
  "error.import.transferHistorySkipped": "{name}: سابقه چت در فایل نامعتبر است، بنابراین وارد نمی‌شود.",
  "error.import.transferChatsSkipped": {
    one: "{name}: چت {count} وارد نشده است.",
    other: "{name}: چت‌های {count} وارد نمی‌شوند.",
  },
  "error.import.transferLocalScripts":
    "{name}: «اسکریپت‌های محلی» برای این عامل روشن بود. اگر به فایل اعتماد دارید، آن را دوباره در تنظیماتش روشن کنید.",
  "error.import.transferAgentNewChats":
    '{name}: "Agent starts new chats" برای این عامل روشن بود. اگر به فایل اعتماد دارید، آن را دوباره در تنظیماتش روشن کنید.',
  "error.import.transferAlwaysAllow":
    "{name}: شما همیشه این عامل را در رایانه دیگر مجاز می‌دانید. در اینجا ابتدا درخواست می کند تا زمانی که دوباره اجازه دهید.",
  "error.import.transferFolders":
    "{name}: از پوشه‌های {number} خارج از فضای کاری خود استفاده می کرد. آنها را دوباره در تنظیمات آن در پوشه‌ها اضافه کنید.",
  "error.import.transferPartsClosed": "انتقال با سرور متوقف شد. دوباره امتحان کنید.",
  "error.import.transferPartInvalid": "بخشی از فایل انتقال به درستی وارد نشده است. دوباره امتحان کنید.",
  "error.import.transferStepFailed": "این سرور آن را ذخیره نکرده است.",
  "error.import.transferNoSpace": "فضای دیسک آزاد کافی برای این فایل انتقالی روی سرور وجود ندارد.",
} as const satisfies PartialTranslation<typeof source>;
