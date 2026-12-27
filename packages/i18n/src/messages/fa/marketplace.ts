import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/marketplace";

export const messages = {
  "marketplace.category.coding": "کدنویسی",
  "marketplace.category.design": "طراحی",
  "marketplace.category.dataAnalytics": "داده و تحلیل",
  "marketplace.category.documents": "اسناد",
  "marketplace.category.productivity": "بهره‌وری",
  "marketplace.category.research": "پژوهش",
  "marketplace.category.automation": "خودکارسازی",
  "marketplace.category.other": "سایر",
  "marketplace.loadFailed": "بارگذاری فروشگاه انجام نشد.",
  "marketplace.loading.skills": "در حال بارگذاری مهارت‌ها",
  "marketplace.loading.agents": "در حال بارگذاری عامل‌ها",
  "marketplace.noMatch.skills": "هیچ مهارتی با این جستجو مطابقت ندارد.",
  "marketplace.noMatch.agents": "هیچ عاملی با این جستجو مطابقت ندارد.",
  "marketplace.loadMore": "بارگذاری بیشتر",
  "marketplace.version": "نسخه {version}",
  "marketplace.title": "فروشگاه",
  "marketplace.kinds": "انواع محتوای فروشگاه",
  "marketplace.tab.agents": "عامل‌ها",
  "marketplace.tab.skills": "مهارت‌ها",
  "marketplace.description.apps": "ابزارها و سرویس‌هایی را که عامل‌های شما با آن‌ها کار می‌کنند متصل کنید.",
  "marketplace.description.agents": "عامل‌های آماده با دستورالعمل‌ها و مهارت‌های اختصاصی.",
  "marketplace.description.skills": "دستورالعمل‌هایی که انجام یک کار یا استفاده از یک ابزار را به عامل یاد می‌دهند.",
  "marketplace.plugins.missing": "این افزونه در کاتالوگ OpenBot وجود ندارد.",
  "marketplace.agents.loadingDetail": "در حال بارگذاری جزئیات عامل…",
  "marketplace.agents.skills": "مهارت‌ها",
  "marketplace.agents.routines": "روتین‌ها",
  "marketplace.agents.routineInactive": "غیرفعال",
  "marketplace.agents.by": "ساخته {name}",
  "marketplace.agents.routineCount": { one: "{count} روتین", other: "{count} روتین" },
  "marketplace.agents.yours": "عامل‌های شما",
  "marketplace.agents.all": "همه عامل‌ها",
  "marketplace.agents.missing": "این عامل در فروشگاه وجود ندارد.",
  "marketplace.agents.trust.reviewed": "ساخته‌شده توسط کاربر دیگر OpenBot. OpenBot پیش از انتشار آن را بررسی کرده است.",
  "marketplace.agents.trust.reviewedBeforeAdd":
    "ساخته‌شده توسط کاربر دیگر OpenBot. OpenBot پیش از انتشار آن را بررسی کرده است. پس از افزودن می‌تواند از طرف شما اقدام کند.",
  "marketplace.agents.trust.pending": "پیش از بررسی توسط OpenBot از سوی سازنده به اشتراک گذاشته شده است.",
  "marketplace.agents.trust.pendingBeforeAdd":
    "پیش از بررسی توسط OpenBot از سوی سازنده به اشتراک گذاشته شده است. پس از افزودن می‌تواند از طرف شما اقدام کند.",
  "marketplace.agents.source.pending": "هنوز بررسی نشده",
  "marketplace.skill.loading": "در حال بارگذاری مهارت",
  "marketplace.try.readFailed": "OpenBot نتوانست مهارت‌های این عامل را بخواند. دوباره تلاش کنید.",
  "marketplace.try.enable": "برای امتحان کردن این مهارت، آن را در تنظیمات عامل فعال کنید.",
  "marketplace.try.repair": "برای امتحان کردن این مهارت، آن را در تنظیمات عامل تعمیر کنید.",
  "marketplace.try.update": "برای امتحان کردن این نسخه، این مهارت را به‌روزرسانی کنید.",
  "marketplace.try.composerUnavailable": "بخش پیام‌ساز عامل در دسترس نیست.",
  "marketplace.open": "باز کردن {name}",
  "marketplace.tab.apps": "برنامه‌ها",
  "marketplace.crumbs.label": "مکان",
  "marketplace.search.label": "جستجو در فروشگاه",
  "marketplace.search.placeholder": "جستجو",
  "marketplace.installs": { one: "{installs} نصب", other: "{installs} نصب" },
  "marketplace.filter.clear": "پاک کردن فیلترها",
  "marketplace.noMatch.apps": "هیچ برنامه‌ای با این جستجو مطابقت ندارد.",
  "marketplace.noMatch.filters": "هیچ موردی با فیلترها مطابقت ندارد.",
  "marketplace.noMatch.showAgents": { one: "نمایش {count} عامل", other: "نمایش {count} عامل" },
  "marketplace.noMatch.showApps": { one: "نمایش {count} برنامه", other: "نمایش {count} برنامه" },
  "marketplace.noMatch.showSkills": { one: "نمایش {count} مهارت", other: "نمایش {count} مهارت" },
  "marketplace.empty.agents": "هنوز عاملی در فروشگاه وجود ندارد.",
  "marketplace.empty.apps": "هنوز برنامه‌ای در فروشگاه وجود ندارد.",
  "marketplace.empty.skills": "هنوز مهارتی در فروشگاه وجود ندارد.",
  "marketplace.properties.creator": "سازنده",
  "marketplace.properties.category": "دسته‌بندی",
  "marketplace.properties.version": "نسخه",
  "marketplace.properties.updated": "به‌روزرسانی‌شده",
  "marketplace.properties.installs": "نصب‌ها",
  "marketplace.agent.add": "افزودن",
  "marketplace.agent.addNamed": "افزودن {name}",
  "marketplace.agent.addAgent": "افزودن عامل",
  "marketplace.agent.added": "افزوده شد",
  "marketplace.agent.updateAvailable": "به‌روزرسانی موجود است",
  "marketplace.agent.update": "به‌روزرسانی",
  "marketplace.agent.openChat": "باز کردن چت",
  "marketplace.agentUpdate.title": "{name} به‌روزرسانی شود؟",
  "marketplace.agentUpdate.body": {
    one: "{count} مهارت تغییر محلی دارد. مگر اینکه گزینه «جایگزینی» را انتخاب کنید، بدون تغییر باقی می‌ماند.",
    other: "{count} مهارت تغییر محلی دارند. مگر اینکه گزینه «جایگزینی» را انتخاب کنید، بدون تغییر باقی می‌مانند.",
  },
  "marketplace.agentUpdate.listLabel": "مهارت‌های دارای تغییر محلی",
  "marketplace.agentUpdate.keep": "تغییرات شما حفظ می‌شود",
  "marketplace.agentUpdate.lost": "تغییرات شما از بین می‌رود",
  "marketplace.agentUpdate.choiceLabel": "نگه داشتن یا جایگزینی {name}",
  "marketplace.agentUpdate.keepOption": "نگه داشتن",
  "marketplace.agentUpdate.replace": "جایگزینی",
  "marketplace.agentUpdate.others": {
    one: "{count} مهارت دیگر نیز به‌روزرسانی می‌شود.",
    other: "{count} مهارت دیگر نیز به‌روزرسانی می‌شوند.",
  },
  "marketplace.agentUpdate.confirm": "به‌روزرسانی عامل",
  "marketplace.app.connect": "اتصال",
  "marketplace.app.reconnect": "اتصال دوباره",
  "marketplace.app.connectNamed": "اتصال {name}",
  "marketplace.app.reconnectNamed": "اتصال دوباره {name}",
  "marketplace.app.addAgent": "افزودن عامل",
  "marketplace.app.addAgentNamed": "افزودن عامل برای {name}",
  "marketplace.app.connected": "متصل",
  "marketplace.app.attention": "نیاز به بررسی",
  "marketplace.app.partialTitle": "{name} کامل نیست",
  "marketplace.app.partialDescription": "برخی از برنامه‌ها یا مهارت‌های آن نصب نشده‌اند. با اتصال دوباره نصب می‌شوند.",
  "marketplace.app.pausedTitle": "{name} خاموش است",
  "marketplace.app.pausedDescription": "عامل‌ها به ابزارهای {name} دسترسی ندارند. با اتصال دوباره روشن می‌شود.",
  "marketplace.app.notConnected": "متصل نیست",
  "marketplace.app.paused": "متوقف‌شده",
  "marketplace.app.custom": "سرور MCP",
  "marketplace.app.githubTagline": "مخازن، مسئله‌ها و پول‌ریکوئست‌ها",
  "marketplace.app.onePasswordTagline": "ورود به سایت‌ها با اطلاعات ورودی که به اشتراک می‌گذارید",
  "marketplace.app.slackTagline": "منشن‌ها و پیام‌های مستقیم در Slack",
  "marketplace.app.discordTagline": "منشن‌ها و پیام‌های مستقیم در Discord",
  "marketplace.app.telegramTagline": "گروه‌ها و چت‌های مستقیم در Telegram",
  "marketplace.app.whatsappTagline": "چت شخصی شما و افرادی که در WhatsApp مجاز می‌کنید",
  "marketplace.app.bitwardenTagline": "ورود به سایت‌ها با اطلاعات ورود از یک پوشه اشتراکی",
  "marketplace.app.protonPassTagline": "ورود به سایت‌ها با اطلاعات ورود از یک خزانه اشتراکی",
  "marketplace.xApp.title": "X",
  "marketplace.xApp.tagline": "با @openbot_ به پستی در X پاسخ دهید تا یک عامل کار را انجام دهد",
  "marketplace.xApp.description":
    "X یک عامل با همین نام (X) به این سرور اضافه می‌کند. در X، به هر پستی پاسخ دهید و @openbot_ را همراه خواسته خود منشن کنید: خلاصه کردن، ترجمه، نوشتن پیش‌نویس پاسخ، ذخیره یادداشت یا تنظیم یادآور. افزونه مرورگر OpenBot برای Chrome پست را می‌خواند و برای عامل X می‌فرستد و X پاسخ شما را طبق معمول منتشر می‌کند. جواب در چت X در OpenBot منتظر شما خواهد بود. عامل X هرگز در X پستی نمی‌گذارد، لایک نمی‌کند، فالو نمی‌کند و پیامی نمی‌فرستد.",
  "marketplace.xApp.developer": "OpenBot",
  "marketplace.xApp.notSetUp": "راه‌اندازی نشده",
  "marketplace.xApp.setUp": "راه‌اندازی",
  "marketplace.xApp.howTitle": "نحوه کار",
  "marketplace.xApp.howReplyTitle": "در X پاسخ دهید.",
  "marketplace.xApp.howReply":
    "به هر پستی پاسخ دهید و @openbot_ را همراه خواسته خود منشن کنید، برای مثال «@openbot_ این را خلاصه کن».",
  "marketplace.xApp.howSendTitle": "افزونه مرورگر آن را ارسال می‌کند.",
  "marketplace.xApp.howSend":
    "OpenBot برای Chrome پست و پست‌های بالای آن را می‌خواند و به عامل X می‌فرستد. X پاسخ شما را طبق معمول منتشر می‌کند.",
  "marketplace.xApp.howWorkTitle": "X کار را انجام می‌دهد.",
  "marketplace.xApp.howWork": "پاسخ در چت X در OpenBot منتظر شما می‌ماند. هیچ چیزی از OpenBot در X نمایش داده نمی‌شود.",
  "marketplace.xApp.agentTitle": "عامل",
  "marketplace.xApp.agentDescription": "X به هر پستی که از X ارسال می‌کنید در چت اختصاصی خودش پاسخ می‌دهد.",
  "marketplace.xApp.extensionTitle": "در Chrome",
  "marketplace.xApp.extensionDescription": "X فقط از طریق افزونه مرورگر OpenBot برای Chrome کار می‌کند.",
  "marketplace.xApp.extensionName": "OpenBot برای Chrome",
  "marketplace.xApp.extensionNote":
    "پنل کناری آن را باز کنید و به این سرور وارد شوید. این افزونه فقط زمانی پستی را می‌خواند که با @openbot_ پاسخ دهید.",
  "marketplace.xApp.getExtension": "دریافت افزونه مرورگر",
  "marketplace.xApp.stepExtension": "افزونه مرورگر",
  "marketplace.xApp.stepAgent": "عامل",
  "marketplace.xApp.next": "بعدی",
  "marketplace.xApp.extensionStepTitle": "افزودن OpenBot به Chrome",
  "marketplace.xApp.extensionStepDescription":
    "وقتی با @openbot_ پاسخ می‌دهید، افزونه مرورگر پست را در X می‌خواند و به این سرور می‌فرستد.",
  "marketplace.xApp.extensionStepStore": "صفحه OpenBot را در Chrome Web Store باز کنید",
  "marketplace.xApp.extensionStepAdd": "روی «Add to Chrome» کلیک کنید",
  "marketplace.xApp.extensionStepSignIn": "پنل کناری OpenBot را باز کنید و به این سرور وارد شوید",
  "marketplace.xApp.agentStepTitle": "افزودن عامل X",
  "marketplace.xApp.agentStepDescription":
    "X پست‌هایی را که از X می‌فرستید دریافت می‌کند. OpenBot آن را به این سرور می‌افزاید.",
  "marketplace.xApp.agentDoesReceive": "هر پستی را که در X با @openbot_ پاسخ می‌دهید دریافت می‌کند",
  "marketplace.xApp.agentDoesWork":
    "خلاصه می‌کند، ترجمه می‌کند، پیش‌نویس پاسخ می‌نویسد، یادداشت ذخیره می‌کند و یادآور می‌گذارد",
  "marketplace.xApp.agentDoesNoPost": "هرگز در X پستی منتشر نمی‌کند؛ پاسخ در چت آن منتظر می‌ماند",
  "marketplace.xApp.addAgent": "افزودن عامل",
  "marketplace.xApp.doneTitle": "X آماده است",
  "marketplace.xApp.doneDescription": "به پستی در X پاسخ دهید و @openbot_ را منشن کنید. پاسخ در چت X منتظر می‌ماند.",
  "marketplace.app.onePasswordCategory": "مدیریت ورود و اطلاعات اعتباری",
  "marketplace.app.yourApps": "برنامه‌های شما",
  "marketplace.app.off": "خاموش",
  "marketplace.app.addCustom": "افزودن سفارشی",
  "marketplace.app.server": "سرور",
  "marketplace.app.command": "دستور",
  "marketplace.app.address": "نشانی",
  "marketplace.app.disconnect.title": "قطع اتصال {name}",
  "marketplace.app.disconnect.description":
    "{name} و مهارت‌های آن از این رایانه برداشته می‌شود. می‌توانید بعداً دوباره آن را متصل کنید.",
  "marketplace.app.disconnect.action": "قطع اتصال",
  "marketplace.app.remove.title": "برداشتن سرور",
  "marketplace.app.remove.description": "عامل‌های شما دیگر نمی‌توانند از این سرور استفاده کنند. تنظیمات آن حذف می‌شود.",
  "marketplace.app.remove.action": "برداشتن",
  "marketplace.app.remove.confirmTitle": "{name} برداشته شود؟",
  "marketplace.app.remove.keep": "نگه داشتن",
  "marketplace.app.replace.title": "{server} جایگزین شود؟",
  "marketplace.app.replace.description":
    "در حال حاضر سروری با نام {server} دارید، اما {name} نیست. با {name} جایگزین شود؟ نشانی و کلیدهای ذخیره‌شده آن حذف می‌شود.",
  "marketplace.app.replace.action": "جایگزینی",
  "marketplace.app.connection": "اتصال",
  "marketplace.app.access.use": "مجاز به استفاده",
  "marketplace.app.access.noAgents": "بدون عامل",
  "marketplace.app.access.agentsOf": "عامل‌هایی که می‌توانند از {name} استفاده کنند",
  "marketplace.app.access.chooseAgents": "{name}: {summary}. انتخاب عامل‌ها",
  "marketplace.app.access.level": "دسترسی {role} به {name}",
  "marketplace.app.setup.account": "با حساب {name} خود در مرورگر وارد شوید.",
  "marketplace.app.setup.key": "نیاز به کلید API از حساب {name} شما دارد.",
  "marketplace.app.setup.keySaved": "{field} روی {host} ذخیره شد.",
  "marketplace.app.account.removeDescription": "OpenBot اطلاعات ورود این حساب را روی {host} حذف می‌کند.",
  "marketplace.app.setup.desktop": "در برنامه دسکتاپ {name} با نشانی {address} اجرا می‌شود.",
  "marketplace.app.setup.desktopConnected": "متصل به {address}.",
  "marketplace.app.setup.open": "نیازی به ورود یا کلید ندارد.",
  "marketplace.app.blocked.update":
    "{host} از نسخه قدیمی‌تر OpenBot استفاده می‌کند که نمی‌تواند برنامه‌ها را متصل کند. OpenBot را روی {host} به‌روزرسانی کنید یا از مالک آن بخواهید این کار را انجام دهد.",
  "marketplace.app.blocked.member":
    "فقط مالک یا مدیر {host} می‌تواند برنامه‌ها را آنجا متصل کند. از یکی از آن‌ها بخواهید {name} را متصل کند یا OpenBot را روی {host} به‌روزرسانی کند تا اعضا هم بتوانند برنامه‌ها را متصل کنند.",
  "marketplace.app.blocked.mac": "{name} فقط روی مک دارای OpenBot کار می‌کند.",
  "marketplace.app.connectAgain": "اتصال دوباره",
  "marketplace.app.automation.askOnInstall": "درخواست دسترسی از macOS هنگام نصب",
  "marketplace.app.automation.title": "دسترسی به برنامه‌های Apple",
  "marketplace.app.automation.description":
    "macOS برای هر برنامه یک درخواست مجوز نمایش می‌دهد. برنامه‌های بسته برای لحظه‌ای باز و سپس بسته می‌شوند.",
  "marketplace.app.automation.request": "درخواست دسترسی",
  "marketplace.app.automation.allowed": "OpenBot اکنون می‌تواند همه برنامه‌های Apple را کنترل کند.",
  "marketplace.app.automation.refused":
    "macOS دسترسی به {apps} را نداد. در System Settings › Privacy & Security › Automation به OpenBot مجوز دهید.",
  "marketplace.app.automation.failed": "OpenBot نتوانست درباره {apps} از macOS درخواست مجوز کند. دوباره تلاش کنید.",
  "marketplace.app.automation.app.calendar": "تقویم",
  "marketplace.app.automation.app.contacts": "مخاطبان",
  "marketplace.app.automation.app.mail": "Mail",
  "marketplace.app.automation.app.notes": "یادداشت‌ها",
  "marketplace.app.automation.app.reminders": "یادآورها",
  "marketplace.app.automation.app.messages": "پیام‌ها",
  "marketplace.app.automation.app.safari": "Safari",
  "marketplace.app.signInTitle": "دوباره به {name} وارد شوید",
  "marketplace.app.signInDescription":
    "{name} اطلاعات ورود ذخیره‌شده را رد کرد. تا زمانی که دوباره وارد نشوید، عامل‌های شما نمی‌توانند از آن استفاده کنند.",
  "marketplace.plugin.aave.tagline": "داده‌ها و تراکنش‌های Aave",
  "marketplace.plugin.aave.description":
    "Aave به کاربران کمک می‌کند بازارهای زنده Aave V3 و V4 را بررسی کنند، پوزیشن‌های کیف پول و حاکمیت DAO را مرور کنند، عملیات وام‌دهی را شبیه‌سازی کنند و تراکنش‌های غیرحضانتی را آماده سازند. هر تراکنش بدون امضا برگردانده می‌شود: افزونه بازارها را می‌خواند و فراخوانی را می‌سازد و کنترل کیف پول نزد کاربر باقی می‌ماند.",
  "marketplace.plugin.aave.app":
    "بازارهای زنده V3 و V4، پوزیشن‌های کیف پول، حاکمیت DAO و تراکنش‌های آماده، از طریق یک سرور MCP.",
  "marketplace.plugin.aave.prompt.stablecoinYield":
    "الان در Aave از کدام بازار روی استیبل‌کوین‌ها می‌توانم بیشترین سود را بگیرم؟",
  "marketplace.plugin.aave.prompt.usdcRates": "الان در شبکه Ethereum، کدام نرخ بیشتری برای USDC می‌دهد: Aave V3 یا V4؟",
  "marketplace.plugin.aave.prompt.healthFactor":
    "ضریب سلامت آدرس 0x0a42b2f3a0d54157dbd7cc346335a4f1909fc02c چقدر است و چقدر با لیکوئید شدن فاصله دارد؟",
  "marketplace.plugin.t3Code.tagline": "شروع و دنبال کردن رشته‌های T3 Code",
  "marketplace.plugin.t3Code.description":
    "به عامل‌ها اجازه دهید رشته‌های T3 Code را در پروژه‌های شما شروع کنند، منتظر آن‌ها بمانند و نتایج را بخوانند. T3 Code تعیین می‌کند OpenBot چه کاری می‌تواند انجام دهد: فقط‌خواندنی، تحت نظارت یا دسترسی کامل.",
  "marketplace.plugin.t3Code.app": "رشته‌ها، پروژه‌ها و مدل‌های یک محیط T3 Code.",
  "marketplace.plugin.t3Code.prompt.launch": "یک رشته T3 Code در پروژه من شروع کن که تست ناموفق را برطرف کند.",
  "marketplace.plugin.t3Code.prompt.wait":
    "منتظر بمان تا رشته‌های T3 Code من تمام شوند و بگو کدام‌ها نیاز به پاسخ دارند.",
  "marketplace.plugin.t3Code.prompt.list": "کدام رشته‌های T3 Code الان در حال اجرا هستند؟",
  "marketplace.t3Code.steps": "مراحل",
  "marketplace.t3Code.step.where": "محل اجرا",
  "marketplace.t3Code.step.signIn": "ورود",
  "marketplace.t3Code.step.agents": "عامل‌ها",
  "marketplace.t3Code.where.title": "T3 Code کجا اجرا می‌شود؟",
  "marketplace.t3Code.where.description": "OpenBot به سرور MCP همان نمونه T3 Code متصل می‌شود.",
  "marketplace.t3Code.where.choice": "محل اجرای T3 Code",
  "marketplace.t3Code.where.here": "این رایانه",
  "marketplace.t3Code.where.server": "سرور {name}",
  "marketplace.t3Code.where.found": "یافت شد",
  "marketplace.t3Code.where.looking": "در حال جستجو",
  "marketplace.t3Code.where.notRunning": "در حال اجرا نیست",
  "marketplace.t3Code.where.foundHint": "{address} · نسخه {version}",
  "marketplace.t3Code.where.notRunningHint": "برای استفاده از T3 Code اینجا، آن را روی این رایانه باز کنید.",
  "marketplace.t3Code.where.notRunningServerHint": "برای استفاده از T3 Code آنجا، آن را روی {name} شروع کنید.",
  "marketplace.t3Code.where.other": "رایانه دیگر",
  "marketplace.t3Code.where.otherHint": "از نشانی MCP آن در T3 Code › Settings › Sharing & access استفاده کنید.",
  "marketplace.t3Code.where.address": "نشانی MCP",
  "marketplace.t3Code.where.invalid": "نشانی MCP نمایش‌داده‌شده در T3 Code را بچسبانید.",
  "marketplace.t3Code.where.notSecure":
    "برای ورود به نشانی HTTPS نیاز است. T3 Connect را در T3 Code روشن کنید و از نشانی MCP آن استفاده کنید.",
  "marketplace.t3Code.agents.title": "عامل‌هایی را انتخاب کنید که از T3 Code استفاده می‌کنند",
  "marketplace.t3Code.agents.description":
    "فقط این عامل‌ها ابزارهای T3 Code را دریافت می‌کنند. می‌توانید بعداً در همین صفحه این مورد را تغییر دهید.",
  "marketplace.t3Code.agents.label": "عامل‌هایی که می‌توانند از T3 Code استفاده کنند",
  "marketplace.plugin.canva.tagline": "طراحی‌ها، دارایی‌ها و خروجی‌ها",
  "marketplace.plugin.canva.description":
    "Canva به کاربران اجازه می‌دهد با متن طراحی بسازند و ویرایش کنند، کتابخانه طراحی خود را جستجو کنند، فایل‌های طراحی را بارگذاری و مرتب کنند، در قالب مورد نیاز هر کانال خروجی بگیرند و در محل کار نظر بگذارند. هر کاربر با حساب Canva خودش وارد می‌شود و عامل می‌تواند همان کارهایی را انجام دهد که آن حساب مجاز است.",
  "marketplace.plugin.canva.app":
    "ایجاد و ویرایش طراحی، جستجو در کتابخانه، مدیریت دارایی‌ها و برند، خروجی گرفتن و درج نظر، از طریق یک سرور MCP.",
  "marketplace.plugin.canva.prompt.recentDesign": "آخرین طراحی ویرایش‌شده من در Canva را نشان بده.",
  "marketplace.plugin.canva.prompt.socialResize":
    "پوستر معرفی من را برای Instagram تغییر اندازه بده و از هر دو با قالب PNG خروجی بگیر.",
  "marketplace.plugin.canva.prompt.deckFromNotes": "این یادداشت‌های انتشار را به یک ارائه 6 اسلایدی در Canva تبدیل کن.",
  "marketplace.plugin.linear.tagline": "مسئله‌ها و اولویت‌بندی پروژه",
  "marketplace.plugin.linear.description":
    "Linear به عامل‌ها اجازه می‌دهد مسئله‌های واگذارشده را فهرست کنند، بک‌لاگ را دسته‌بندی و اولویت‌بندی کنند، وضعیت‌ها را به‌روزرسانی کنند و مسئله جدید در فضای کار حساب واردشده پیش‌نویس کنند. هر کاربر با حساب Linear خودش از طریق مرورگر وارد می‌شود.",
  "marketplace.plugin.linear.app":
    "جستجو و اولویت‌بندی مسئله‌ها، به‌روزرسانی وضعیت و ایجاد مسئله، از طریق سرور MCP مربوط به Linear با ورود مرورگر.",
  "marketplace.plugin.linear.prompt.myWeek": "این هفته چه کارهایی به من واگذار شده است؟",
  "marketplace.plugin.linear.prompt.backlog":
    "بک‌لاگ را بررسی و اولویت‌بندی کن: چه مواردی کهنه، مسدود یا بدون مسئول هستند؟",
  "marketplace.plugin.linear.prompt.newIssue": "یک مسئله برای کرش در صف همگام‌سازی همراه مراحل بازتولید ثبت کن.",
  "marketplace.plugin.notion.tagline": "اسناد و پایگاه دانش",
  "marketplace.plugin.notion.description":
    "Notion به عامل‌ها اجازه می‌دهد صفحات را بخوانند و بنویسند، فضای کار را جستجو کنند و یادداشت‌های جلسه و مشخصات فنی را در همان جایی که تیم کار می‌کند نگه دارند. هر کاربر با حساب Notion خودش از طریق مرورگر وارد می‌شود.",
  "marketplace.plugin.notion.app":
    "جستجو، خواندن و نوشتن صفحات و پیمایش فضای کار، از طریق سرور MCP مربوط به Notion با ورود مرورگر.",
  "marketplace.plugin.notion.prompt.findSpec": "سند مشخصات معرفی فعلی را پیدا کن و پرسش‌های باز را خلاصه کن.",
  "marketplace.plugin.notion.prompt.meetingNotes": "این موارد را به یک یادداشت جلسه ساختارمند در فضای تیم من تبدیل کن.",
  "marketplace.plugin.notion.prompt.updateDoc": "سند آشنایی با تیم را با چک‌لیست انتشار جدید به‌روزرسانی کن.",
  "marketplace.plugin.cobrain.tagline": "حافظه مشترک برای عامل‌های هوش مصنوعی شما",
  "marketplace.plugin.cobrain.description":
    "Cobrain یک حافظه Markdown است که هر هوش مصنوعی متصل‌شده می‌تواند آن را بخواند و بنویسد. عامل‌ها پیش از شروع کار زمینه یک مشتری یا پروژه را بارگذاری می‌کنند، یادداشت‌ها و تصمیم‌های قبلی را جستجو می‌کنند و آموخته‌هایشان را ذخیره می‌کنند تا رشته بعدی از ادامه رشته قبلی آغاز شود. هر کاربر با حساب Cobrain خودش وارد می‌شود.",
  "marketplace.plugin.cobrain.app": "خواندن، جستجو و نوشتن یادداشت‌ها در مغز Cobrain شما از طریق یک سرور MCP.",
  "marketplace.plugin.cobrain.prompt.startSession": "پیش از شروع، زمینه Cobrain من را برای این پروژه بارگذاری کن.",
  "marketplace.plugin.cobrain.prompt.searchDecision":
    "یادداشت‌های Cobrain من را برای تصمیمی که درباره قیمت‌گذاری گرفتیم جستجو کن.",
  "marketplace.plugin.cobrain.prompt.saveNote":
    "یادداشتی در Cobrain ذخیره کن از کارهایی که امروز انجام دادیم و کارهایی که مانده است.",
  "marketplace.plugin.honcho.tagline": "حافظه شما در همه ابزارهای هوش مصنوعی",
  "marketplace.plugin.honcho.description":
    "Honcho از Plastic Labs حافظه بلندمدتی از شما در اختیار عامل‌ها قرار می‌دهد که سایر ابزارهای هوش مصنوعی متصل نیز می‌توانند به آن دسترسی داشته باشند. عامل‌ها آموخته‌های خود را ذخیره می‌کنند و Honcho روی آن‌ها استدلال می‌کند تا مدلی از ترجیحات، اهداف و شیوه کار شما بسازد. عامل‌ها پیش از شروع از آن سؤال می‌پرسند. عامل‌های OpenBot حافظه خودشان را هم نگه می‌دارند؛ Honcho حافظه‌ای است که همراه شما به ابزارهای دیگر می‌رود. پیام‌هایی که عامل‌ها ذخیره می‌کنند به حساب Honcho شما ارسال می‌شود.",
  "marketplace.plugin.honcho.app": "ذخیره و پرس‌وجو در حافظه بلندمدت فضاهای کار Honcho از طریق یک سرور MCP.",
  "marketplace.plugin.honcho.prompt.recall": "پیش از شروع، از Honcho بپرس درباره شیوه کار دلخواه من چه می‌داند.",
  "marketplace.plugin.honcho.prompt.save": "تصمیم‌های این رشته را در Honcho ذخیره کن.",
  "marketplace.plugin.honcho.prompt.preferences":
    "Honcho درباره سبک نوشتن من چه می‌گوید؟ در این پیش‌نویس از آن استفاده کن.",
  "marketplace.plugin.honcho.hint.apiKey": "یک کلید در app.honcho.dev ایجاد کنید.",
  "marketplace.plugin.hindsight.tagline": "حافظه‌ای که در طول زمان یاد می‌گیرد",
  "marketplace.plugin.hindsight.description":
    "Hindsight از Vectorize یک حافظه بلندمدت در Hindsight Cloud در اختیار عامل‌ها می‌گذارد. عامل‌ها حقایق و رویدادها را ثبت می‌کنند، آن‌ها را بر اساس معنا، زمان و موجودیت بازیابی می‌کنند و برای ساخت مدل‌های ذهنی روی آن‌ها بازاندیشی می‌کنند. حافظه‌ها در بانک‌ها نگهداری می‌شوند و عامل‌ها می‌توانند برای هر پروژه یا شخص یک بانک بسازند. عامل‌های OpenBot حافظه خودشان را هم نگه می‌دارند؛ Hindsight حافظه‌ای است که سایر ابزارهای هوش مصنوعی متصل می‌توانند آن را به اشتراک بگذارند. آنچه عامل‌ها ثبت می‌کنند به حساب Hindsight Cloud شما می‌رود.",
  "marketplace.plugin.hindsight.app":
    "ثبت، بازیابی و بازاندیشی روی حافظه‌ها در بانک‌های Hindsight Cloud شما از طریق یک سرور MCP.",
  "marketplace.plugin.hindsight.prompt.recall": "پیش از شروع، از Hindsight بازیابی کن که درباره این پروژه چه می‌دانیم.",
  "marketplace.plugin.hindsight.prompt.retain": "تصمیم‌ها و پرسش‌های باز این رشته را در Hindsight ثبت کن.",
  "marketplace.plugin.hindsight.prompt.reflect":
    "روی حافظه‌های Hindsight من بازاندیشی کن: چه الگوهایی در یک ماه گذشته کاری من می‌بینی؟",
  "marketplace.plugin.hindsight.hint.apiKey": "در صفحه Connect در Hindsight Cloud یک کلید ایجاد کنید.",
  "marketplace.plugin.figma.tagline": "طراحی‌ها و نمونه‌های اولیه",
  "marketplace.plugin.figma.description":
    "Figma به عامل‌ها اجازه می‌دهد فایل‌های طراحی را بخوانند، کامپوننت‌ها، استایل‌ها و متغیرها را بررسی کنند و مشخصات فنی تولید را به مهندسان تحویل دهند. به سرور MCP موجود در برنامه دسکتاپ Figma روی همین رایانه متصل می‌شود. این سرور فعلاً فقط می‌تواند طراحی‌ها را بخواند؛ پشتیبانی از نوشتن در دست توسعه است.",
  "marketplace.plugin.figma.app":
    "زمینه طراحی، متادیتا، متغیرها و اسکرین‌شات‌ها، از طریق سرور MCP در برنامه دسکتاپ Figma. فعلاً فقط‌خواندنی.",
  "marketplace.plugin.figma.prompt.handoff":
    "فایل پرداخت را برای پیاده‌سازی آماده کن: صفحات، کامپوننت‌ها و استایل‌ها را فهرست کن.",
  "marketplace.plugin.figma.prompt.audit": "این فایل را از نظر ناهماهنگی در فاصله‌گذاری و رنگ بررسی کن.",
  "marketplace.plugin.figma.prompt.assets": "آیکون‌های بازاریابی را با کیفیت 2x برای بسته برنامه استخراج کن.",
  "marketplace.plugin.paper.tagline": "با Paper Desktop کار می‌کند",
  "marketplace.plugin.paper.description":
    "Paper به عامل‌ها اجازه می‌دهد فایل طراحی باز در Paper Desktop را بخوانند و ویرایش کنند: آرت‌بوردها، انتخاب‌ها، استایل‌های محاسبه‌شده، JSX و توکن‌ها را بررسی کنند و فریم‌ها، متن‌ها و استایل‌ها را بسازند یا تغییر دهند. Paper Desktop را نصب کنید، یک بار بازش کنید و پیش از شروع یک فایل باز کنید. OpenBot ابزار Paper CLI را که Paper Desktop نصب می‌کند اجرا می‌کند. Paper نیازی به کلید ندارد. ابزارهای نوشتن فایل باز را تغییر می‌دهند، پس هر تغییر را پیش از تأیید بررسی کنید.",
  "marketplace.plugin.paper.app":
    "خواندن و نوشتن فایل باز Paper Desktop از طریق سرور MCP محلی که Paper CLI واسط آن است. نیاز به Paper Desktop با یک فایل باز دارد.",
  "marketplace.plugin.paper.prompt.implement":
    "فریم انتخاب‌شده در Paper را با رعایت قراردادهای کدی این پروژه پیاده‌سازی کن.",
  "marketplace.plugin.paper.prompt.codeToDesign":
    "با استفاده از استایل‌های این مخزن، یک صفحه تنظیمات در Paper طراحی کن.",
  "marketplace.plugin.paper.prompt.tokens": "توکن‌های طراحی در فایل باز Paper را فهرست کن و با تم ما مقایسه کن.",
  "marketplace.plugin.paperCloud.tagline": "بدون نیاز به Paper Desktop",
  "marketplace.plugin.paperCloud.description":
    "Paper به عامل‌ها اجازه می‌دهد فایل‌های طراحی Paper شما را بخوانند و ویرایش کنند: آرت‌بوردها، انتخاب‌ها، استایل‌های محاسبه‌شده، JSX و توکن‌ها را بررسی کنند و فریم‌ها، متن‌ها و استایل‌ها را بسازند یا تغییر دهند. با حساب Paper خود وارد شوید. OpenBot به سرور راه‌دور Paper MCP متصل می‌شود، بنابراین حتی وقتی عامل‌های شما روی سرور اجرا می‌شوند نیازی به Paper Desktop ندارید. Paper این سرور را در مرحله دسترسی زودهنگام می‌داند. ابزارهای نوشتن فایل شما را تغییر می‌دهند، پس هر تغییر را پیش از تأیید بررسی کنید.",
  "marketplace.plugin.paperCloud.app":
    "خواندن و نوشتن فایل‌های Paper شما از طریق سرور راه‌دور Paper MCP. هر کاربر با حساب Paper خودش وارد می‌شود.",
  "marketplace.plugin.paperCloud.prompt.tokens": "توکن‌های طراحی در فایل Paper من را فهرست کن و با تم ما مقایسه کن.",
  "marketplace.plugin.higgsfield.tagline": "تصاویر، ویدیوها و صدای هوش مصنوعی",
  "marketplace.plugin.higgsfield.description":
    "Higgsfield به عامل‌ها اجازه می‌دهد با مدل‌های Higgsfield مانند Seedance، Kling، Veo و MiniMax Hailuo تصویر، ویدیو، شخصیت و صدا تولید کنند، موجودی اعتبار را بررسی کنند و کتابخانه دارایی‌ها را مرور کنند. خروجی‌ها در Higgsfield Assets کاربر ذخیره می‌شود. هر کاربر با حساب Higgsfield خودش از طریق مرورگر وارد می‌شود. هر تولید با تعرفه استاندارد از اعتبار همان حساب کم می‌کند، حتی در طرح نامحدود.",
  "marketplace.plugin.higgsfield.app":
    "تولید تصویر، ویدیو و صدا، شخصیت‌ها، اعتبار و دارایی‌ها، از طریق سرور MCP مربوط به Higgsfield با ورود مرورگر.",
  "marketplace.plugin.higgsfield.prompt.credits": "چند اعتبار Higgsfield دارم؟",
  "marketplace.plugin.higgsfield.prompt.productShot": "یک عکس محصول در Higgsfield از یک ماگ سرامیکی روی میز چوبی بساز.",
  "marketplace.plugin.higgsfield.prompt.clip": "یک ویدیوی 5 ثانیه‌ای در Higgsfield از امواج دریا هنگام غروب بساز.",
  "marketplace.plugin.sunra.tagline": "تصاویر، ویدیوها، صدا و مدل‌های 3D با هوش مصنوعی",
  "marketplace.plugin.sunra.description":
    "Sunra به عامل‌ها اجازه می‌دهد با مدل‌هایی مانند GPT Image، Nano Banana، Seedream، FLUX، Seedance، Kling و Veo تصویر، ویدیو، صدا و مدل 3D بسازند، موجودی اعتبار را بررسی کنند و خروجی‌ها را بخوانند. خروجی‌ها در پروژه‌ای در حساب Sunra کاربر ذخیره می‌شود. هر کاربر با حساب Sunra خودش از طریق مرورگر وارد می‌شود. Sunra ابتدا هزینه هر تولید را اعلام می‌کند و فقط پس از تأیید از اعتبار حساب کم می‌کند.",
  "marketplace.plugin.sunra.app":
    "تولید تصویر، ویدیو، صدا و 3D، اعتبار و خروجی‌ها، از طریق سرور MCP مربوط به Sunra با ورود مرورگر.",
  "marketplace.plugin.sunra.prompt.balance": "چند اعتبار Sunra دارم؟",
  "marketplace.plugin.sunra.prompt.poster": "یک پوستر عمودی در Sunra از یک بازار شبانه در باران بساز.",
  "marketplace.plugin.sunra.prompt.clip":
    "یک ویدیوی 5 ثانیه‌ای در Sunra از یک قایق کاغذی روی رودخانه بساز. ابتدا هزینه را به من بگو.",
  "marketplace.plugin.elevenlabs.tagline": "گفتار، صداها و عامل‌های صوتی",
  "marketplace.plugin.elevenlabs.description":
    "ElevenLabs به عامل‌ها اجازه می‌دهد متن را به گفتار تبدیل کنند، با صداها کار کنند و عامل‌های صوتی ElevenLabs و گفت‌وگوهای آن‌ها را بسازند، آزمایش و بررسی کنند. صدای تولیدشده به‌صورت یک لینک دانلود کوتاه‌مدت برگردانده می‌شود. هر کاربر با حساب ElevenLabs خودش از طریق مرورگر وارد می‌شود و هر تولید از اعتبار آن حساب مصرف می‌کند.",
  "marketplace.plugin.elevenlabs.app":
    "تبدیل متن به گفتار، صداها و مدیریت عامل‌های صوتی، از طریق سرور MCP مربوط به ElevenLabs با ورود مرورگر.",
  "marketplace.plugin.elevenlabs.prompt.speech":
    "این پاراگراف را با یک صدای آرام ElevenLabs بلند بخوان و فایل صوتی را به من بده.",
  "marketplace.plugin.elevenlabs.prompt.agents":
    "عامل‌های صوتی ElevenLabs من و صدایی را که هر کدام استفاده می‌کند فهرست کن.",
  "marketplace.plugin.elevenlabs.prompt.conversations": "ده گفت‌وگوی آخر عامل صوتی پشتیبانی من را خلاصه کن.",
  "marketplace.plugin.appleApps.tagline": "Mail، تقویم و برنامه‌های دیگر روی مک شما",
  "marketplace.plugin.appleApps.description":
    "برنامه‌های Apple به عامل‌ها اجازه می‌دهد از Mail، Calendar، Contacts، Reminders، Notes، Messages و Safari روی همین مک استفاده کنند. این افزونه فقط روی macOS کار می‌کند. OpenBot سرور mcp-icloud را اجرا می‌کند که یک سرور ساخته‌شده توسط جامعه کاربری است و متعلق به Apple یا OpenBot نیست. این سرور برنامه‌ها را روی همین رایانه از طریق AppleScript کنترل می‌کند و نیازی به حساب یا کلید ندارد. هنگام نصب، OpenBot می‌تواند دسترسی به همه این برنامه‌ها را یک‌جا از macOS درخواست کند؛ برای هر برنامه یک درخواست مجوز نمایش داده می‌شود. اگر این کار را نکنید، macOS نخستین باری که عاملی از برنامه‌ای استفاده کند درخواست مجوز می‌دهد. برای تغییر بعدی، System Settings › Privacy & Security › Automation را باز کنید. عامل‌ها می‌توانند ایمیل و iMessage بفرستند و رویدادها، مخاطبان و یادآورها را تغییر دهند یا حذف کنند؛ بنابراین پیش از تأیید، هر عملیات نوشتن را بررسی کنید. آنچه ابزارها می‌خوانند، مانند متن ایمیل، به ارائه‌دهنده مدل عامل ارسال می‌شود.",
  "marketplace.plugin.appleApps.app":
    "Mail، Calendar، Contacts، Reminders، Notes، Messages و Safari از طریق سرور محلی mcp-icloud. نیاز به macOS و دسترسی Automation دارد.",
  "marketplace.plugin.appleApps.prompt.unread": "ایمیل‌های خوانده‌نشده امروز من در Apple Mail را خلاصه کن.",
  "marketplace.plugin.appleApps.prompt.today": "امروز و فردا در Apple Calendar من چه برنامه‌هایی هست؟",
  "marketplace.plugin.appleApps.prompt.schedule":
    "آخرین ایمیل درباره جلسه پروژه را پیدا کن و جلسه را به تقویم من اضافه کن.",
  "marketplace.plugin.sentry.tagline": "خطاها و اولویت‌بندی کرش‌ها",
  "marketplace.plugin.sentry.description":
    "Sentry به عامل‌ها اجازه می‌دهد خطاهای اخیر را جستجو کنند، استک‌تریس‌ها و نسخه‌های آسیب‌دیده را بررسی کنند و خلاصه‌ای از مواردی که پس از استقرار خراب شده است ارائه دهند. هر کاربر با حساب Sentry خودش از طریق مرورگر وارد می‌شود.",
  "marketplace.plugin.sentry.app":
    "جستجوی خطا، بررسی مسئله‌ها و سلامت نسخه، از طریق سرور MCP مربوط به Sentry با ورود مرورگر.",
  "marketplace.plugin.sentry.prompt.newErrors": "از استقرار دیروز تا الان چه خطاهای جدیدی ظاهر شده است؟",
  "marketplace.plugin.sentry.prompt.topCrash": "مهم‌ترین کرش پروژه موبایل و علت احتمالی آن را توضیح بده.",
  "marketplace.plugin.sentry.prompt.releaseHealth": "سلامت نسخه فعلی در مقایسه با نسخه قبلی چطور است؟",
  "marketplace.plugin.gitlab.tagline": "مسئله‌ها، مرج‌ریکوئست‌ها و پایپ‌لاین‌ها",
  "marketplace.plugin.gitlab.description":
    "GitLab به عامل‌ها اجازه می‌دهد پروژه‌ها را جستجو کنند، مسئله‌ها را بخوانند و بسازند، مرج‌ریکوئست‌ها را بررسی و به‌روزرسانی کنند، فایل‌ها و کامیت‌های مخزن را بخوانند و پایپ‌لاین‌ها و جاب‌های CI را در GitLab.com بررسی کنند. هر کاربر با حساب GitLab خودش از طریق مرورگر وارد می‌شود. عامل‌ها همان مجوزهای کاربر را می‌گیرند: می‌توانند کامیت push کنند، مسئله‌ها و مرج‌ریکوئست‌ها را تغییر دهند و آن‌ها را ادغام کنند. برای GitLab خودمیزبان، در تنظیمات سرورهای MCP یک سرور MCP با نشانی GitLab خود همراه پسوند /api/v4/mcp اضافه کنید و آنجا وارد شوید.",
  "marketplace.plugin.gitlab.app":
    "پروژه‌ها، مسئله‌ها، مرج‌ریکوئست‌ها، مخازن و پایپ‌لاین‌های CI، از طریق سرور MCP مربوط به GitLab با ورود مرورگر.",
  "marketplace.plugin.gitlab.prompt.reviewQueue": "کدام مرج‌ریکوئست‌ها منتظر بررسی من هستند؟",
  "marketplace.plugin.gitlab.prompt.failedPipeline": "چرا آخرین پایپ‌لاین روی شاخه پیش‌فرض ناموفق بود؟",
  "marketplace.plugin.gitlab.prompt.newIssue": "یک مسئله برای کرش در صف همگام‌سازی همراه مراحل بازتولید ثبت کن.",
  "marketplace.plugin.vercel.tagline": "استقرارها، گزارش‌های ساخت و پروژه‌ها",
  "marketplace.plugin.vercel.description":
    "Vercel به عامل‌ها اجازه می‌دهد پروژه‌ها و استقرارهای اخیر را فهرست کنند، گزارش‌های ساخت و زمان اجرا را بخوانند و دلیل شکست یک ساخت را پیدا کنند. هر کاربر با حساب Vercel خودش از طریق مرورگر وارد می‌شود و تیم‌هایی را که عامل‌ها می‌توانند استفاده کنند انتخاب می‌کند. در آن تیم‌ها، عامل‌ها همان دسترسی حساب کاربر را دارند؛ همچنین می‌توانند متغیرهای محیطی، دامنه‌ها، رکوردهای DNS و استقرارها را تغییر دهند و دامنه بخرند.",
  "marketplace.plugin.vercel.app":
    "پروژه‌ها، استقرارها، گزارش‌های ساخت و گزارش‌های زمان اجرا، از طریق سرور MCP مربوط به Vercel با ورود مرورگر.",
  "marketplace.plugin.vercel.prompt.failedBuild": "چرا آخرین استقرار محیط اصلی ناموفق بود؟",
  "marketplace.plugin.vercel.prompt.recentDeployments": "استقرارهای امروز و وضعیت هر کدام را فهرست کن.",
  "marketplace.plugin.vercel.prompt.runtimeErrors": "کدام مسیرها در یک ساعت گذشته خطای زمان اجرا داشته‌اند؟",
  "marketplace.plugin.cloudflare.tagline": "Workers، DNS، ذخیره‌سازی و گزارش‌ها",
  "marketplace.plugin.cloudflare.description":
    "Cloudflare به عامل‌ها اجازه می‌دهد از طریق API مربوط به Cloudflare، سرویس‌های Workers، رکوردهای DNS، R2، D1 و KV را فهرست و مدیریت کنند، گزارش‌های Workers را پرس‌وجو کنند و مستندات Cloudflare را جستجو کنند. هر کاربر با حساب Cloudflare خودش از طریق مرورگر وارد می‌شود. در صفحه تأیید دسترسی Cloudflare، گزینه Read only را انتخاب کنید: حالت پیش‌فرض (Minimal) به عامل‌ها اجازه دیدن Workers، گزارش‌ها یا رکوردهای DNS را نمی‌دهد. با مجوز نوشتن، عامل‌ها می‌توانند Workers را مستقر یا حذف کنند، رکوردهای DNS را تغییر دهند و سایر تنظیمات حساب را ویرایش کنند.",
  "marketplace.plugin.cloudflare.app":
    "Workers، DNS، ذخیره‌سازی و گزارش‌ها، از طریق سرور MCP مبتنی بر API مربوط به Cloudflare با ورود مرورگر.",
  "marketplace.plugin.cloudflare.prompt.workers": "کدام Workers در حساب Cloudflare من مستقر شده‌اند؟",
  "marketplace.plugin.cloudflare.prompt.errors": "کدام Cloudflare Workers در یک ساعت گذشته خطا ثبت کرده‌اند؟",
  "marketplace.plugin.cloudflare.prompt.dns": "رکوردهای DNS هر zone در حساب Cloudflare من را فهرست کن.",
  "marketplace.plugin.supabase.tagline": "پایگاه‌داده‌ها، گزارش‌ها و توابع Edge",
  "marketplace.plugin.supabase.description":
    "Supabase به عامل‌ها اجازه می‌دهد پروژه‌ها را فهرست کنند، SQL اجرا کنند، اسکیما و گزارش‌های جدول‌ها را بخوانند، توصیه‌گرهای امنیت و کارایی را بررسی کنند، توابع Edge و شاخه‌ها را مدیریت کنند و مستندات Supabase را جستجو کنند. هر کاربر با حساب Supabase خودش از طریق مرورگر وارد می‌شود و یک سازمان انتخاب می‌کند. عامل‌ها دسترسی کامل می‌گیرند: می‌توانند SQL اجرا کنند که داده‌ها را تغییر دهد یا حذف کند، مایگریشن اعمال کنند، توابع Edge را مستقر کنند و پروژه بسازند یا متوقف کنند.",
  "marketplace.plugin.supabase.app":
    "پایگاه‌داده‌ها، گزارش‌ها و توابع Edge، از طریق سرور MCP مربوط به Supabase با ورود مرورگر.",
  "marketplace.plugin.supabase.prompt.projects": "کدام پروژه‌ها در سازمان Supabase من قرار دارند؟",
  "marketplace.plugin.supabase.prompt.tables": "جدول‌ها و ستون‌های پایگاه‌داده Supabase من را فهرست کن.",
  "marketplace.plugin.supabase.prompt.errors": "پروژه Supabase من در یک ساعت گذشته چه خطاهایی ثبت کرده است؟",
  "marketplace.plugin.context7.tagline": "مستندات به‌روز کتابخانه‌ها",
  "marketplace.plugin.context7.description":
    "Context7 مستندات به‌روز و مراجع API کتابخانه‌ها و فریم‌ورک‌ها را دریافت می‌کند تا پاسخ‌ها بر اساس نسخه‌ای باشند که پروژه واقعاً استفاده می‌کند. نیازی به حساب و کلید ندارد.",
  "marketplace.plugin.context7.app":
    "جستجوی مستندات به‌روز کتابخانه‌ها، از طریق سرور MCP مربوط به Context7 بدون نیاز به ورود.",
  "marketplace.plugin.context7.prompt.apiCheck": "API فعلی برای فهرست‌های مجازی‌شده در این فریم‌ورک چیست؟",
  "marketplace.plugin.context7.prompt.migrate": "بین v2 و v3 این مسیریاب چه تغییراتی ایجاد شده است؟",
  "marketplace.plugin.context7.prompt.example": "یک مثال به‌روز برای بارگذاری فایل با احراز هویت نشان بده.",
  "marketplace.plugin.stripe.tagline": "پرداخت‌ها و بررسی صورت‌حساب",
  "marketplace.plugin.stripe.description":
    "Stripe به عامل‌ها اجازه می‌دهد پرداخت‌ها، مشتریان و فاکتورها را بررسی کنند و لینک پرداخت پیش‌نویس کنند؛ در همان حسابی که کاربر واردشده به آن دسترسی دارد. هر کاربر با حساب Stripe خودش از طریق مرورگر وارد می‌شود.",
  "marketplace.plugin.stripe.app": "بررسی پرداخت، مشتری و فاکتور، از طریق سرور MCP مربوط به Stripe با ورود مرورگر.",
  "marketplace.plugin.stripe.prompt.payment": "این پرداخت را بررسی کن و توضیح بده چرا ناموفق بوده است.",
  "marketplace.plugin.stripe.prompt.customer": "فاکتورها و مانده بدهی این مشتری را خلاصه کن.",
  "marketplace.plugin.stripe.prompt.link": "یک لینک پرداخت برای طرح Pro با مبلغ 49 در ماه پیش‌نویس کن.",
  "marketplace.plugin.revenuecat.tagline": "اشتراک‌ها، محصولات و پی‌وال‌ها",
  "marketplace.plugin.revenuecat.description":
    "RevenueCat به عامل‌ها اجازه می‌دهد تنظیمات اشتراک‌های درون‌برنامه‌ای شما را بخوانند و تغییر دهند: برنامه‌ها، محصولات، حق‌های دسترسی، پیشنهادها، بسته‌ها، پی‌وال‌ها و آزمایش‌ها. عامل‌ها همچنین می‌توانند مشتریان و خریدهای آن‌ها را بررسی کنند و نمودارها و معیارها را بخوانند. یک کلید API محرمانه RevenueCat در یک هدر Authorization قرار می‌گیرد. این کلید به یک پروژه دسترسی دارد. با کلید فقط‌خواندنی، عامل‌ها فقط می‌توانند بخوانند؛ اما با کلید نوشتن می‌توانند محصولات را برای بازبینی به App Store ارسال کنند، حق دسترسی به مشتریان بدهند و بسته‌ها، قوانین هدف‌گذاری و وب‌هوک‌ها را حذف کنند.",
  "marketplace.plugin.revenuecat.app":
    "محصولات، حق‌های دسترسی، پیشنهادها، پی‌وال‌ها و معیارها، از طریق سرور MCP مربوط به RevenueCat با کلید API محرمانه.",
  "marketplace.plugin.revenuecat.prompt.offerings": "پروژه RevenueCat من چه پیشنهادها و بسته‌هایی دارد؟",
  "marketplace.plugin.revenuecat.prompt.revenue":
    "درآمد و اشتراک‌های فعال RevenueCat من در این ماه چطور تغییر کرده است؟",
  "marketplace.plugin.revenuecat.prompt.customer": "این مشتری RevenueCat چه حق‌های دسترسی دارد و چه زمانی منقضی می‌شوند؟",
  "marketplace.plugin.revenuecat.hint.apiKey":
    "در داشبورد RevenueCat، بخش API keys پروژه خود را باز کنید و یک کلید API محرمانه بسازید. برای مشاهده داده‌ها، یک کلید فقط‌خواندنی کافی است.",
  "marketplace.plugin.posthog.tagline": "تحلیل محصول و پرچم‌های ویژگی",
  "marketplace.plugin.posthog.description":
    "PostHog به عامل‌ها اجازه می‌دهد رویدادها و قیف‌ها را پرس‌وجو کنند، پرچم‌های ویژگی را بررسی کنند و خلاصه تغییرات پس از هر انتشار را ارائه دهند. یک کلید API شخصی از تنظیمات پروژه در یک هدر Authorization قرار می‌گیرد.",
  "marketplace.plugin.posthog.app":
    "دسترسی به رویدادها، قیف‌ها و پرچم‌های ویژگی، از طریق سرور MCP مربوط به PostHog با کلید API شخصی.",
  "marketplace.plugin.posthog.prompt.funnel": "قیف ثبت‌نام در 14 روز گذشته چه وضعیتی داشته است؟",
  "marketplace.plugin.posthog.prompt.flag": "کدام پرچم‌های ویژگی برای این کاربر فعال هستند؟",
  "marketplace.plugin.posthog.prompt.release": "آیا فعال‌سازی پس از انتشار هفته گذشته تغییر کرده است؟",
  "marketplace.plugin.airtable.tagline": "پایگاه‌ها و رکوردها",
  "marketplace.plugin.airtable.description":
    "Airtable به عامل‌ها اجازه می‌دهد پایگاه‌ها را فهرست کنند، رکوردها را بخوانند و به‌روزرسانی کنند و محتوای جدول‌ها را خلاصه کنند. یک کلید API از صفحه حساب به‌صورت یک متغیر محیطی به سرور محلی ارسال می‌شود.",
  "marketplace.plugin.airtable.app":
    "فهرست پایگاه‌ها و دسترسی به رکوردها، از طریق یک سرور MCP محلی با کلید API مربوط به Airtable.",
  "marketplace.plugin.airtable.prompt.bases": "به کدام پایگاه‌ها دسترسی دارم؟",
  "marketplace.plugin.airtable.prompt.records": "جدول پیگیری معرفی را خلاصه کن.",
  "marketplace.plugin.airtable.prompt.update": "ویژگی‌های منتشرشده را در پایگاه نقشه راه به‌عنوان انجام‌شده علامت بزن.",
  "marketplace.plugin.firecrawl.tagline": "استخراج داده از وب و جستجو",
  "marketplace.plugin.firecrawl.description":
    "Firecrawl به عامل‌ها اجازه می‌دهد از طریق یک API صفحات وب را اسکرپ کنند، داده ساختاریافته استخراج کنند و وب را جستجو کنند. یک کلید API از داشبورد Firecrawl به‌صورت یک متغیر محیطی به سرور محلی ارسال می‌شود.",
  "marketplace.plugin.firecrawl.app":
    "اسکرپ صفحه، استخراج داده و جستجوی وب، از طریق یک سرور MCP محلی با کلید API مربوط به Firecrawl.",
  "marketplace.plugin.firecrawl.prompt.scrape": "جدول قیمت‌گذاری این صفحه را به‌صورت داده ساختاریافته استخراج کن.",
  "marketplace.plugin.firecrawl.prompt.research": "درباره قیمت‌گذاری رقبا پژوهش کن و نشانی هر منبع را ذکر کن.",
  "marketplace.plugin.firecrawl.prompt.monitor": "این ماه در صفحه گزارش تغییرات ما چه چیزهایی تغییر کرده است؟",
  "marketplace.plugin.braveSearch.tagline": "جستجوی خصوصی در وب",
  "marketplace.plugin.braveSearch.description":
    "Brave Search به عامل‌ها اجازه می‌دهد وب و نتایج محلی را بدون ردیابی جستجو کنند. یک کلید API از داشبورد Brave Search API به‌صورت یک متغیر محیطی به سرور محلی ارسال می‌شود.",
  "marketplace.plugin.braveSearch.app": "جستجوی وب و محلی، از طریق یک سرور MCP محلی با کلید API مربوط به Brave.",
  "marketplace.plugin.braveSearch.prompt.search": "منتقدان درباره این نسخه از فریم‌ورک چه می‌گویند؟",
  "marketplace.plugin.braveSearch.prompt.news": "اعلان‌های امروز در این حوزه محصول را پیدا کن.",
  "marketplace.plugin.braveSearch.prompt.compare": "این دو ارائه‌دهنده را با ذکر منابع مقایسه کن.",
  "marketplace.plugin.obsidian.tagline": "یادداشت‌ها در خزانه شما",
  "marketplace.plugin.obsidian.description":
    "Obsidian به عامل‌ها اجازه می‌دهد یادداشت‌های خزانه شما را جستجو کنند، بخوانند و بنویسند تا خزانه بتواند حافظه آن‌ها باشد. سرور محلی به افزونه Local REST API در برنامه Obsidian روی همین رایانه متصل می‌شود. کلید API آن افزونه به‌صورت یک متغیر محیطی به سرور محلی ارسال می‌شود. هنگام استفاده عامل‌ها، Obsidian را باز نگه دارید.",
  "marketplace.plugin.obsidian.app":
    "جستجو، خواندن و ویرایش یادداشت‌ها، از طریق یک سرور MCP محلی با کلید افزونه Local REST API.",
  "marketplace.plugin.obsidian.prompt.recall": "یادداشت‌های من درباره تصمیم‌های این پروژه چه می‌گویند؟",
  "marketplace.plugin.obsidian.prompt.save": "این تصمیم را به‌عنوان یک یادداشت جدید در خزانه من ذخیره کن.",
  "marketplace.plugin.obsidian.prompt.log": "خلاصه‌ای از کارهای امروز را به یادداشت گزارش کار من اضافه کن.",
  "marketplace.plugin.obsidian.hint.apiKey":
    "در Obsidian، مسیر Settings > Community plugins > Browse را باز کنید و سپس افزونه «Local REST API with MCP» اثر Adam Coddington را نصب و فعال کنید. کلید API را از تنظیمات این افزونه کپی کنید.",
  "marketplace.plugin.resend.tagline": "ایمیل تراکنشی",
  "marketplace.plugin.resend.description":
    "Resend به عامل‌ها اجازه می‌دهد از طریق یک API ایمیل تراکنشی ارسال کنند و وضعیت تحویل را بررسی کنند. یک کلید API از داشبورد Resend به‌صورت یک متغیر محیطی به سرور محلی ارسال می‌شود.",
  "marketplace.plugin.resend.app":
    "ارسال ایمیل و بررسی وضعیت تحویل، از طریق یک سرور MCP محلی با کلید API مربوط به Resend.",
  "marketplace.plugin.resend.prompt.send": "پیش‌نویس اعلان معرفی را برای فهرست بتا ارسال کن.",
  "marketplace.plugin.resend.prompt.status": "آیا ایمیل فاکتور به دست مشتری رسیده است؟",
  "marketplace.plugin.resend.prompt.template": "یک ایمیل بازنشانی رمز عبور برای جریان جدید پیش‌نویس کن.",
  "marketplace.plugin.omnisend.tagline": "بازاریابی ایمیلی و SMS",
  "marketplace.plugin.omnisend.description":
    "Omnisend به عامل‌ها اجازه می‌دهد گزارش‌های کمپین و فرم را بخوانند، مخاطبان و سگمنت‌ها را پیدا کنند و کمپین‌ها، خودکارسازی‌ها، قالب‌های ایمیل، فرم‌ها و محصولات را ایجاد و ویرایش کنند. هر کاربر با کلید API از حساب Omnisend خودش متصل می‌شود. عامل‌ها می‌توانند کارهایی را که کلید مجاز می‌کند انجام دهند، از جمله ارسال کمپین و حذف داده‌ها.",
  "marketplace.plugin.omnisend.app":
    "کمپین‌ها، خودکارسازی‌ها، مخاطبان، سگمنت‌ها، فرم‌ها و گزارش‌ها، از طریق سرور MCP مربوط به Omnisend با کلید API.",
  "marketplace.plugin.omnisend.prompt.lastCampaign":
    "عملکرد کمپین‌های هفته گذشته در مقایسه با هفته قبل از آن چطور بوده است؟",
  "marketplace.plugin.omnisend.prompt.segment":
    "چند مخاطب در سگمنت VIP هستند و این عدد در این ماه چطور تغییر کرده است؟",
  "marketplace.plugin.omnisend.prompt.draftCampaign": "یک کمپین برای مجموعه جدید پیش‌نویس کن، اما ارسال نکن.",
  "marketplace.plugin.postiz.tagline": "زمان‌بندی شبکه‌های اجتماعی",
  "marketplace.plugin.omnisend.hint.apiKey":
    "در Omnisend، مسیر Store settings > API keys را باز کنید و یک کلید بسازید.",
  "marketplace.plugin.postiz.description":
    "Postiz به عامل‌ها اجازه می‌دهد کانال‌های شبکه اجتماعی شما را فهرست کنند و روی بیش از 30 شبکه مانند X، LinkedIn، Instagram و TikTok پست پیش‌نویس، زمان‌بندی و منتشر کنند. عامل‌ها همچنین می‌توانند رسانه بارگذاری کنند و تصویر و ویدیوی هوش مصنوعی بسازند. با حساب Postiz خود از طریق مرورگر وارد شوید یا کلید API را از مسیر Settings › Developers در Postiz بچسبانید. همه طرح‌های ابری Postiz شامل دسترسی API هستند. عامل‌ها می‌توانند پستی را فوراً منتشر کنند؛ پس هر پست را پیش از تأیید بررسی کنید.",
  "marketplace.plugin.postiz.app":
    "کانال‌ها، پیش‌نویس‌ها، پست‌های زمان‌بندی‌شده و رسانه‌ها، از طریق سرور MCP مربوط به Postiz با ورود مرورگر یا کلید API.",
  "marketplace.plugin.postiz.prompt.channels": "کدام کانال‌های شبکه اجتماعی به Postiz متصل هستند؟",
  "marketplace.plugin.postiz.prompt.week": "کدام پست‌ها برای هفته آینده زمان‌بندی شده‌اند؟",
  "marketplace.plugin.postiz.prompt.draft": "یک پست LinkedIn درباره انتشار جدید ما پیش‌نویس کن، اما زمان‌بندی نکن.",
  "marketplace.plugin.trypost.tagline": "زمان‌بندی شبکه‌های اجتماعی",
  "marketplace.plugin.trypost.description":
    "TryPost به عامل‌ها اجازه می‌دهد کانال‌های متصل شما را فهرست کنند و در X، LinkedIn، Instagram، Facebook، TikTok، YouTube، Threads، Bluesky، Mastodon، Pinterest و شبکه‌های دیگر پست پیش‌نویس، زمان‌بندی، صف‌بندی و منتشر کنند. عامل‌ها همچنین می‌توانند آمارها را بخوانند، ایده‌ها و تأییدیه‌ها را مدیریت کنند و زمان‌های انتشار را تعیین کنند. با حساب TryPost خود از طریق مرورگر وارد شوید و یک فضای کار انتخاب کنید. عامل‌ها می‌توانند پستی را فوراً منتشر کنند؛ پس هر پست را پیش از تأیید بررسی کنید.",
  "marketplace.plugin.trypost.app":
    "کانال‌ها، پست‌ها، صف، ایده‌ها و آمارها، از طریق سرور MCP مربوط به TryPost با ورود مرورگر.",
  "marketplace.plugin.trypost.prompt.week": "کدام پست‌ها برای این هفته زمان‌بندی شده‌اند؟",
  "marketplace.plugin.trypost.prompt.draft": "یک پست LinkedIn درباره انتشار جدید ما پیش‌نویس کن، اما زمان‌بندی نکن.",
  "marketplace.plugin.trypost.prompt.analytics": "کدام یک از پست‌های ماه گذشته من بیشترین تعامل را داشته است؟",
  "marketplace.plugin.composio.tagline": "Gmail، Slack، GitHub و بیش از 1,000 برنامه دیگر",
  "marketplace.plugin.composio.description":
    "Composio عامل‌های شما را از طریق یک سرور MCP به Gmail، Slack، GitHub و بیش از 1,000 برنامه دیگر متصل می‌کند. با حساب Composio خود وارد شوید. وقتی عاملی به برنامه‌ای نیاز داشته باشد، از شما می‌خواهد آن برنامه را متصل کنید.",
  "marketplace.plugin.composio.app":
    "برنامه‌هایی که در حساب Composio خود متصل می‌کنید. وقتی عاملی به برنامه‌ای نیاز داشته باشد، از شما می‌خواهد آن را متصل کنید.",
  "marketplace.plugin.composio.prompt.inbox":
    "ایمیل‌های خوانده‌نشده من را خلاصه کن و برای موارد فوری پیش‌نویس پاسخ بنویس.",
  "marketplace.plugin.composio.prompt.handoff": "خلاصه‌ای از این پول‌ریکوئست را در کانال تیم ما بفرست.",
  "marketplace.plugin.composio.prompt.apps": "از طریق Composio به کدام برنامه‌ها و عملیات‌ها دسترسی داری؟",
  "marketplace.plugin.composio.hint.apiKey":
    "از کلید Composio Connect استفاده کنید که با ck_ شروع می‌شود. آن را در حساب Composio خود در مسیر Settings > Sessions & API Key پیدا کنید. کلید پروژه که با ak_ شروع می‌شود اینجا کار نمی‌کند، چون به نشانی نشست اختصاصی خود نیاز دارد.",
  "marketplace.plugin.neon.tagline": "پروژه‌های Postgres، شاخه‌ها و مایگریشن‌ها",
  "marketplace.plugin.neon.description":
    "Neon به عامل‌ها اجازه می‌دهد پروژه‌ها و شاخه‌ها را فهرست کنند، SQL اجرا کنند، اسکیمای جدول‌ها را بخوانند، تغییرات اسکیما را روی یک شاخه موقت آزمایش کنند، پرس‌وجوهای کند را پیدا کنند و مستندات Neon را جستجو کنند. هر کاربر با حساب Neon خودش از طریق مرورگر وارد می‌شود و می‌تواند هنگام دادن مجوز، دسترسی فقط‌خواندنی را انتخاب کند. با دسترسی کامل، عامل‌ها می‌توانند SQL اجرا کنند که داده‌ها را تغییر دهد یا حذف کند و شاخه‌ها، پایگاه‌داده‌ها و پروژه‌ها را ایجاد، بازنشانی یا حذف کنند. Neon سرور MCP خود را برای توسعه و آزمایش توصیه می‌کند، نه برای پایگاه‌داده‌های محیط اصلی.",
  "marketplace.plugin.neon.app":
    "پروژه‌های Postgres، شاخه‌ها، SQL و مایگریشن‌ها، از طریق سرور MCP مربوط به Neon با ورود مرورگر.",
  "marketplace.plugin.neon.prompt.projects": "کدام پروژه‌ها و شاخه‌ها در حساب Neon من قرار دارند؟",
  "marketplace.plugin.neon.prompt.slowQueries": "کدام پرس‌وجوها در پایگاه‌داده Neon من کندتر از بقیه هستند و چرا؟",
  "marketplace.plugin.neon.prompt.migration":
    "یک ایندکس روی جدول orders در یک شاخه موقت اضافه کن و پیش از اعمال، نتیجه را به من نشان بده.",
  "marketplace.plugin.prisma.tagline": "پایگاه‌داده‌های Postgres، پشتیبان‌ها و برنامه‌های Compute",
  "marketplace.plugin.prisma.description":
    "Prisma به عامل‌ها اجازه می‌دهد پایگاه‌داده‌های Prisma Postgres را فهرست و ایجاد کنند، اسکیماها را بخوانند، SQL اجرا کنند، پشتیبان‌ها را فهرست کنند و آن‌ها را در یک پایگاه‌داده جدید بازیابی کنند، باکت‌های Object Storage را مدیریت کنند، ساخت‌ها و گزارش‌های Compute را بخوانند و مستندات Prisma را جستجو کنند. هر کاربر با حساب Prisma خودش از طریق مرورگر وارد می‌شود و یک فضای کار انتخاب می‌کند. عامل‌ها دسترسی کامل می‌گیرند: می‌توانند SQL اجرا کنند که داده‌ها را تغییر دهد یا حذف کند، اسکیماها را به‌روزرسانی کنند، پایگاه‌داده‌ها و باکت‌ها را حذف کنند و استقرارهای Compute را متوقف، بازگردانی یا حذف کنند.",
  "marketplace.plugin.prisma.app":
    "پایگاه‌داده‌ها، SQL، پشتیبان‌ها و برنامه‌های Compute، از طریق سرور MCP مربوط به Prisma با ورود مرورگر.",
  "marketplace.plugin.prisma.prompt.databases": "کدام پایگاه‌داده‌ها در فضای کار Prisma من قرار دارند؟",
  "marketplace.plugin.prisma.prompt.backups": "همه پشتیبان‌های موجود برای پایگاه‌داده من را نشان بده.",
  "marketplace.plugin.prisma.prompt.logs": "گزارش‌های زمان اجرا برای آخرین استقرار Compute من را نشان بده.",
  "marketplace.plugin.netlify.tagline": "پروژه‌ها، استقرارها و گزارش‌های درخواست",
  "marketplace.plugin.netlify.description":
    "Netlify به عامل‌ها اجازه می‌دهد پروژه‌ها و استقرارها را فهرست کنند، گزارش‌های درخواست‌های Edge را بخوانند، پروژه ایجاد کنند و کد را روی یک پروژه موجود مستقر کنند. هر کاربر با حساب Netlify خودش از طریق مرورگر وارد می‌شود. عامل‌ها همان دسترسی حساب کاربر را می‌گیرند: می‌توانند متغیرهای محیطی، فرم‌ها و دسترسی بازدیدکنندگان را تغییر دهند، افزونه‌ها را نصب یا بردارند و اطلاعات ثبت‌شده فرم‌ها و متغیرهای محیطی را حذف کنند.",
  "marketplace.plugin.netlify.app":
    "پروژه‌ها، استقرارها، گزارش‌های درخواست و تنظیمات سایت، از طریق سرور MCP مربوط به Netlify با ورود مرورگر.",
  "marketplace.plugin.netlify.prompt.latestDeploy": "وضعیت آخرین استقرار هر کدام از پروژه‌های Netlify من چیست؟",
  "marketplace.plugin.netlify.prompt.errors": "کدام نشانی‌های سایت من در یک روز گذشته خطای سرور برگردانده‌اند؟",
  "marketplace.plugin.netlify.prompt.deploy": "این پوشه را روی پروژه موجود Netlify من مستقر کن.",
  "marketplace.plugin.railway.tagline": "پروژه‌ها، سرویس‌ها و استقرارها",
  "marketplace.plugin.railway.description":
    "Railway به عامل‌ها اجازه می‌دهد پروژه‌ها و سرویس‌ها را فهرست کنند، پروژه بسازند، سرویس‌ها را دوباره مستقر کنند و پرچم‌های ویژگی را مدیریت کنند. عامل‌ها همچنین می‌توانند کارهای چندمرحله‌ای را به Railway Agent بسپارند که گزارش‌ها را می‌خواند، علت شکست یک استقرار را پیدا می‌کند، سرویس می‌سازد و متغیرها را تنظیم می‌کند. هر کاربر با حساب Railway خودش از طریق مرورگر وارد می‌شود و فضاهای کار و پروژه‌هایی را که عامل‌ها می‌توانند استفاده کنند انتخاب می‌کند. عامل‌ها در آن پروژه‌ها دسترسی کامل دارند: می‌توانند تغییرات آماده‌شده را مستقر کنند، پرچم‌های ویژگی را حذف کنند و سرویس‌ها، متغیرها، پایگاه‌داده‌ها و شبکه را از طریق Railway Agent تغییر دهند.",
  "marketplace.plugin.railway.app": "پروژه‌ها، سرویس‌ها و استقرارها، از طریق سرور MCP مربوط به Railway با ورود مرورگر.",
  "marketplace.plugin.railway.prompt.projects": "کدام پروژه‌ها و سرویس‌ها در فضای کار Railway من قرار دارند؟",
  "marketplace.plugin.railway.prompt.crash": "چرا سرویس بک‌اند من روی Railway هنگام استقرار کرش می‌کند؟",
  "marketplace.plugin.railway.prompt.redeploy": "سرویس API را در پروژه Railway من دوباره مستقر کن.",
  "marketplace.plugin.render.tagline": "سرویس‌ها، استقرارها و گزارش‌ها",
  "marketplace.plugin.render.description":
    "Render به عامل‌ها اجازه می‌دهد فضاهای کار و سرویس‌ها را فهرست کنند، گزارش‌ها، رویدادها و معیارها را بخوانند، تاریخچه استقرار را ببینند، استقرار را آغاز کنند و SQL فقط‌خواندنی روی Render Postgres اجرا کنند. یک کلید API مربوط به Render در یک هدر Authorization قرار می‌گیرد. این کلید به همه فضاهای کار حساب Render دسترسی دارد. عامل‌ها می‌توانند وب‌سرویس‌ها، سایت‌های ایستا، کران‌جاب‌ها، پایگاه‌داده‌های Postgres و نمونه‌های Key Value بسازند که ممکن است هزینه داشته باشد، و می‌توانند متغیرهای محیطی یک سرویس را جایگزین کنند. این سرور نمی‌تواند منبعی را حذف کند.",
  "marketplace.plugin.render.app":
    "سرویس‌ها، استقرارها، گزارش‌ها و معیارها، از طریق سرور MCP مربوط به Render با کلید API.",
  "marketplace.plugin.render.prompt.services": "کدام سرویس‌ها در فضای کار Render من قرار دارند؟",
  "marketplace.plugin.render.prompt.logs": "وب‌سرویس Render من در یک ساعت گذشته چه خطاهایی ثبت کرده است؟",
  "marketplace.plugin.render.prompt.deploy": "چرا آخرین استقرار سرویس Render من ناموفق بود؟",
  "marketplace.plugin.atlassian.tagline": "موارد کاری Jira و صفحات Confluence",
  "marketplace.plugin.atlassian.description":
    "Atlassian به عامل‌ها اجازه می‌دهد موارد کاری Jira، صفحات Confluence و پول‌ریکوئست‌های Bitbucket را جستجو و مطالعه کنند و موارد کاری، صفحات و نظرات را ایجاد یا به‌روزرسانی کنند. هر کاربر با حساب Atlassian خودش از طریق مرورگر وارد می‌شود و دسترسی را در صفحه تأیید دسترسی تأیید می‌کند. عامل‌ها همان مجوزهای کاربر را دارند: می‌توانند موارد کاری و صفحات را تغییر دهند، مجوزهای صفحه را ویرایش کنند و پول‌ریکوئست‌ها را ادغام کنند. ابزارهایی که داده‌های Jira را حذف می‌کنند خاموش می‌مانند مگر اینکه مدیر سازمان آن‌ها را روشن کند. هر فراخوانی ابزار از اعتبار Rovo مصرف می‌کند.",
  "marketplace.plugin.atlassian.app":
    "Jira، Confluence و Bitbucket، از طریق سرور MCP مربوط به Atlassian با ورود مرورگر.",
  "marketplace.plugin.atlassian.prompt.assigned": "کدام موارد کاری باز Jira به من واگذار شده‌اند؟",
  "marketplace.plugin.atlassian.prompt.releasePage": "صفحه Confluence مربوط به فرایند انتشار ما را پیدا کن و خلاصه کن.",
  "marketplace.plugin.atlassian.prompt.newItem": "یک مورد کاری Jira برای باگ ورود همراه مراحل بازتولید ایجاد کن.",
  "marketplace.plugin.todoist.tagline": "کارها، پروژه‌ها و یادآورها",
  "marketplace.plugin.todoist.description":
    "Todoist به عامل‌ها اجازه می‌دهد کارها را بر اساس تاریخ، متن، برچسب یا فیلتر پیدا کنند، کارها را اضافه و زمان‌بندی مجدد کنند و پروژه‌ها، بخش‌ها، برچسب‌ها، نظرات و یادآورها را مدیریت کنند. هر کاربر با حساب Todoist خودش از طریق مرورگر وارد می‌شود. عامل‌ها دسترسی خواندن و نوشتن می‌گیرند: می‌توانند کارها، پروژه‌ها و سایر موارد را تغییر دهند، تکمیل کنند و حذف کنند.",
  "marketplace.plugin.todoist.app": "کارها، پروژه‌ها و یادآورها، از طریق سرور MCP مربوط به Todoist با ورود مرورگر.",
  "marketplace.plugin.todoist.prompt.today": "کدام کارهای Todoist برای امروز سررسید دارند؟",
  "marketplace.plugin.todoist.prompt.capture": "این موارد اقدام را به صندوق ورودی Todoist من اضافه کن.",
  "marketplace.plugin.todoist.prompt.overdue": "کارهای عقب‌افتاده Todoist من را به فردا منتقل کن.",
  "marketplace.plugin.ticktick.tagline": "کارها، فهرست‌ها، عادت‌ها و تمرکز",
  "marketplace.plugin.ticktick.description":
    "TickTick به عامل‌ها اجازه می‌دهد کارها را جستجو و فیلتر کنند، کار اضافه و به‌روزرسانی کنند و فهرست‌ها، بخش‌ها، پوشه‌ها، برچسب‌ها و نظرات را مدیریت کنند. عامل‌ها همچنین می‌توانند عادت‌ها و رکوردهای تمرکز را بخوانند و تغییر دهند و رویدادهای تقویم‌های متصل به TickTick را بخوانند. هر کاربر با حساب TickTick خودش از طریق مرورگر وارد می‌شود. عامل‌ها دسترسی خواندن و نوشتن می‌گیرند: می‌توانند کارها را تکمیل، جابه‌جا و حذف کنند و برچسب‌ها و رکوردهای تمرکز را حذف کنند.",
  "marketplace.plugin.ticktick.app":
    "کارها، فهرست‌ها، عادت‌ها و رکوردهای تمرکز، از طریق سرور MCP مربوط به TickTick با ورود مرورگر.",
  "marketplace.plugin.ticktick.prompt.today": "کدام کارهای TickTick برای امروز سررسید دارند؟",
  "marketplace.plugin.ticktick.prompt.capture": "این موارد اقدام را به صندوق ورودی TickTick من اضافه کن.",
  "marketplace.plugin.ticktick.prompt.week": "هفته گذشته کدام کارهای TickTick را تکمیل کردم؟",
  "marketplace.plugin.trello.tagline": "تابلوها، فهرست‌ها و کارت‌ها",
  "marketplace.plugin.trello.description":
    "Trello به عامل‌ها اجازه می‌دهد تابلوها، فهرست‌ها، کارت‌ها، چک‌لیست‌ها و نظرات را جستجو و مطالعه کنند، تابلو و کارت بسازند، فهرست‌ها و کارت‌ها را جابه‌جا کنند، کارت‌ها را تکمیل‌شده علامت بزنند و چک‌لیست، نظر و برچسب اضافه کنند. عامل‌ها همچنین می‌توانند کارت‌های صندوق ورودی Trello کاربر را بخوانند و اضافه کنند و رویدادهای Planner را بخوانند که ممکن است از تقویم متصل Google یا Outlook بیایند. هر کاربر با حساب Trello خودش از طریق مرورگر وارد می‌شود و فضاهای کار را در صفحه تأیید دسترسی انتخاب می‌کند. عامل‌ها همان مجوزهای کاربر را در آن فضاهای کار می‌گیرند. می‌توانند کارت‌ها و فهرست‌ها را بایگانی کنند، اما سرور نمی‌تواند چیزی را برای همیشه حذف کند.",
  "marketplace.plugin.trello.app": "تابلوها، فهرست‌ها و کارت‌ها، از طریق سرور MCP مربوط به Trello با ورود مرورگر.",
  "marketplace.plugin.trello.prompt.myCards": "کدام کارت‌های Trello به من واگذار شده‌اند؟",
  "marketplace.plugin.trello.prompt.board": "خلاصه‌ای از کارهای در حال انجام در تابلو Trello من ارائه بده.",
  "marketplace.plugin.trello.prompt.newCards": "این موارد اقدام را به‌صورت کارت به تابلو Trello من اضافه کن.",
  "marketplace.plugin.gmail.tagline": "جستجو، پیش‌نویس و برچسب‌های ایمیل",
  "marketplace.plugin.gmail.description":
    "Gmail به عامل‌ها اجازه می‌دهد رشته‌ها و پیام‌های ایمیل را جستجو و مطالعه کنند، پیش‌نویس بنویسند، برچسب اضافه یا بردارند، برچسب بسازند، ایمیل‌ها را به سطل زباله منتقل کنند و برگردانند و ایمیل را به‌عنوان هرزنامه علامت بزنند. عامل فقط با تأیید ایمیل می‌فرستد: ابتدا پیش‌نویس می‌نویسد، OpenBot گیرندگان، موضوع و متن را نمایش می‌دهد و ایمیل تنها زمانی ارسال می‌شود که مالک سرور یا یک مدیر دکمه ارسال را بزند. عامل‌ها نمی‌توانند ایمیل‌ها را برای همیشه حذف کنند. این سرور رسمی Gmail MCP متعلق به Google است که در مرحله پیش‌نمایش توسعه‌دهندگان قرار دارد. هر کاربر با حساب Google خودش از طریق مرورگر وارد می‌شود و دسترسی را در صفحه تأیید دسترسی Google تأیید می‌کند. OpenBot برنامه ورود Google اختصاصی خود را دارد، بنابراین کاربر نیازی به تنظیم Google Cloud ندارد. ایمیل یک فرد دیگر ممکن است حاوی دستورالعمل‌هایی برای عامل باشد؛ پس بعد از خواندن ایمیل‌های نامطمئن، عملکرد عامل را بررسی کنید.",
  "marketplace.plugin.gmail.app":
    "جستجوی ایمیل، پیش‌نویس‌ها، برچسب‌ها و سطل زباله، از طریق سرور Gmail MCP متعلق به Google با ورود مرورگر.",
  "marketplace.plugin.gmail.prompt.unread": "ایمیل‌های خوانده‌نشده امروز من را خلاصه کن.",
  "marketplace.plugin.gmail.prompt.thread":
    "خبرنامه‌های خوانده‌نشده این هفته را با برچسب «خبرنامه‌ها» علامت بزن و به سطل زباله منتقل کن.",
  "marketplace.plugin.gmail.prompt.draft": "یک پیش‌نویس پاسخ برای آخرین ایمیل مدیرم بنویس.",
  "marketplace.plugin.googleDrive.tagline": "جستجو، خواندن و افزودن فایل‌ها",
  "marketplace.plugin.googleDrive.description":
    "Google Drive به عامل‌ها اجازه می‌دهد فایل‌ها را جستجو کنند، فایل‌های اخیر را فهرست کنند، محتوا و جزئیات فایل‌ها را بخوانند، ببینند چه کسانی به یک فایل دسترسی دارند و فایل ایجاد یا کپی کنند. عامل‌ها می‌توانند همه فایل‌هایی را که کاربر می‌تواند باز کند بخوانند. آن‌ها می‌توانند فایل بسازند و هر فایلی را که می‌توانند بخوانند کپی کنند. سرور Google Drive ابزاری برای تغییر، جابه‌جایی یا حذف فایل ندارد. این سرور رسمی Drive MCP متعلق به Google است که در مرحله پیش‌نمایش توسعه‌دهندگان قرار دارد. هر کاربر با حساب Google خودش از طریق مرورگر وارد می‌شود و دسترسی را در صفحه تأیید دسترسی Google تأیید می‌کند. OpenBot برنامه ورود Google اختصاصی خود را دارد، بنابراین کاربر نیازی به تنظیم Google Cloud ندارد. فایل یک فرد دیگر ممکن است حاوی دستورالعمل‌هایی برای عامل باشد؛ پس بعد از خواندن فایل‌های نامطمئن، عملکرد عامل را بررسی کنید.",
  "marketplace.plugin.googleDrive.app":
    "جستجو، خواندن و ایجاد فایل، از طریق سرور Drive MCP متعلق به Google با ورود مرورگر.",
  "marketplace.plugin.googleDrive.prompt.find": "طرح بازاریابی را در Google Drive من پیدا کن و خلاصه کن.",
  "marketplace.plugin.googleDrive.prompt.recent": "فایل‌هایی را که اخیراً در Google Drive استفاده کرده‌ام فهرست کن.",
  "marketplace.plugin.googleDrive.prompt.access": "یک کپی از فایل بودجه در Google Drive من برای سال آینده بساز.",
  "marketplace.plugin.googleDocs.tagline": "خواندن و ویرایش اسناد",
  "marketplace.plugin.googleDocs.description":
    "Google Docs به عامل‌ها اجازه می‌دهد اسناد را بخوانند و محتوای آن‌ها را تغییر دهند. عامل‌ها می‌توانند همه اسنادی را که کاربر می‌تواند باز کند بخوانند و اسنادی را که کاربر می‌تواند ویرایش کند ویرایش کنند. این سرور رسمی Docs MCP متعلق به Google است که در مرحله پیش‌نمایش توسعه‌دهندگان قرار دارد. هر کاربر با حساب Google خودش از طریق مرورگر وارد می‌شود و دسترسی را در صفحه تأیید دسترسی Google تأیید می‌کند. OpenBot برنامه ورود Google اختصاصی خود را دارد، بنابراین کاربر نیازی به تنظیم Google Cloud ندارد. سند یک فرد دیگر ممکن است حاوی دستورالعمل‌هایی برای عامل باشد؛ پس بعد از خواندن اسناد نامطمئن، عملکرد عامل را بررسی کنید.",
  "marketplace.plugin.googleDocs.app": "خواندن و ویرایش اسناد، از طریق سرور Docs MCP متعلق به Google با ورود مرورگر.",
  "marketplace.plugin.googleDocs.prompt.summarize": "پرسش‌های باز در سند برنامه معرفی من را خلاصه کن.",
  "marketplace.plugin.googleDocs.prompt.edit": "یک خلاصه کوتاه در ابتدای سند یادداشت‌های جلسه من اضافه کن.",
  "marketplace.plugin.googleDocs.prompt.review": "جمله‌های نامفهوم در سند پیشنهاد پروژه من را پیدا کن.",
  "marketplace.plugin.googleSheets.tagline": "خواندن و به‌روزرسانی صفحه‌گسترده‌ها",
  "marketplace.plugin.googleSheets.description":
    "Google Sheets به عامل‌ها اجازه می‌دهد صفحه‌گسترده‌ها و مقدار سلول‌ها را بخوانند، مقدار و فرمول بنویسند، ردیف و ستون اضافه کنند و صفحه‌گسترده‌ها را تغییر دهند. عامل‌ها می‌توانند همه صفحه‌گسترده‌هایی را که کاربر می‌تواند باز کند بخوانند و صفحه‌گسترده‌هایی را که کاربر می‌تواند ویرایش کند تغییر دهند. این سرور رسمی Sheets MCP متعلق به Google است که در مرحله پیش‌نمایش توسعه‌دهندگان قرار دارد. هر کاربر با حساب Google خودش از طریق مرورگر وارد می‌شود و دسترسی را در صفحه تأیید دسترسی Google تأیید می‌کند. OpenBot برنامه ورود Google اختصاصی خود را دارد، بنابراین کاربر نیازی به تنظیم Google Cloud ندارد. صفحه‌گسترده یک فرد دیگر ممکن است حاوی دستورالعمل‌هایی برای عامل باشد؛ پس بعد از خواندن صفحه‌گسترده‌های نامطمئن، عملکرد عامل را بررسی کنید.",
  "marketplace.plugin.googleSheets.app":
    "مقادیر، فرمول‌ها و به‌روزرسانی‌های صفحه‌گسترده، از طریق سرور Sheets MCP متعلق به Google با ورود مرورگر.",
  "marketplace.plugin.googleSheets.prompt.summarize": "جمع کل‌ها در صفحه‌گسترده بودجه من را خلاصه کن.",
  "marketplace.plugin.googleSheets.prompt.addRows":
    "این هزینه‌ها را به‌صورت ردیف‌های جدید به صفحه‌گسترده هزینه‌های من اضافه کن.",
  "marketplace.plugin.googleSheets.prompt.formula": "یک ستون با جمع هر ردیف به صفحه‌گسترده فروش من اضافه کن.",
  "marketplace.plugin.googleSlides.tagline": "خواندن و ویرایش ارائه‌ها",
  "marketplace.plugin.googleSlides.description":
    "Google Slides به عامل‌ها اجازه می‌دهد ارائه‌ها، اسلایدها و پیش‌نمایش‌های اسلاید را بخوانند و محتوای ارائه را تغییر دهند: اسلایدها، متن، شکل‌ها و تصویرها را اضافه، تغییر و حذف کنند. عامل‌ها می‌توانند همه ارائه‌هایی را که کاربر می‌تواند باز کند بخوانند و ارائه‌هایی را که کاربر می‌تواند ویرایش کند ویرایش کنند. سرور Google Slides ابزاری برای ایجاد یا حذف ارائه ندارد. این سرور رسمی Slides MCP متعلق به Google است که در مرحله پیش‌نمایش توسعه‌دهندگان قرار دارد. هر کاربر با حساب Google خودش از طریق مرورگر وارد می‌شود و دسترسی را در صفحه تأیید دسترسی Google تأیید می‌کند. OpenBot برنامه ورود Google اختصاصی خود را دارد، بنابراین کاربر نیازی به تنظیم Google Cloud ندارد. ارائه یک فرد دیگر ممکن است حاوی دستورالعمل‌هایی برای عامل باشد؛ پس بعد از خواندن ارائه‌های نامطمئن، عملکرد عامل را بررسی کنید.",
  "marketplace.plugin.googleSlides.app":
    "خواندن و ویرایش ارائه، از طریق سرور Slides MCP متعلق به Google با ورود مرورگر.",
  "marketplace.plugin.googleSlides.prompt.summary": "ارائه بازبینی فصلی من را اسلاید به اسلاید خلاصه کن.",
  "marketplace.plugin.googleSlides.prompt.agenda":
    "یک اسلاید دستور جلسه پس از اسلاید عنوان در ارائه جلسه تیم من اضافه کن.",
  "marketplace.plugin.googleSlides.prompt.typos": "غلط‌های املایی در ارائه معرفی محصول من را پیدا کن و اصلاح کن.",
  "marketplace.plugin.googleCalendar.tagline": "رویدادها، تقویم‌ها و زمان آزاد",
  "marketplace.plugin.googleCalendar.description":
    "Google Calendar به عامل‌ها اجازه می‌دهد تقویم‌ها را فهرست کنند، رویدادها را بخوانند و جستجو کنند، زمان‌های آزاد افراد را پیدا کنند، رویداد ایجاد، تغییر و حذف کنند و به دعوت‌نامه‌ها پاسخ دهند. این سرور رسمی Calendar MCP متعلق به Google است که در مرحله پیش‌نمایش توسعه‌دهندگان قرار دارد. هر کاربر با حساب Google خودش از طریق مرورگر وارد می‌شود و دسترسی را در صفحه تأیید دسترسی Google تأیید می‌کند. OpenBot برنامه ورود Google اختصاصی خود را دارد، بنابراین کاربر نیازی به تنظیم Google Cloud ندارد. رویداد یک فرد دیگر ممکن است حاوی دستورالعمل‌هایی برای عامل باشد؛ پس بعد از خواندن رویدادهای نامطمئن، عملکرد عامل را بررسی کنید.",
  "marketplace.plugin.googleCalendar.app":
    "تقویم‌ها، رویدادها و زمان آزاد، از طریق سرور Calendar MCP متعلق به Google با ورود مرورگر.",
  "marketplace.plugin.googleCalendar.prompt.today": "امروز در Google Calendar من چه برنامه‌هایی هست؟",
  "marketplace.plugin.googleCalendar.prompt.week": "جلسات این هفته من را خلاصه کن.",
  "marketplace.plugin.googleCalendar.prompt.freeTime":
    "هفته آینده یک ساعت آزاد پیدا کن و یک جلسه با Alex به تقویم من اضافه کن.",
  "marketplace.plugin.clickup.tagline": "کارها، اسناد و به‌روزرسانی‌های تیم",
  "marketplace.plugin.clickup.description":
    "ClickUp به عامل‌ها اجازه می‌دهد کارها، اسناد، نظرات و چت‌ها را جستجو کنند، کارها، فهرست‌ها و اسناد را ایجاد و به‌روزرسانی کنند، نظر ثبت کنند، پیام چت بفرستند و زمان را ثبت کنند. هر کاربر با حساب ClickUp خودش از طریق مرورگر وارد می‌شود. عامل‌ها همان مجوزهای کاربر را می‌گیرند. می‌توانند کارها را به سطل زباله منتقل کنند و نظرات را حذف کنند.",
  "marketplace.plugin.clickup.app":
    "کارها، اسناد، نظرات، چت و ثبت زمان، از طریق سرور MCP مربوط به ClickUp با ورود مرورگر.",
  "marketplace.plugin.clickup.prompt.findTasks": "کارهای باز ClickUp من که این هفته سررسید دارند را پیدا کن.",
  "marketplace.plugin.clickup.prompt.createTask": "یک کار ClickUp برای این موارد اقدام بساز و به من واگذار کن.",
  "marketplace.plugin.clickup.prompt.summarizeDoc":
    "آخرین به‌روزرسانی پروژه را در ClickUp پیدا کن و پرسش‌های باز را خلاصه کن.",
  "marketplace.plugin.coinbase.tagline": "قیمت‌های رمزارز، سبدها و معامله",
  "marketplace.plugin.coinbase.description":
    "Coinbase به عامل‌ها اجازه می‌دهد قیمت‌ها، موجودی‌ها، سبدها، سفارش‌ها و کارمزدها را در Coinbase Advanced Trade بخوانند، سفارش‌ها را پیش‌نمایش و ثبت کنند، دارایی‌ها را به هم تبدیل کنند و وجه را بین سبدها جابه‌جا کنند. هر کاربر با حساب Coinbase خودش از طریق مرورگر وارد می‌شود. عامل‌ها همان مجوزهای کاربر را می‌گیرند. سفارش‌ها و تبدیل‌ها با سرمایه واقعی انجام می‌شوند و عامل‌ها می‌توانند درخواست‌های x402 را از موجودی USDC پرداخت کنند.",
  "marketplace.plugin.coinbase.app":
    "قیمت‌ها، موجودی‌ها، سبدها، سفارش‌ها و تبدیل‌ها، از طریق سرور MCP مربوط به Coinbase با ورود مرورگر.",
  "marketplace.plugin.coinbase.prompt.balances": "موجودی Coinbase من در هر سبد چقدر است؟",
  "marketplace.plugin.coinbase.prompt.price": "قیمت BTC-USD در Coinbase و تغییرات آن در این هفته را نشان بده.",
  "marketplace.plugin.coinbase.prompt.previewOrder":
    "یک خرید بازاری 50 USD از ETH را در Coinbase پیش‌نمایش کن. سفارش را ثبت نکن.",
  "marketplace.plugin.robinhood.tagline": "حساب‌های کارگزاری و معاملات عاملی",
  "marketplace.plugin.robinhood.description":
    "Robinhood به عامل‌ها اجازه می‌دهد حساب‌ها، پوزیشن‌ها، موجودی‌ها، تاریخچه تراکنش‌ها و فهرست‌های پیگیری مشتری Robinhood را بخوانند، داده‌های بازار را مطالعه کنند و سفارش سهام، آپشن و رمزارز ثبت کنند. هر کاربر با حساب Robinhood خودش از طریق مرورگر وارد می‌شود. در نخستین ورود، Robinhood از کاربر می‌خواهد یک حساب جداگانه Agentic باز کند. عامل‌ها فقط می‌توانند در آن حساب معامله کنند و به‌صورت پیش‌فرض سفارش‌ها را بدون درخواست تأیید برای هر سفارش ثبت می‌کنند.",
  "marketplace.plugin.robinhood.app":
    "حساب‌ها، پوزیشن‌ها، داده‌های بازار و معاملات، از طریق سرور MCP مربوط به Robinhood با ورود مرورگر.",
  "marketplace.plugin.robinhood.prompt.positions": "پوزیشن‌های Robinhood من و تغییرات امروز آن‌ها را خلاصه کن.",
  "marketplace.plugin.robinhood.prompt.watchlist": "هر سهم در فهرست پیگیری Robinhood من این هفته چطور حرکت کرد؟",
  "marketplace.plugin.robinhood.prompt.agenticCash": "چقدر وجه نقد در حساب Robinhood Agentic من هست؟",
  "marketplace.plugin.huggingface.tagline": "مدل‌ها، مجموعه‌داده‌ها و مقاله‌ها در Hub",
  "marketplace.plugin.huggingface.description":
    "Hugging Face به عامل‌ها اجازه می‌دهد مدل‌ها، مجموعه‌داده‌ها، Spaces، مجموعه‌ها و مقاله‌ها را در Hugging Face Hub جستجو کنند، کارت‌های مدل و فایل‌های مخزن را بخوانند، مجموعه‌داده‌ها را پیش‌نمایش کنند و مستندات Hugging Face را جستجو کنند. از داده‌های عمومی Hub استفاده می‌کند و نیازی به حساب یا کلید ندارد. ابزارها فقط خواندنی هستند: عامل‌ها نمی‌توانند مخزن بسازند یا جاب اجرا کنند.",
  "marketplace.plugin.huggingface.app":
    "جستجوی مدل، مجموعه‌داده، Space، مقاله و مستندات، از طریق سرور MCP مربوط به Hugging Face بدون نیاز به ورود.",
  "marketplace.plugin.huggingface.prompt.models": "مدل‌های متن‌باز کوچک برای تشخیص گفتار در Hugging Face پیدا کن.",
  "marketplace.plugin.huggingface.prompt.papers": "امروز کدام مقاله‌ها در Hugging Face داغ هستند؟",
  "marketplace.plugin.huggingface.prompt.dataset": "یک مجموعه‌داده سری زمانی آب‌وهوا پیدا کن و ستون‌های آن را نشان بده.",
  "marketplace.auth.apiKey": "کلید API",
  "marketplace.auth.personalApiKey": "کلید API شخصی",
  "marketplace.auth.createKey": "ساخت کلید",
  "marketplace.skill.doc": "SKILL.md",
  "marketplace.try.in": "امتحان در {name}",
  "marketplace.skills.yours": "مهارت‌های شما",
  "marketplace.skills.seeAll": "مشاهده همه",
  "marketplace.skills.seeAllName": "مشاهده همه: {name}",
  "marketplace.skills.none": "هنوز هیچ عاملی مهارتی ندارد.",
  "marketplace.skills.noneHint":
    "مهارت انجام یک کار را به عامل یاد می‌دهد. یکی را در زیر اضافه کنید یا مهارت خودتان را بسازید.",
  "marketplace.skills.sourceLabel": "منبع",
  "marketplace.skills.source.all": "همه",
  "marketplace.skills.source.verified": "تأییدشده",
  "marketplace.skills.source.public": "عمومی",
  "marketplace.skills.source.verifiedLong": "تأییدشده توسط OpenBot",
  "marketplace.skills.source.publicLong": "بررسی‌شده توسط OpenBot",
  "marketplace.skills.sortLabel": "مرتب‌سازی",
  "marketplace.skills.sortName": "مرتب‌سازی: {name}",
  "marketplace.skills.sort.installs": "پراستفاده‌ترین",
  "marketplace.skills.sort.updated": "به‌تازگی به‌روزرسانی‌شده",
  "marketplace.skills.sort.name": "نام",
  "marketplace.skills.featured": "برگزیده",
  "marketplace.skills.all": "همه مهارت‌ها",
  "marketplace.skills.count": { one: "{count} مهارت", other: "{count} مهارت" },
  "marketplace.skills.searchIn": "جستجو در {name}",
  "marketplace.skills.missing": "این مهارت در فروشگاه وجود ندارد.",
  "marketplace.skills.state.off": "خاموش",
  "marketplace.skills.state.repair": "نیاز به تعمیر",
  "marketplace.skills.state.update": "به‌روزرسانی موجود است",
  "marketplace.skills.state.modified": "تغییریافته توسط شما",
  "marketplace.skills.stateOn": "{state} در {agents}",
  "marketplace.skills.version": "نسخه {version}",
  "marketplace.skills.origin.local": "ساخته‌شده روی این رایانه",
  "marketplace.skills.origin.workspace": "در پوشه این عامل",
  "marketplace.skills.origin.marketplace": "از فروشگاه · نسخه {version}",
  "marketplace.skills.origin.github": "از GitHub · {repository}",
  "marketplace.skills.github.search": "جستجو کنید یا لینک GitHub بچسبانید",
  "marketplace.skills.github.reading": "در حال جستجوی مهارت‌ها در مخزن",
  "marketplace.skills.github.trust":
    "OpenBot مهارت‌های GitHub را بررسی نکرده است. پیش از افزودن هر مهارت آن را بخوانید.",
  "marketplace.skills.github.source": "GitHub · {repository} در {commit}",
  "marketplace.skills.github.open": "GitHub",
  "marketplace.skills.github.openName": "باز کردن {repository} در GitHub",
  "marketplace.skills.status.notAdded": "افزوده نشده",
  "marketplace.skills.status.on": "روی {agents}",
  "marketplace.skills.status.newAgents": "روی عامل‌های جدید",
  "marketplace.skills.agentCount": { one: "{count} عامل", other: "{count} عامل" },
  "marketplace.skills.allAgents": "همه عامل‌ها",
  "marketplace.skills.agentsTitle": "عامل‌ها · {total}",
  "marketplace.skills.agents.search": "جستجوی عامل‌ها",
  "marketplace.skills.agents.searchName": "جستجوی عامل‌های دارای {name}",
  "marketplace.skills.agents.noMatch": "هیچ عاملی با «{query}» مطابقت ندارد.",
  "marketplace.skills.agents.removeAll": "برداشتن همه",
  "marketplace.skills.agents.removeAllName": {
    one: "برداشتن {name} از {count} عامل",
    other: "برداشتن {name} از همه {count} عامل",
  },
  "marketplace.skills.agent.toggle": "{name} برای {agent}",
  "marketplace.skills.agent.remove": "برداشتن",
  "marketplace.skills.agent.removeName": "برداشتن {name} از {agent}",
  "marketplace.skills.add": "افزودن",
  "marketplace.skills.addName": "افزودن {name} به عامل‌ها",
  "marketplace.skills.addToAgents": "افزودن به عامل‌ها",
  "marketplace.skills.onOf": "روی {have} از {total}",
  "marketplace.skills.chooseAgents": "{name} روی {agents} فعال است. انتخاب عامل‌ها",
  "marketplace.skills.newAgents.choice": "به عامل‌های جدید هم اضافه شود",
  "marketplace.skills.newAgents.title": "عامل‌های جدید",
  "marketplace.skills.newAgents.description": "عامل‌هایی که بعداً ساخته می‌شوند این مهارت را دریافت می‌کنند",
  "marketplace.skills.newAgents.inline": "عامل‌های جدید",
  "marketplace.skills.newAgents.removeName": "برداشتن {name} از عامل‌های جدید",
  "marketplace.skills.dialog.list": "عامل‌های دارای {name}",
  "marketplace.skills.dialog.search": { one: "جستجوی {count} عامل", other: "جستجوی {count} عامل" },
  "marketplace.skills.dialog.all": { one: "همه {count} عامل", other: "همه {count} عامل" },
  "marketplace.skills.dialog.allMatches": { one: "همه {count} مورد", other: "همه {count} مورد" },
  "marketplace.skills.dialog.checked": "{checked} از {total}",
  "marketplace.skills.dialog.save": "ذخیره",
  "marketplace.skills.dialog.saveBoth": "ذخیره: افزودن {added}، برداشتن {removed}",
  "marketplace.skills.dialog.addTo": "افزودن به {agents}",
  "marketplace.skills.dialog.removeFrom": "برداشتن از {agents}",
  "marketplace.skills.dialog.full": "سقف تعداد مهارت پر شده است",
  "marketplace.skills.dialog.unread": "مهارت‌ها خوانده نشدند",
  "marketplace.skills.local.gone": "اکنون هیچ عاملی این مهارت را ندارد.",
  "marketplace.skills.library.deleteTitle": "حذف از کتابخانه",
  "marketplace.skills.library.deleteDescription":
    "این مهارت را از کتابخانه مهارت‌ها حذف می‌کند. عامل‌هایی که آن را دارند نیز از دستش می‌دهند.",
  "marketplace.skills.library.confirmTitle": "«{name}» حذف شود؟",
  "marketplace.skills.library.confirmDescription":
    "این کار مهارت را از کتابخانه مهارت‌ها حذف می‌کند. این عمل قابل بازگشت نیست.",
  "marketplace.skills.library.confirm": "حذف مهارت",
  "marketplace.skills.library.removedFrom": { one: "از {count} عامل برداشته شد", other: "از {count} عامل برداشته شد" },
  "marketplace.skills.library.unused": "روی هیچ عاملی نیست",
  "marketplace.skills.library.selectAll": "انتخاب همه",
  "marketplace.skills.library.deleteCount": { one: "حذف {count}", other: "حذف {count}" },
  "marketplace.skills.library.select": "انتخاب {name}",
  "marketplace.skills.library.toDelete": "مهارت‌ها برای حذف",
  "marketplace.skills.library.confirmManyTitle": { one: "{count} مهارت حذف شود؟", other: "{count} مهارت حذف شوند؟" },
  "marketplace.skills.library.confirmManyDescription":
    "هیچ عاملی این مهارت‌ها را ندارد. این کار آن‌ها را از کتابخانه مهارت‌ها حذف می‌کند. این عمل قابل بازگشت نیست.",
  "marketplace.skills.library.confirmMany": { one: "حذف {count} مهارت", other: "حذف {count} مهارت" },
  "marketplace.notice.agentAdded": "{name} افزوده شد.",
  "marketplace.notice.agentUpdated": "{name} به‌روزرسانی شد.",
  "marketplace.notice.appConnected": "{name} متصل شد.",
  "marketplace.notice.appDisconnected": "اتصال {name} قطع شد.",
  "marketplace.notice.serverRemoved": "{name} برداشته شد.",
  "marketplace.notice.skillInstalled": {
    one: "{name} روی {count} عامل نصب شد.",
    other: "{name} روی {count} عامل نصب شد.",
  },
  "marketplace.notice.skillRemoved": {
    one: "{name} از {count} عامل برداشته شد.",
    other: "{name} از {count} عامل برداشته شد.",
  },
  "marketplace.notice.newAgentsOn": "{name} به هر عامل جدید اضافه می‌شود.",
  "marketplace.notice.newAgentsOff": "{name} دیگر به عامل‌های جدید اضافه نمی‌شود.",
  "marketplace.error.skillPartial": "{name} روی این عامل‌ها تغییر نکرد: {agents}. {reason}",
  "marketplace.error.openLink": "باز کردن لینک انجام نشد.",
  "marketplace.error.copyLink": "کپی کردن لینک انجام نشد.",
  "marketplace.error.connectNoServer": "برای اتصال این برنامه یک سرور محلی انتخاب کنید.",
  "marketplace.error.installNoServer": "برای نصب افزونه یک سرور محلی انتخاب کنید.",
  "marketplace.error.installNoAgent": "برای نصب مهارت‌های این افزونه یک عامل انتخاب کنید.",
  "marketplace.error.installLocalOnHost":
    "{name} را روی رایانه‌ای نصب کنید که این عامل‌ها را اجرا می‌کند: برنامه آن، سرور خودش را روی همان رایانه اجرا می‌کند.",
  "marketplace.error.installOnHost":
    "{name} را روی رایانه‌ای نصب کنید که این عامل‌ها را اجرا می‌کند: برنامه آن نیاز به ورود از طریق مرورگر دارد.",
  "marketplace.error.appInvalid": "افزودن {name} امکان‌پذیر نیست: {reason}",
  "marketplace.error.appNotConnected": "اتصال {name} انجام نشد: {reason}",
  "marketplace.error.uninstallNoServer": "برای حذف نصب افزونه یک سرور محلی انتخاب کنید.",
  "marketplace.error.uninstallPartial": "برداشتن بخشی از {name} انجام نشد. {failures}",
  "marketplace.error.actionFailed": "انجام عملیات فروشگاه ناموفق بود. دوباره تلاش کنید.",
  "marketplace.thisAgent": "این عامل",
  "marketplace.plugin.outlookMail.tagline": "جستجو، پیش‌نویس و پوشه‌های ایمیل",
  "marketplace.plugin.outlookMail.description":
    "Outlook Mail به عامل‌ها اجازه می‌دهد پیام‌ها و گفت‌وگوهای ایمیل را جستجو و مطالعه کنند، پیش‌نویس بنویسند و ویرایش کنند، پوشه‌ها را مرتب کنند و پیام‌ها را خوانده‌شده یا نشانه‌دار علامت بزنند. عامل فقط با تأیید ایمیل می‌فرستد: ابتدا پیش‌نویس می‌نویسد، OpenBot گیرندگان، موضوع و متن را نمایش می‌دهد و ایمیل تنها زمانی ارسال می‌شود که مالک سرور یا یک مدیر دکمه ارسال را بزند. عامل‌ها نمی‌توانند ایمیل‌های معمولی را برای همیشه حذف کنند. این افزونه با حساب‌های شخصی Outlook.com و حساب‌های کاری یا تحصیلی Microsoft 365 از طریق Microsoft Graph به‌صورت مستقیم از همین سرور کار می‌کند. ایمیل یک فرد دیگر ممکن است حاوی دستورالعمل‌هایی برای عامل باشد؛ پس بعد از خواندن ایمیل‌های نامطمئن، عملکرد عامل را بررسی کنید.",
  "marketplace.plugin.outlookMail.app":
    "جستجو، خواندن، پیش‌نویس و مرتب‌سازی پوشه‌های ایمیل برای حساب‌های شخصی Outlook.com و Microsoft 365.",
  "marketplace.plugin.outlookMail.prompt.unread": "ایمیل‌های خوانده‌نشده امروز من در Outlook را خلاصه کن.",
  "marketplace.plugin.outlookMail.prompt.search":
    "آخرین ایمیل‌ها درباره بازبینی فصلی را پیدا کن و موارد اقدام باز را فهرست کن.",
  "marketplace.plugin.outlookMail.prompt.draft": "یک پیش‌نویس پاسخ برای آخرین ایمیل مدیرم بنویس.",
  "marketplace.plugin.outlookCalendar.tagline": "زمان‌بندی، رویدادها و دعوت‌نامه‌ها",
  "marketplace.plugin.outlookCalendar.description":
    "Outlook Calendar به عامل‌ها اجازه می‌دهد تقویم‌ها را فهرست کنند، رویدادهای پیش رو را بخوانند، برنامه‌ها را بررسی کنند، رویداد ایجاد و به‌روزرسانی کنند، رویدادها را لغو کنند و دعوت‌نامه‌ها را بپذیرند یا رد کنند. این افزونه با حساب‌های شخصی Outlook.com و حساب‌های کاری یا تحصیلی Microsoft 365 از طریق Microsoft Graph به‌صورت مستقیم از همین سرور کار می‌کند. دعوت‌نامه‌های رویداد از افراد دیگر ممکن است حاوی دستورالعمل‌هایی برای عامل باشد؛ پس تغییرات روی رویدادهای مشترک را بررسی کنید.",
  "marketplace.plugin.outlookCalendar.app":
    "رویدادهای تقویم، زمان‌بندی و پاسخ به دعوت‌نامه‌ها برای حساب‌های شخصی Outlook.com و Microsoft 365.",
  "marketplace.plugin.outlookCalendar.prompt.today": "امروز و فردا در تقویم Outlook من چه برنامه‌هایی هست؟",
  "marketplace.plugin.outlookCalendar.prompt.schedule":
    "فردا بعدازظهر یک جلسه 30 دقیقه‌ای هماهنگی پروژه در تقویم Outlook من زمان‌بندی کن.",
  "marketplace.plugin.outlookCalendar.prompt.invites": "دعوت‌نامه‌های تقویمی را که هنوز پاسخ نداده‌ام نشان بده.",
} as const satisfies PartialTranslation<typeof source>;
