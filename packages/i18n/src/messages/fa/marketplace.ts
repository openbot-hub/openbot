import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/marketplace";

export const messages = {
  "marketplace.category.coding": "کد نویسی",
  "marketplace.category.design": "طراحی",
  "marketplace.category.dataAnalytics": "داده و تجزیه و تحلیل",
  "marketplace.category.documents": "اسناد",
  "marketplace.category.productivity": "بهره وری",
  "marketplace.category.research": "تحقیق کنید",
  "marketplace.category.automation": "اتوماسیون",
  "marketplace.category.other": "سایر",
  "marketplace.loadFailed": "بازار بارگیری نشد.",
  "marketplace.loading.skills": "مهارت‌های بارگیری",
  "marketplace.loading.agents": "عوامل بارگیری",
  "marketplace.noMatch.skills": "هیچ مهارتی با این جست‌وجو مطابقت ندارد.",
  "marketplace.noMatch.agents": "عاملی مطابق جست‌وجو پیدا نشد.",
  "marketplace.loadMore": "بیشتر بارگیری کنید",
  "marketplace.version": "نسخه {version}",
  "marketplace.title": "فروشگاه",
  "marketplace.kinds": "انواع محتوای بازار",
  "marketplace.tab.agents": "عامل‌ها",
  "marketplace.tab.skills": "مهارت‌ها",
  "marketplace.description.apps": "ابزارها و خدماتی را که عامل‌ها شما با آنها کار می کنند به هم وصل کنید.",
  "marketplace.description.agents": "عوامل آماده با دستورالعمل‌ها و مهارت‌های خاص خود.",
  "marketplace.description.skills": "دستورالعمل‌هایی که به یک عامل یک کار یا یک ابزار را آموزش می دهد.",
  "marketplace.plugins.missing": "این افزونه در کاتالوگ OpenBot نیست.",
  "marketplace.agents.loadingDetail": "در حال بارگیری جزئیات عامل…",
  "marketplace.agents.skills": "مهارت‌ها",
  "marketplace.agents.routines": "کارهای دوره‌ای",
  "marketplace.agents.routineInactive": "غیر فعال",
  "marketplace.agents.by": "توسط {name}",
  "marketplace.agents.routineCount": { one: "روال {count}", other: "روال‌های {count}" },
  "marketplace.agents.yours": "عوامل شما",
  "marketplace.agents.all": "همهٔ عامل‌ها",
  "marketplace.agents.missing": "این عامل در بازار نیست.",
  "marketplace.agents.trust.reviewed":
    "ساخته شده توسط یکی دیگر از کاربران OpenBot. OpenBot قبل از انتشار آن را بررسی کرد.",
  "marketplace.agents.trust.reviewedBeforeAdd":
    "ساخته شده توسط یکی دیگر از کاربران OpenBot. OpenBot قبل از انتشار آن را بررسی کرد. پس از اضافه شدن می تواند از طرف شما عمل کند.",
  "marketplace.agents.trust.pending": "قبل از اینکه OpenBot آن را بررسی کند توسط خالق آن به اشتراک گذاشته شده است.",
  "marketplace.agents.trust.pendingBeforeAdd":
    "قبل از اینکه OpenBot آن را بررسی کند توسط خالق آن به اشتراک گذاشته شده است. پس از اضافه شدن می تواند از طرف شما عمل کند.",
  "marketplace.agents.source.pending": "هنوز بررسی نشده است",
  "marketplace.skill.loading": "مهارت بارگیری",
  "marketplace.try.readFailed": "OpenBot نتوانست مهارت‌های این عامل را بخواند. دوباره امتحان کنید.",
  "marketplace.try.enable": "این مهارت را در تنظیمات عامل فعال کنید تا آن را امتحان کنید.",
  "marketplace.try.repair": "این مهارت را در تنظیمات عامل تعمیر کنید تا آن را امتحان کنید.",
  "marketplace.try.update": "برای امتحان این نسخه، این مهارت را به‌روز کنید.",
  "marketplace.try.composerUnavailable": "عامل آهنگساز در دسترس نیست.",
  "marketplace.open": "باز کردن {name}",
  "marketplace.tab.apps": "برنامه‌ها",
  "marketplace.crumbs.label": "مکان",
  "marketplace.search.label": "بازار را جست‌وجو کنید",
  "marketplace.search.placeholder": "جست‌وجو",
  "marketplace.installs": { one: "{installs} نصب کنید", other: "{installs} نصب می کند" },
  "marketplace.filter.clear": "پاک کردن فیلترها",
  "marketplace.noMatch.apps": "هیچ برنامه‌ای با این جست‌وجو مطابقت ندارد.",
  "marketplace.noMatch.filters": "هیچ چیز با فیلترها مطابقت ندارد.",
  "marketplace.noMatch.showAgents": { one: "نمایش عامل {count}", other: "نمایش عامل‌ها {count}" },
  "marketplace.noMatch.showApps": { one: "نمایش برنامه {count}", other: "نمایش برنامه‌های {count}" },
  "marketplace.noMatch.showSkills": { one: "مهارت {count} را نشان دهید", other: "مهارت‌های {count} را نشان دهید" },
  "marketplace.empty.agents": "هنوز هیچ عامل ای در بازار وجود ندارد.",
  "marketplace.empty.apps": "هنوز هیچ برنامه ای در بازار وجود ندارد.",
  "marketplace.empty.skills": "هنوز هیچ مهارتی در بازار وجود ندارد.",
  "marketplace.properties.creator": "خالق",
  "marketplace.properties.category": "دسته‌بندی",
  "marketplace.properties.version": "نسخه",
  "marketplace.properties.updated": "به‌روز شد",
  "marketplace.properties.installs": "نصب می کند",
  "marketplace.agent.add": "افزودن",
  "marketplace.agent.addNamed": "{name} را اضافه کنید",
  "marketplace.agent.addAgent": "افزودن عامل",
  "marketplace.agent.added": "اضافه شد",
  "marketplace.agent.updateAvailable": "به‌روزرسانی در دسترس است",
  "marketplace.agent.update": "به‌روزرسانی",
  "marketplace.agent.openChat": "باز کردن گفت‌وگو",
  "marketplace.agentUpdate.title": "{name} را به‌روز کنید؟",
  "marketplace.agentUpdate.body": {
    one: "مهارت {count} تغییرات محلی دارد. همانطور که هست باقی می ماند مگر اینکه Replace را انتخاب کنید.",
    other: "مهارت‌های {count} تغییرات محلی دارند. آنها همانطور که هستند می مانند مگر اینکه جایگزین را انتخاب کنید.",
  },
  "marketplace.agentUpdate.listLabel": "مهارت با تغییرات محلی",
  "marketplace.agentUpdate.keep": "تغییرات شما باقی می ماند",
  "marketplace.agentUpdate.lost": "تغییرات شما از بین خواهد رفت",
  "marketplace.agentUpdate.choiceLabel": "{name} را نگه دارید یا جایگزین کنید",
  "marketplace.agentUpdate.keepOption": "نگه داشتن",
  "marketplace.agentUpdate.replace": "جایگزینی",
  "marketplace.agentUpdate.others": {
    one: "{count} مهارت‌های دیگر نیز به‌روز می شود.",
    other: "{count} سایر مهارت‌ها نیز به‌روز می شوند.",
  },
  "marketplace.agentUpdate.confirm": "عامل به‌روز رسانی",
  "marketplace.app.connect": "اتصال",
  "marketplace.app.reconnect": "اتصال دوباره",
  "marketplace.app.connectNamed": "{name} را وصل کنید",
  "marketplace.app.reconnectNamed": "{name} را دوباره وصل کنید",
  "marketplace.app.connected": "متصل",
  "marketplace.app.attention": "نیاز به توجه",
  "marketplace.app.partialTitle": "{name} کامل نیست",
  "marketplace.app.partialDescription": "برخی از برنامه‌ها یا مهارت‌های آن نصب نشده اند. Reconnect آنها را نصب می کند.",
  "marketplace.app.pausedTitle": "{name} خاموش است",
  "marketplace.app.pausedDescription": "عامل‌ها ابزارهای {name} را دریافت نمی‌کنند. Reconnect آن را روشن می کند.",
  "marketplace.app.notConnected": "متصل نیست",
  "marketplace.app.paused": "موقتاً متوقف",
  "marketplace.app.custom": "سرور MCP",
  "marketplace.app.githubTagline": "مخازن، مسائل و درخواست‌های کششی",
  "marketplace.app.onePasswordTagline": "وارد سایت‌هایی با لاگین‌هایی که به اشتراک می گذارید وارد شوید",
  "marketplace.app.slackTagline": "نامگذاری و پیام‌های مستقیم در Slack",
  "marketplace.app.discordTagline": "نامگذاری و پیام‌های مستقیم در Discord",
  "marketplace.app.telegramTagline": "گروه‌ها و چت‌های مستقیم در Telegram",
  "marketplace.app.whatsappTagline": "چت خودتان و افرادی که در WhatsApp به آنها اجازه می دهید",
  "marketplace.app.bitwardenTagline": "با ورود از یک پوشه مشترک وارد سایت‌هایی شوید",
  "marketplace.app.protonPassTagline": "وارد سایت‌هایی شوید که از یک خزانه مشترک وارد شده‌اند",
  "marketplace.xApp.title": "X",
  "marketplace.xApp.tagline": "به یک پست در X با @openbot_ پاسخ دهید، و یک عامل کار را انجام می دهد",
  "marketplace.xApp.description":
    "X یک عامل، که X نیز نامیده می شود، به این سرور اضافه می کند. در X، به هر پستی پاسخ دهید و @openbot_ را با آنچه می خواهید ذکر کنید: آن را خلاصه کنید، ترجمه کنید، یک پاسخ را پیش نویس کنید، یک یادداشت ذخیره کنید یا یک یادآور تنظیم کنید. برنامه افزودنی OpenBot برای Chrome پست را می خواند و برای عامل X ارسال می کند و X پاسخ شما را طبق معمول پست می کند. پاسخ در چت X در OpenBot منتظر می ماند. عامل X هرگز در X پست نمی‌کند، لایک نمی‌کند، فالو نمی‌کند یا پیامی ارسال نمی‌کند.",
  "marketplace.xApp.developer": "OpenBot",
  "marketplace.xApp.notSetUp": "تنظیم نشده است",
  "marketplace.xApp.setUp": "راه‌اندازی",
  "marketplace.xApp.howTitle": "چگونه کار می کند",
  "marketplace.xApp.howReplyTitle": "در X پاسخ دهید.",
  "marketplace.xApp.howReply":
    'به هر پستی پاسخ دهید و @openbot_ را با آنچه می خواهید ذکر کنید، به عنوان مثال "@openbot_ این را خلاصه کنید".',
  "marketplace.xApp.howSendTitle": "افزونه آن را ارسال می کند.",
  "marketplace.xApp.howSend":
    "OpenBot برای کروم پست و پست‌های بالای آن را می‌خواند و برای عامل X ارسال می‌کند. X پاسخ شما را طبق معمول پست می کند.",
  "marketplace.xApp.howWorkTitle": "X کار را انجام می دهد.",
  "marketplace.xApp.howWork": "پاسخ در چت X در OpenBot منتظر می ماند. هیچ چیزی از OpenBot روی X نشان داده نمی‌شود.",
  "marketplace.xApp.agentTitle": "عامل",
  "marketplace.xApp.agentDescription": "X به هر پستی که از X ارسال می کنید در چت خودش پاسخ می دهد.",
  "marketplace.xApp.extensionTitle": "در کروم",
  "marketplace.xApp.extensionDescription": "X فقط از طریق افزونه OpenBot برای Chrome کار می کند.",
  "marketplace.xApp.extensionName": "OpenBot برای کروم",
  "marketplace.xApp.extensionNote":
    "پنل کناری آن را باز کرده و وارد این سرور شوید. فقط زمانی که شما با @openbot_ پاسخ می دهید، یک پست را می خواند.",
  "marketplace.xApp.getExtension": "پسوند را دریافت کنید",
  "marketplace.xApp.stepExtension": "پسوند",
  "marketplace.xApp.stepAgent": "عامل",
  "marketplace.xApp.next": "بعدی",
  "marketplace.xApp.extensionStepTitle": "OpenBot را به کروم اضافه کنید",
  "marketplace.xApp.extensionStepDescription":
    "برنامه افزودنی وقتی با openbot_@ پاسخ می‌دهید، پستی را در X می‌خواند و آن را به این سرور ارسال می‌کند.",
  "marketplace.xApp.extensionStepStore": "صفحه OpenBot را در فروشگاه وب Chrome باز کنید",
  "marketplace.xApp.extensionStepAdd": "روی افزودن به کروم کلیک کنید",
  "marketplace.xApp.extensionStepSignIn": "پانل جانبی OpenBot را باز کرده و وارد این سرور شوید",
  "marketplace.xApp.agentStepTitle": "عامل X را اضافه کنید",
  "marketplace.xApp.agentStepDescription":
    "X پست‌هایی را که از X ارسال می کنید دریافت می کند. OpenBot آن را به این سرور اضافه می کند.",
  "marketplace.xApp.agentDoesReceive": "هر پستی را که در X با @openbot_ پاسخ می دهید دریافت می کند",
  "marketplace.xApp.agentDoesWork":
    "خلاصه می کند، ترجمه می کند، پاسخ‌ها را پیش نویس می کند، یادداشت‌ها را ذخیره می کند و یادآوری‌ها را تنظیم می کند",
  "marketplace.xApp.agentDoesNoPost": "هرگز در X پست نگذارید: پاسخ در چت آن منتظر می ماند",
  "marketplace.xApp.addAgent": "افزودن عامل",
  "marketplace.xApp.doneTitle": "X آماده است",
  "marketplace.xApp.doneDescription": "به یک پست در X پاسخ دهید و @openbot_ را ذکر کنید. پاسخ در چت X منتظر می ماند.",
  "marketplace.app.onePasswordCategory": "ورود و مدیریت اعتبار",
  "marketplace.app.yourApps": "برنامه‌های شما",
  "marketplace.app.off": "خاموش",
  "marketplace.app.addCustom": "افزودن مورد سفارشی",
  "marketplace.app.server": "سرور",
  "marketplace.app.command": "فرمان",
  "marketplace.app.address": "نشانی",
  "marketplace.app.disconnect.title": "{name} را قطع کنید",
  "marketplace.app.disconnect.description":
    "{name} و مهارت‌های آن را از این کامپیوتر حذف کنید. بعداً می توانید دوباره آن را وصل کنید.",
  "marketplace.app.disconnect.action": "قطع اتصال",
  "marketplace.app.remove.title": "حذف سرور",
  "marketplace.app.remove.description": "عامل‌ها شما دیگر نمی‌توانند از این سرور استفاده کنند. تنظیماتش پاک میشه",
  "marketplace.app.remove.action": "برداشتن",
  "marketplace.app.remove.confirmTitle": "{name} حذف شود؟",
  "marketplace.app.remove.keep": "نگه داشتن",
  "marketplace.app.replace.title": "{server} را جایگزین کنید؟",
  "marketplace.app.replace.description":
    "شما قبلا یک سرور به نام {server} دارید، اما {name} نیست. آن را با {name} جایگزین کنید؟ آدرس و کلیدهای ذخیره شده آن حذف می شوند.",
  "marketplace.app.replace.action": "جایگزینی",
  "marketplace.app.connection": "اتصال",
  "marketplace.app.access.use": "می تواند استفاده کند",
  "marketplace.app.access.noAgents": "بدون عامل",
  "marketplace.app.access.agentsOf": "عواملی که می توانند از {name} استفاده کنند",
  "marketplace.app.access.chooseAgents": "{name}: {summary}. عامل‌ها را انتخاب کنید",
  "marketplace.app.access.level": "دسترسی {role} به {name}",
  "marketplace.app.setup.account": "با حساب {name} خود در مرورگر وارد شوید.",
  "marketplace.app.setup.key": "به یک کلید API از حساب {name} شما نیاز دارد.",
  "marketplace.app.setup.keySaved": "{field} در {host} ذخیره شد.",
  "marketplace.app.account.removeDescription": "OpenBot ورود به سیستم این حساب را در {host} حذف می کند.",
  "marketplace.app.setup.desktop": "در برنامه دسکتاپ {name} در {address} اجرا می شود.",
  "marketplace.app.setup.desktopConnected": "به {address} متصل شد.",
  "marketplace.app.setup.open": "نیازی به ورود یا کلید نیست.",
  "marketplace.app.blocked.update":
    "{host} نسخه قدیمی OpenBot را اجرا می کند که نمی‌تواند برنامه‌ها را به هم متصل کند. OpenBot را در {host} به‌روزرسانی کنید یا از مالک آن بخواهید آن را به‌روزرسانی کند.",
  "marketplace.app.blocked.member":
    "فقط مالک یا سرپرست {host} می‌تواند برنامه‌ها را به آنجا متصل کند. از یکی از آن‌ها بخواهید {name} را متصل کند، یا OpenBot را در {host} به‌روزرسانی کند تا اعضا بتوانند برنامه‌ها را متصل کنند.",
  "marketplace.app.blocked.mac": "{name} فقط روی مکی کار می کند که OpenBot را اجرا می کند.",
  "marketplace.app.connectAgain": "اتصال دوباره",
  "marketplace.app.automation.askOnInstall": "از macOS برای دسترسی در هنگام نصب بخواهید",
  "marketplace.app.automation.title": "دسترسی به برنامه‌های Apple",
  "marketplace.app.automation.description":
    "macOS یک درخواست را برای هر برنامه نشان می دهد. یک برنامه بسته برای لحظه ای باز می شود، سپس خارج می شود.",
  "marketplace.app.automation.request": "درخواست دسترسی کنید",
  "marketplace.app.automation.allowed": "OpenBot اکنون می تواند تمام برنامه‌های Apple را کنترل کند.",
  "marketplace.app.automation.refused":
    "macOS به {apps} دسترسی نداد. OpenBot را در تنظیمات سیستم › حریم خصوصی و امنیت › اتوماسیون مجاز کنید.",
  "marketplace.app.automation.failed": "OpenBot نمی‌تواند از macOS درباره {apps} بپرسد. دوباره امتحان کنید.",
  "marketplace.app.automation.app.calendar": "تقویم",
  "marketplace.app.automation.app.contacts": "مخاطبین",
  "marketplace.app.automation.app.mail": "ایمیل",
  "marketplace.app.automation.app.notes": "یادداشت‌ها",
  "marketplace.app.automation.app.reminders": "یادآوری‌ها",
  "marketplace.app.automation.app.messages": "پیام‌ها",
  "marketplace.app.automation.app.safari": "سافاری",
  "marketplace.app.signInTitle": "دوباره وارد {name} شوید",
  "marketplace.app.signInDescription":
    "{name} ورود به سیستم ذخیره شده را رد کرد. تا زمانی که دوباره وارد سیستم نشده باشید، عامل‌ها شما نمی‌توانند از آن استفاده کنند.",
  "marketplace.plugin.aave.tagline": "داده‌ها و معاملات Aave",
  "marketplace.plugin.aave.description":
    "Aave به کاربران کمک می کند تا بازارهای زنده Aave V3 و V4 را کاوش کنند، موقعیت کیف پول و حاکمیت DAO را بررسی کنند، اقدامات وام دهی را شبیه سازی کنند و تراکنش‌های غیر نگهداری را آماده کنند. هر تراکنش بدون امضا برگردانده می شود: افزونه بازارها را می خواند و تماس را می نویسد و کیف پول نزد کاربر می ماند.",
  "marketplace.plugin.aave.app":
    "بازارهای زنده V3 و V4، موقعیت کیف پول، حاکمیت DAO و تراکنش‌های آماده شده، بیش از یک سرور MCP.",
  "marketplace.plugin.t3Code.tagline": "رشته‌های T3 Code را شروع کرده و دنبال کنید",
  "marketplace.plugin.t3Code.description":
    "به عوامل اجازه دهید موضوعات T3 Code را در پروژه‌های شما راه‌اندازی کنند، منتظر آنها باشید و نتایج آنها را بخوانید. کد T3 تصمیم می‌گیرد که OpenBot چه کاری انجام دهد: فقط خواندن، نظارت یا دسترسی کامل.",
  "marketplace.plugin.t3Code.app": "موضوعات، پروژه‌ها و مدل‌های یک محیط T3 Code.",
  "marketplace.t3Code.steps": "مراحل",
  "marketplace.t3Code.step.where": "جایی که اجرا می شود",
  "marketplace.t3Code.step.signIn": "ورود",
  "marketplace.t3Code.step.agents": "عامل‌ها",
  "marketplace.t3Code.where.title": "T3 Code کجا اجرا می شود؟",
  "marketplace.t3Code.where.description": "OpenBot به سرور MCP آن T3 Code متصل می شود.",
  "marketplace.t3Code.where.choice": "جایی که T3 Code اجرا می شود",
  "marketplace.t3Code.where.here": "این رایانه",
  "marketplace.t3Code.where.server": "سرور {name}",
  "marketplace.t3Code.where.found": "پیدا شد",
  "marketplace.t3Code.where.looking": "به دنبال",
  "marketplace.t3Code.where.notRunning": "در حال اجرا نیست",
  "marketplace.t3Code.where.foundHint": "{address} · نسخه {version}",
  "marketplace.t3Code.where.notRunningHint": "T3 Code را در این رایانه باز کنید تا از آن در اینجا استفاده کنید.",
  "marketplace.t3Code.where.notRunningServerHint":
    "T3 Code را روی {name} راه‌اندازی کنید تا در آنجا از آن استفاده کنید.",
  "marketplace.t3Code.where.other": "یه کامپیوتر دیگه",
  "marketplace.t3Code.where.otherHint": "از MCP URL از T3 Code › تنظیمات › اشتراک گذاری و دسترسی استفاده کنید.",
  "marketplace.t3Code.where.address": "MCP URL",
  "marketplace.t3Code.where.invalid": "MCP URL را که T3 Code نشان می دهد، بچسبانید.",
  "marketplace.t3Code.where.notSecure":
    "ورود به سیستم به آدرس https نیاز دارد. T3 Connect را در T3 Code روشن کنید و از MCP URL آن استفاده کنید.",
  "marketplace.t3Code.agents.title": "عواملی را انتخاب کنید که از T3 Code استفاده می کنند",
  "marketplace.t3Code.agents.description":
    "فقط این عوامل ابزار T3 Code را دریافت می کنند. می‌توانید بعداً در این صفحه این مورد را تغییر دهید.",
  "marketplace.t3Code.agents.label": "عواملی که می توانند از T3 Code استفاده کنند",
  "marketplace.plugin.canva.tagline": "طراحی، دارایی و صادرات",
  "marketplace.plugin.canva.description":
    "Canva به کاربران این امکان را می‌دهد که طرح‌ها را با کلمات ایجاد و ویرایش کنند، کتابخانه طراحی خود را جست‌وجو کنند، دارایی‌ها را آپلود و سازماندهی کنند، در قالب مورد نیاز کانال صادر کنند، و نظرات خود را در جایی که کار است بنویسند. هر کاربر به حساب Canva خود وارد می شود و عامل می تواند کاری را که آن حساب می تواند انجام دهد انجام دهد.",
  "marketplace.plugin.canva.app":
    "ایجاد و ویرایش طراحی، جست‌وجوی کتابخانه، مدیریت دارایی و نام تجاری، صادرات، و نظرات، بیش از یک سرور MCP.",
  "marketplace.plugin.linear.tagline": "مسائل و تریاژ پروژه",
  "marketplace.plugin.linear.description":
    "Linear به عامل‌ها اجازه می‌دهد مشکلات اختصاص‌یافته را فهرست کنند، بک لاگ را تریاژ کنند، وضعیت‌ها را به‌روزرسانی کنند و مسائل جدید را در فضای کاری که حساب وارد شده به آن تعلق دارد، پیش‌نویس کنند. هر کاربر از طریق مرورگر به حساب Linear خود وارد می شود.",
  "marketplace.plugin.linear.app":
    "از طریق سرور MCP Linear با ورود به سیستم مرورگر، جست‌وجو، تریاژ، به‌روزرسانی وضعیت و ایجاد مشکل را صادر کنید.",
  "marketplace.plugin.notion.tagline": "اسناد و پایگاه دانش",
  "marketplace.plugin.notion.description":
    "Notion به عامل‌ها اجازه می‌دهد صفحات را بخوانند و بنویسند، فضای کاری را جست‌وجو کنند و یادداشت‌ها و مشخصات جلسه را در جایی که تیم قبلاً کار می‌کرده نگه دارند. هر کاربر از طریق مرورگر وارد حساب کاربری Notion خود می شود.",
  "marketplace.plugin.notion.app":
    "جست‌وجوی صفحه، خواندن، نوشتن، و پیمایش در فضای کاری، از طریق سرور MCP Notion با ورود به سیستم مرورگر.",
  "marketplace.plugin.cobrain.tagline": "حافظه مشترک برای عوامل هوش مصنوعی شما",
  "marketplace.plugin.cobrain.description":
    "Cobrain یک حافظه Markdown است که هر هوش مصنوعی که به آن متصل می‌شوید می‌تواند بخواند و بنویسد. عوامل پیش از کار، زمینه یک مشتری یا پروژه را بارگذاری می‌کنند، یادداشت‌ها و تصمیمات گذشته را جست‌وجو می‌کنند و آنچه را که یاد می‌گیرند ذخیره می‌کنند تا موضوع بعدی از جایی شروع شود که آخرین موضوع به پایان رسید. هر کاربر به حساب Cobrain خود وارد می شود.",
  "marketplace.plugin.cobrain.app":
    "بر روی یک سرور MCP در مغز Cobrain خود یادداشت‌ها را بخوانید، جست‌وجو کنید و بنویسید.",
  "marketplace.plugin.honcho.tagline": "حافظه شما در ابزارهای هوش مصنوعی",
  "marketplace.plugin.honcho.description":
    "Honcho توسط Plastic Labs به عوامل یک حافظه بلند مدت از شما می دهد که سایر ابزارهای هوش مصنوعی که به آن متصل می شوید می توانند به اشتراک بگذارند. عامل‌ها چیزهایی را که یاد می‌گیرند ذخیره می‌کنند و هونچو بر آن استدلال می‌کند تا مدلی از ترجیحات، اهداف و روش‌های کار شما بسازد. عامل‌ها قبل از شروع از آن سوال می پرسند. عوامل OpenBot حافظه خود را نیز حفظ می کنند. Honcho حافظه ای است که شما را تا ابزارهای دیگر دنبال می کند. پیام‌هایی که عامل‌ها ذخیره می کنند به حساب Honcho شما می روند.",
  "marketplace.plugin.honcho.app":
    "حافظه بلند مدت را در فضاهای کاری Honcho خود از طریق یک سرور MCP ذخیره و جست‌وجو کنید.",
  "marketplace.plugin.honcho.hint.apiKey": "یک کلید در app.honcho.dev ایجاد کنید.",
  "marketplace.plugin.hindsight.tagline": "حافظه ای که به مرور زمان یاد می گیرد",
  "marketplace.plugin.hindsight.description":
    "Hindsight توسط Vectorize به عوامل یک حافظه طولانی مدت در Hindsight Cloud می دهد. کارگزاران حقایق و رویدادها را حفظ می‌کنند، آنها را با معنا، زمان و ماهیت به یاد می‌آورند و روی آن‌ها تأمل می‌کنند تا مدل‌های ذهنی را شکل دهند. خاطرات در بانک‌ها نگهداری می شوند و عامل‌ها می توانند برای هر پروژه یا شخص یک بانک بسازند. عوامل OpenBot حافظه خود را نیز حفظ می کنند. Hindsight حافظه ای است که سایر ابزارهای هوش مصنوعی که به آن متصل می شوید می توانند به اشتراک بگذارند. آنچه که عامل‌ها حفظ می‌کنند به حساب Hindsight Cloud شما می‌رود.",
  "marketplace.plugin.hindsight.app":
    "خاطرات را در بانک‌های Hindsight Cloud خود بیش از یک سرور MCP حفظ کنید، به خاطر بیاورید و روی آنها تأمل کنید.",
  "marketplace.plugin.hindsight.hint.apiKey": "یک کلید در صفحه اتصال در Hindsight Cloud ایجاد کنید.",
  "marketplace.plugin.figma.tagline": "طرح‌ها و نمونه‌های اولیه",
  "marketplace.plugin.figma.description":
    "Figma به عامل‌ها اجازه می‌دهد فایل‌های طراحی را بخوانند، اجزا، سبک‌ها و متغیرها را بررسی کنند و مشخصات تولید را به مهندسان تحویل دهند. در این رایانه به سرور MCP در برنامه دسکتاپ Figma متصل می شود. سرور فقط می تواند طرح‌ها را بخواند. پشتیبانی نوشتن در حال انجام است.",
  "marketplace.plugin.figma.app":
    "زمینه، ابرداده، متغیرها و تصاویر صفحه را روی سرور MCP در برنامه دسکتاپ Figma طراحی کنید. فعلا فقط خواندنی",
  "marketplace.plugin.paper.tagline": "طراحی بوم ساخته شده بر روی HTML و CSS",
  "marketplace.plugin.paper.description":
    "Paper به عامل‌ها اجازه می‌دهد فایل طراحی را که در Paper Desktop باز است بخوانند و بنویسند: تابلوهای هنری، انتخاب‌ها، سبک‌های محاسبه‌شده، JSX و نشانه‌ها را بررسی کرده و فریم‌ها، متن و سبک‌ها را ایجاد یا تغییر دهند. Paper Desktop را نصب کنید، یک بار آن را باز کنید و قبل از شروع یک فایل را باز کنید. OpenBot کاغذ CLI را که Paper Desktop نصب می کند راه‌اندازی می کند. کاغذ نیازی به کلید ندارد ابزار Write فایل باز را تغییر می‌دهد، بنابراین قبل از تأیید هر نوشته را مرور کنید.",
  "marketplace.plugin.paper.app":
    "فایل باز شده Paper Desktop را روی سرور محلی MCP که Paper CLI رله می کند، می خواند و می نویسد. به Paper Desktop با یک فایل باز نیاز دارد.",
  "marketplace.plugin.higgsfield.tagline": "تصاویر، ویدیوها و صداهای هوش مصنوعی",
  "marketplace.plugin.higgsfield.description":
    "هیگزفیلد به عامل‌ها اجازه می‌دهد با مدل‌های هیگزفیلد مانند Seedance، Kling، Veo و MiniMax Hailuo، تصاویر، ویدئوها، کاراکترها و صدا تولید کنند، مانده اعتبار را بررسی کنند و کتابخانه دارایی را مرور کنند. نتایج در دارایی Higgsfield کاربر ذخیره می شود. هر کاربر از طریق مرورگر به حساب Higgsfield خود وارد می شود. هر نسلی از اعتبارات آن حساب با نرخ‌های استاندارد و همچنین در یک طرح نامحدود استفاده می کند.",
  "marketplace.plugin.higgsfield.app":
    "تولید تصویر، ویدیو و صدا، کاراکترها، اعتبارات و دارایی‌ها، از طریق سرور MCP Higgsfield با ورود به سیستم مرورگر.",
  "marketplace.plugin.sunra.tagline": "تصاویر هوش مصنوعی، ویدئوها، صدا و سه بعدی",
  "marketplace.plugin.sunra.description":
    "Sunra به عامل‌ها اجازه می‌دهد تصاویر، ویدئوها، صداها و مدل‌های سه‌بعدی را با مدل‌هایی مانند GPT Image، Nano Banana، Seedream، FLUX، Seedance، Kling و Veo بسازند، مانده اعتبار را بررسی کنند و نتایج را بخوانند. نتایج به پروژه ای در حساب Sunra کاربر می رود. هر کاربر از طریق مرورگر به حساب Sunra خود وارد می شود. Sunra ابتدا هزینه هر نسل را نقل می کند و اعتبارات آن حساب را تنها پس از تایید آن خرج می کند.",
  "marketplace.plugin.sunra.app":
    "تولید تصویر، ویدئو، صدا و سه بعدی، اعتبارات و نتایج، از طریق سرور MCP Sunra با ورود به سیستم مرورگر.",
  "marketplace.plugin.elevenlabs.tagline": "گفتار، صداها و عوامل صدا",
  "marketplace.plugin.elevenlabs.description":
    "ElevenLabs به عامل‌ها اجازه می دهد متن را به گفتار تبدیل کنند، با صداها کار کنند، و عوامل صوتی ElevenLabs و مکالمات آنها را ایجاد، آزمایش و بررسی کنند. صدای تولید شده به صورت لینک دانلود کوتاه مدت بازمی گردد. هر کاربر از طریق مرورگر به حساب ElevenLabs خود وارد می شود و هر نسل از اعتبار آن حساب استفاده می کند.",
  "marketplace.plugin.elevenlabs.app":
    "متن به گفتار، صداها، و مدیریت عامل صوتی، روی سرور MCP ElevenLabs با ورود به سیستم مرورگر.",
  "marketplace.plugin.appleApps.tagline": "نامه، تقویم و موارد دیگر در مک شما",
  "marketplace.plugin.appleApps.description":
    "برنامه‌های اپل به عامل‌ها اجازه می‌دهند از ایمیل، تقویم، مخاطبین، یادآوری‌ها، یادداشت‌ها، پیام‌ها و سافاری در این مک استفاده کنند. فقط روی macOS کار می کند. OpenBot mcp-icloud را راه‌اندازی می‌کند، یک سرور جامعه که توسط Apple یا OpenBot ساخته نشده است. سرور برنامه‌ها را از طریق AppleScript در این رایانه کنترل می کند و نیازی به حساب و کلید ندارد. هنگامی که آن را نصب می‌کنید، OpenBot می‌تواند از macOS برای دسترسی به همه این برنامه‌ها به‌طور همزمان، با یک درخواست برای هر برنامه، درخواست کند. اگر این کار را نکنید، macOS اولین باری که یک عامل از یک برنامه استفاده می کند می پرسد. برای تغییر بعداً، تنظیمات سیستم › حریم خصوصی و امنیت › اتوماسیون را باز کنید. عامل‌ها می‌توانند ایمیل و iMessages ارسال کنند و رویدادها، مخاطبین و یادآوری‌ها را تغییر یا حذف کنند، بنابراین قبل از تأیید هر نوشته را مرور کنید. آنچه که ابزارها می خوانند، مانند متن ایمیل، به ارائه دهنده مدل عامل می رسد.",
  "marketplace.plugin.appleApps.app":
    "ایمیل، تقویم، مخاطبین، یادآوری‌ها، یادداشت‌ها، پیام‌ها و سافاری، روی سرور محلی mcp-icloud. به دسترسی macOS و اتوماسیون نیاز دارد.",
  "marketplace.plugin.sentry.tagline": "خطاها و تریاژ تصادف",
  "marketplace.plugin.sentry.description":
    "Sentry به عوامل اجازه می دهد تا خطاهای اخیر را جست‌وجو کنند، ردیابی پشته و نسخه‌های تحت تأثیر را بررسی کنند، و آنچه را که پس از استقرار شکسته شده است، خلاصه کنند. هر کاربر از طریق مرورگر به حساب Sentry خود وارد می شود.",
  "marketplace.plugin.sentry.app":
    "جست‌وجوی خطا، بررسی مشکل و انتشار سلامت، روی سرور MCP Sentry با ورود به سیستم مرورگر.",
  "marketplace.plugin.gitlab.tagline": "مسائل، درخواست‌های ادغام و خطوط لوله",
  "marketplace.plugin.gitlab.description":
    "GitLab به عامل‌ها اجازه می‌دهد پروژه‌ها را جست‌وجو کنند، مسائل را بخوانند و ایجاد کنند، درخواست‌های ادغام را بررسی و به‌روزرسانی کنند، فایل‌های مخزن را بخوانند و commit‌ها را بخوانند و خطوط لوله و مشاغل CI را در GitLab.com بررسی کنند. هر کاربر از طریق مرورگر به حساب GitLab خود وارد می شود. Agent ها همان مجوزهای کاربر را دریافت می کنند: آنها می توانند commit ها را فشار دهند، مسائل را تغییر دهند و درخواست‌ها را ادغام کنند و آنها را ادغام کنند. برای یک GitLab خود میزبان، یک سرور MCP با آدرس GitLab خود و سپس /api/v4/mcp در تنظیمات سرورهای MCP اضافه کنید و در آنجا وارد شوید.",
  "marketplace.plugin.gitlab.app":
    "پروژه‌ها، مسائل، درخواست‌های ادغام، مخازن و خطوط لوله CI، روی سرور MCP GitLab با ورود به سیستم مرورگر.",
  "marketplace.plugin.vercel.tagline": "استقرار، ساخت لاگ‌ها و پروژه‌ها",
  "marketplace.plugin.vercel.description":
    "Vercel به عامل‌ها اجازه می‌دهد پروژه‌ها و استقرارهای اخیر را فهرست کنند، گزارش‌های ساخت و زمان اجرا را بخوانند و علت شکست یک ساخت را پیدا کنند. هر کاربر از طریق مرورگر وارد حساب Vercel خود می شود و تیم‌هایی را انتخاب می کند که عامل‌ها می توانند از آنها استفاده کنند. در آن تیم‌ها، عامل‌ها از حقوقی مشابه حساب کاربر برخوردار می‌شوند. آنها همچنین می توانند متغیرهای محیطی، دامنه‌ها، رکوردهای DNS و استقرارها را تغییر دهند و دامنه‌ها را خریداری کنند.",
  "marketplace.plugin.vercel.app":
    "پروژه‌ها، استقرارها، گزارش‌های ساخت و گزارش‌های زمان اجرا، از طریق سرور MCP Vercel با ورود به سیستم مرورگر.",
  "marketplace.plugin.cloudflare.tagline": "کارگران، DNS، ذخیره‌سازی و سیاهههای مربوط",
  "marketplace.plugin.cloudflare.description":
    "Cloudflare به عوامل اجازه می‌دهد تا Workers، رکوردهای DNS، R2، D1 و KV را از طریق Cloudflare API فهرست و مدیریت کنند، گزارش‌های Workers را جست‌وجو کرده و اسناد Cloudflare را جست‌وجو کنند. هر کاربر از طریق مرورگر وارد حساب کاربری خود در Cloudflare می شود. در صفحه رضایت Cloudflare، فقط خواندن را انتخاب کنید: پیش‌فرض، Minimal، به عامل‌ها اجازه نمی‌دهد Workers، logs یا رکوردهای DNS را ببینند. با مجوز نوشتن، عامل‌ها می توانند Workers را مستقر و حذف کنند، رکوردهای DNS را تغییر دهند و سایر تنظیمات حساب را تغییر دهند.",
  "marketplace.plugin.cloudflare.app":
    "کارگران، DNS، فضای ذخیره‌سازی و گزارش‌ها، روی سرور API MCP Cloudflare با ورود به سیستم مرورگر.",
  "marketplace.plugin.supabase.tagline": "پایگاه‌های داده، گزارش‌ها و توابع لبه",
  "marketplace.plugin.supabase.description":
    "Supabase به عامل‌ها اجازه می دهد پروژه‌ها را فهرست کنند، SQL را اجرا کنند، طرحواره‌ها و گزارش‌های جدول را بخوانند، مشاوران امنیت و عملکرد را بررسی کنند، توابع و شاخه‌های لبه را مدیریت کنند، و اسناد Supabase را جست‌وجو کنند. هر کاربر از طریق مرورگر وارد حساب Supabase خود می شود و سازمانی را انتخاب می کند. Agent ها دسترسی کامل دارند: آنها می توانند SQL را اجرا کنند که داده‌ها را تغییر می دهد یا حذف می کند، مهاجرت‌ها را اعمال می کند، توابع لبه را مستقر می کند، و پروژه‌ها را ایجاد یا متوقف می کند.",
  "marketplace.plugin.supabase.app":
    "پایگاه‌های داده، گزارش‌ها و توابع لبه، روی سرور MCP Supabase با ورود به سیستم مرورگر.",
  "marketplace.plugin.context7.tagline": "اسناد کتابخانه فعلی",
  "marketplace.plugin.context7.description":
    "Context7 اسناد فعلی و مراجع API را برای کتابخانه‌ها و چارچوب‌ها واکشی می‌کند، بنابراین پاسخ‌ها از نسخه‌ای استفاده می‌کنند که پروژه در واقع اجرا می‌شود. نیازی به حساب و کلید ندارد.",
  "marketplace.plugin.context7.app": "جست‌وجوی اسناد کتابخانه فعلی، از طریق سرور Context7 MCP بدون ورود به سیستم.",
  "marketplace.plugin.stripe.tagline": "پرداخت‌ها و بررسی صورتحساب",
  "marketplace.plugin.stripe.description":
    "Stripe به عامل‌ها اجازه می‌دهد تا پرداخت‌ها، مشتریان و صورت‌حساب‌ها و پیوندهای پیش‌نویس پرداخت را در حسابی که کاربر واردشده به سیستم می‌تواند دسترسی داشته باشد، جست‌وجو کند. هر کاربر از طریق مرورگر به حساب Stripe خود وارد می شود.",
  "marketplace.plugin.stripe.app": "پرداخت، مشتری و جست‌وجوی فاکتور از طریق سرور MCP Stripe با ورود به سیستم مرورگر.",
  "marketplace.plugin.revenuecat.tagline": "اشتراک‌ها، محصولات و دیوارهای پرداخت",
  "marketplace.plugin.revenuecat.description":
    "RevenueCat به عامل‌ها اجازه می‌دهد تا تنظیمات اشتراک‌های درون‌برنامه شما را بخوانند و تغییر دهند: برنامه‌ها، محصولات، حقوق، پیشنهادات، بسته‌ها، دیوارهای پرداخت و آزمایش‌ها. عامل‌ها همچنین می توانند مشتریان و خریدهای آنها را جست‌وجو کنند و نمودارها و معیارها را بخوانند. یک کلید مخفی RevenueCat API به یک سرصفحه مجوز می رود. کلید به یک پروژه می رسد. با یک کلید فقط خواندنی، عامل‌ها فقط می توانند بخوانند. با یک کلید نوشتن، عامل‌ها می‌توانند محصولات را برای بررسی به اپ استور ارسال کنند، به مشتریان حقوقی اعطا کنند، بسته‌ها، قوانین هدف‌گیری و قلاب‌ها را حذف کنند.",
  "marketplace.plugin.revenuecat.app":
    "محصولات، حقوق، پیشنهادات، دیوارهای پرداخت و معیارها، روی سرور MCP RevenueCat با کلید مخفی API.",
  "marketplace.plugin.revenuecat.hint.apiKey":
    "در داشبورد RevenueCat، کلیدهای API را در پروژه خود باز کنید و یک کلید مخفی API ایجاد کنید. یک کلید فقط خواندنی برای مشاهده داده‌ها کافی است.",
  "marketplace.plugin.posthog.tagline": "تجزیه و تحلیل محصول و پرچم",
  "marketplace.plugin.posthog.description":
    "PostHog به عامل‌ها اجازه می‌دهد رویدادها و قیف‌ها را پرس و جو کنند، پرچم‌های ویژگی را بررسی کنند و آنچه را که پس از انتشار تغییر کرده است، خلاصه کنند. یک کلید شخصی API از تنظیمات پروژه به یک هدر مجوز می رود.",
  "marketplace.plugin.posthog.app": "دسترسی رویداد، قیف، و پرچم ویژگی، از طریق سرور MCP PostHog با یک کلید شخصی API.",
  "marketplace.plugin.airtable.tagline": "مبانی و سوابق",
  "marketplace.plugin.airtable.description":
    "Airtable به عامل‌ها اجازه می دهد پایگاه‌ها را فهرست کنند، سوابق را بخوانند و به‌روز کنند و محتویات جدول را خلاصه کنند. یک کلید API از صفحه حساب به عنوان یک متغیر محیطی به سرور محلی ارسال می شود.",
  "marketplace.plugin.airtable.app": "فهرست پایه و دسترسی به رکورد، از طریق یک سرور محلی MCP با کلید Airtable API.",
  "marketplace.plugin.firecrawl.tagline": "استخراج وب و جست‌وجو",
  "marketplace.plugin.firecrawl.description":
    "Firecrawl به عوامل اجازه می دهد صفحات را خراش دهند، داده‌های ساختاریافته را استخراج کنند و وب را از طریق یک API جست‌وجو کنند. یک کلید API از داشبورد Firecrawl به عنوان یک متغیر محیطی به سرور محلی ارسال می شود.",
  "marketplace.plugin.firecrawl.app": "خراش دادن صفحه، استخراج، و جست‌وجوی وب، روی سرور محلی MCP با کلید Firecrawl API.",
  "marketplace.plugin.braveSearch.tagline": "جست‌وجوی وب خصوصی",
  "marketplace.plugin.braveSearch.description":
    "Brave Search به عامل‌ها اجازه می دهد بدون ردیابی در وب و نتایج محلی جست‌وجو کنند. یک کلید API از داشبورد Brave Search API به عنوان یک متغیر محیطی به سرور محلی ارسال می شود.",
  "marketplace.plugin.braveSearch.app": "جست‌وجوی وب و محلی، روی سرور محلی MCP با کلید Brave API.",
  "marketplace.plugin.obsidian.tagline": "یادداشت‌ها در خزانه شما",
  "marketplace.plugin.obsidian.description":
    "Obsidian به ماموران اجازه می دهد یادداشت‌های موجود در خزانه شما را جست‌وجو، بخوانند و بنویسند، بنابراین خزانه می تواند حافظه آنها باشد. سرور محلی به پلاگین Local REST API در برنامه Obsidian در این رایانه متصل می شود. کلید API افزونه به عنوان یک متغیر محیطی به سرور محلی منتقل می شود. ابسیدین را تا زمانی که عوامل استفاده می کنند باز نگه دارید.",
  "marketplace.plugin.obsidian.app":
    "جست‌وجو، خواندن و ویرایش را روی سرور محلی MCP با کلید پلاگین محلی REST API یادداشت کنید.",
  "marketplace.plugin.obsidian.hint.apiKey":
    "در Obsidian، Settings > Local REST API را باز کنید و کلید API را کپی کنید.",
  "marketplace.plugin.resend.tagline": "ایمیل معاملاتی",
  "marketplace.plugin.resend.description":
    "ارسال مجدد به عامل‌ها اجازه می‌دهد ایمیل تراکنشی ارسال کنند و تحویل را از طریق یک API بررسی کنند. یک کلید API از داشبورد ارسال مجدد به سرور محلی به عنوان یک متغیر محیطی ارسال می شود.",
  "marketplace.plugin.resend.app": "بررسی ارسال و تحویل ایمیل، از طریق یک سرور محلی MCP با کلید API ارسال مجدد.",
  "marketplace.plugin.omnisend.tagline": "بازاریابی ایمیلی و پیامکی",
  "marketplace.plugin.omnisend.description":
    "Omnisend به عامل‌ها اجازه می دهد گزارش‌های کمپین و فرم را بخوانند، مخاطبین و بخش‌ها را بیابند و کمپین‌ها، اتوماسیون‌ها، قالب‌های ایمیل، فرم‌ها و محصولات را ایجاد و ویرایش کنند. هر کاربر با یک کلید API از حساب Omnisend خود متصل می شود. عامل‌ها می توانند کاری را که کلید اجازه می دهد انجام دهند، که می تواند شامل ارسال کمپین‌ها و حذف داده‌ها باشد.",
  "marketplace.plugin.omnisend.app":
    "کمپین‌ها، اتوماسیون‌ها، مخاطبین، بخش‌ها، فرم‌ها و گزارش‌ها، روی سرور MCP Omnisend با کلید API.",
  "marketplace.plugin.postiz.tagline": "برنامه ریزی شبکه‌های اجتماعی",
  "marketplace.plugin.omnisend.hint.apiKey":
    "در Omnisend، تنظیمات فروشگاه > کلیدهای API را باز کنید و یک کلید ایجاد کنید.",
  "marketplace.plugin.postiz.description":
    "Postiz به عامل‌ها اجازه می دهد کانال‌های رسانه‌های اجتماعی شما را فهرست کنند و پست‌ها را در بیش از 30 شبکه مانند X، LinkedIn، Instagram و TikTok پیش نویس، برنامه ریزی و منتشر کنند. عامل‌ها همچنین می توانند رسانه‌ها را آپلود کنند و تصاویر و ویدیوهای هوش مصنوعی بسازند. از طریق مرورگر به حساب Postiz خود وارد شوید یا کلید API را از تنظیمات › توسعه دهندگان در Postiz جایگذاری کنید. همه برنامه‌های ابری Postiz شامل دسترسی API هستند. عامل‌ها می توانند بلافاصله یک پست را منتشر کنند، بنابراین قبل از تأیید هر پست را بررسی کنید.",
  "marketplace.plugin.postiz.app":
    "کانال‌ها، پیش‌نویس‌ها، پست‌های زمان‌بندی‌شده و رسانه‌ها، روی سرور MCP Postiz با ورود به سیستم مرورگر یا کلید API.",
  "marketplace.plugin.trypost.tagline": "برنامه ریزی شبکه‌های اجتماعی",
  "marketplace.plugin.trypost.description":
    "TryPost به عامل‌ها اجازه می‌دهد کانال‌های متصل شما را فهرست کنند و پست‌ها را در X، LinkedIn، Instagram، Facebook، TikTok، YouTube، Threads، Bluesky، Mastodon، Pinterest و موارد دیگر پیش‌نویس، زمان‌بندی، صف‌بندی و انتشار دهند. عامل‌ها همچنین می‌توانند تجزیه و تحلیل‌ها را بخوانند، ایده‌ها و تأییدیه‌ها را مدیریت کنند و زمان ارسال را تعیین کنند. از طریق مرورگر وارد حساب TryPost خود شوید و یک فضای کاری انتخاب کنید. عامل‌ها می توانند بلافاصله یک پست را منتشر کنند، بنابراین قبل از تأیید هر پست را بررسی کنید.",
  "marketplace.plugin.trypost.app":
    "کانال‌ها، پست‌ها، صف‌ها، ایده‌ها و تحلیل‌ها، روی سرور MCP TryPost با ورود به سیستم مرورگر.",
  "marketplace.plugin.composio.tagline": "Gmail، Slack، GitHub و بیش از 1000 برنامه دیگر",
  "marketplace.plugin.composio.description":
    "Composio عوامل شما را از طریق یک سرور MCP به Gmail، Slack، GitHub و بیش از 1000 برنامه دیگر متصل می کند. با حساب Composio خود وارد شوید. هنگامی که یک عامل به یک برنامه نیاز دارد، از شما می خواهد که آن برنامه را متصل کنید.",
  "marketplace.plugin.composio.app":
    "برنامه‌هایی که در حساب Composio خود وصل می کنید. یک عامل از شما می‌خواهد که برنامه‌ای را در صورت نیاز به آن متصل کنید.",
  "marketplace.plugin.composio.hint.apiKey":
    "از کلید Composio Connect که با ck_ شروع می شود استفاده کنید. آن را در حساب Composio خود، در Settings > Sessions & API Key پیدا کنید. کلید پروژه ای که با ak_ شروع می شود در اینجا کار نمی‌کند، زیرا به آدرس جلسه خود نیاز دارد.",
  "marketplace.plugin.neon.tagline": "پروژه‌های Postgres، شعبه‌ها و مهاجرت‌ها",
  "marketplace.plugin.neon.description":
    "Neon به عامل‌ها اجازه می‌دهد پروژه‌ها و شاخه‌ها را فهرست کنند، SQL را اجرا کنند، طرح‌واره‌های جدول را بخوانند، تغییرات طرح‌واره را روی یک شاخه موقت آزمایش کنند، جستارهای کند را پیدا کنند و اسناد نئون را جست‌وجو کنند. هر کاربر از طریق مرورگر به حساب نئون خود وارد می شود و در صورت مجوز می تواند دسترسی فقط خواندنی را انتخاب کند. با دسترسی کامل، عوامل می توانند SQL را اجرا کنند که داده‌ها را تغییر یا حذف می کند و شاخه‌ها، پایگاه‌های داده و پروژه‌ها را ایجاد، تنظیم مجدد یا حذف می کند. نئون سرور MCP خود را برای توسعه و آزمایش توصیه می کند، نه برای پایگاه داده‌های تولید.",
  "marketplace.plugin.neon.app":
    "پروژه‌ها، شعبه‌ها، SQL و مهاجرت‌های Postgres از طریق سرور MCP Neon با ورود به سیستم مرورگر.",
  "marketplace.plugin.prisma.tagline": "پایگاه‌های داده Postgres، پشتیبان گیری و برنامه‌های محاسباتی",
  "marketplace.plugin.prisma.description":
    "Prisma به عوامل اجازه می‌دهد پایگاه‌های داده Prisma Postgres را فهرست کرده و ایجاد کنند، طرح‌واره‌ها را بخوانند، SQL را اجرا کنند، نسخه‌های پشتیبان را فهرست کنند و آنها را به یک پایگاه داده جدید بازگردانند، سطل‌های Object Storage را مدیریت کنند، ساخت‌ها و گزارش‌های محاسبه را بخوانند، و اسناد Prisma را جست‌وجو کنند. هر کاربر از طریق مرورگر وارد حساب Prisma خود می شود و یک فضای کاری را انتخاب می کند. Agent ها دسترسی کامل دارند: آنها می توانند SQL را اجرا کنند که داده‌ها را تغییر می دهد یا حذف می کند، طرحواره‌ها را به‌روز می کند، پایگاه داده‌ها و سطل‌ها را حذف می کند و استقرارهای Compute را متوقف می کند، عقب می اندازد یا حذف می کند.",
  "marketplace.plugin.prisma.app":
    "پایگاه‌های داده، SQL، پشتیبان‌گیری، و برنامه‌های محاسبه، روی سرور MCP Prisma با ورود به سیستم مرورگر.",
  "marketplace.plugin.netlify.tagline": "پروژه‌ها، استقرارها و گزارش‌های درخواست",
  "marketplace.plugin.netlify.description":
    "Netlify به عامل‌ها اجازه می‌دهد پروژه‌ها و استقرارها را فهرست کنند، گزارش‌های درخواست لبه را بخوانند، پروژه‌ها را ایجاد کنند و کد را در یک پروژه موجود مستقر کنند. هر کاربر از طریق مرورگر به حساب Netlify خود وارد می شود. نمایندگی‌ها همان دسترسی به حساب کاربر را دارند: آنها می‌توانند متغیرهای محیط، فرم‌ها و دسترسی بازدیدکنندگان را تغییر دهند، برنامه‌های افزودنی را نصب یا حذف کنند، و فرم‌های ارسالی و متغیرهای محیطی را حذف کنند.",
  "marketplace.plugin.netlify.app":
    "پروژه‌ها، استقرارها، گزارش‌های درخواست و تنظیمات سایت، از طریق سرور MCP Netlify با ورود به سیستم مرورگر.",
  "marketplace.plugin.railway.tagline": "پروژه‌ها، خدمات و استقرار",
  "marketplace.plugin.railway.description":
    "راه‌آهن به عامل‌ها اجازه می‌دهد پروژه‌ها و خدمات را فهرست‌بندی کنند، پروژه‌ها را ایجاد کنند، خدمات را مجدداً مستقر کنند و پرچم‌های ویژگی را مدیریت کنند. Agentها همچنین می‌توانند کار چند مرحله‌ای را به Railway Agent بدهند، که گزارش‌ها را می‌خواند، علت شکست یک استقرار را پیدا می‌کند، خدمات ایجاد می‌کند و متغیرها را تنظیم می‌کند. هر کاربر از طریق مرورگر وارد حساب راه آهن خود می شود و فضاهای کاری و پروژه‌هایی را که عامل‌ها می توانند استفاده کنند انتخاب می کند. عامل‌ها در آن پروژه‌ها دسترسی کامل دارند: آنها می توانند تغییرات مرحله ای را مستقر کنند، پرچم‌های ویژگی را حذف کنند و خدمات، متغیرها، پایگاه‌های داده و شبکه را از طریق Railway Agent تغییر دهند.",
  "marketplace.plugin.railway.app": "پروژه‌ها، خدمات و استقرارها، روی سرور MCP Railway با ورود به سیستم مرورگر.",
  "marketplace.plugin.render.tagline": "خدمات، استقرار و سیاهههای مربوط",
  "marketplace.plugin.render.description":
    "Render به عامل‌ها اجازه می دهد فضاهای کاری و خدمات را فهرست کنند، گزارش‌ها، رویدادها و معیارها را بخوانند، تاریخچه استقرار را ببینند، استقرارها را راه‌اندازی کنند و SQL فقط خواندنی را در Render Postgres اجرا کنند. یک کلید Render API به یک سرصفحه Authorization می رود. کلید به هر فضای کاری حساب Render می رسد. Agent ها می توانند وب سرویس‌ها، سایت‌های استاتیک، cron job ها، پایگاه‌های داده Postgres و نمونه‌های Key Value ایجاد کنند که می تواند هزینه داشته باشد، و می توانند متغیرهای محیطی یک سرویس را جایگزین کنند. سرور نمی‌تواند یک منبع را حذف کند.",
  "marketplace.plugin.render.app": "خدمات، استقرار، گزارش‌ها و معیارها، روی سرور MCP Render با کلید API.",
  "marketplace.plugin.atlassian.tagline": "موارد کاری Jira و صفحات Confluence",
  "marketplace.plugin.atlassian.description":
    "Atlassian به عامل‌ها اجازه می‌دهد موارد کاری Jira، صفحات Confluence و درخواست‌های کششی Bitbucket را جست‌وجو و مطالعه کنند، و موارد کاری، صفحات و نظرات را ایجاد یا به‌روزرسانی کنند. هر کاربر از طریق مرورگر به حساب Atlassian خود وارد می شود و دسترسی را در صفحه رضایت تأیید می کند. عامل‌ها همان مجوزهای کاربر را دریافت می کنند: آنها می توانند موارد و صفحات کاری را تغییر دهند، مجوزهای صفحه را تغییر دهند و درخواست‌های کششی را ادغام کنند. ابزارهایی که داده‌های Jira را حذف می‌کنند تا زمانی که سرپرست سازمان آنها را روشن نکند خاموش می‌مانند. هر تماس ابزار از اعتبار Rovo استفاده می کند.",
  "marketplace.plugin.atlassian.app": "Jira، Confluence، و Bitbucket، روی سرور MCP Atlassian با ورود به سیستم مرورگر.",
  "marketplace.plugin.todoist.tagline": "وظایف، پروژه‌ها و یادآوری‌ها",
  "marketplace.plugin.todoist.description":
    "Todoist به عامل‌ها اجازه می دهد وظایف را بر اساس تاریخ، متن، برچسب یا فیلتر پیدا کنند، وظایف را اضافه و زمان بندی مجدد کنند، و پروژه‌ها، بخش‌ها، برچسب‌ها، نظرات و یادآوری‌ها را مدیریت کنند. هر کاربر از طریق مرورگر به حساب Todoist خود وارد می شود. عوامل دسترسی به خواندن و نوشتن دارند: آنها می توانند وظایف، پروژه‌ها و موارد دیگر را تغییر، تکمیل و حذف کنند.",
  "marketplace.plugin.todoist.app": "وظایف، پروژه‌ها و یادآوری‌ها از طریق سرور MCP Todoist با ورود به سیستم مرورگر.",
  "marketplace.plugin.ticktick.tagline": "وظایف، فهرست‌ها، عادات و تمرکز",
  "marketplace.plugin.ticktick.description":
    "TickTick به عوامل امکان جست‌وجو و فیلتر کردن وظایف، افزودن و به‌روز رسانی وظایف، و مدیریت لیست‌ها، بخش‌ها، پوشه‌ها، برچسب‌ها و نظرات را می دهد. عامل‌ها همچنین می توانند عادت‌ها را بخوانند و تغییر دهند و روی سوابق تمرکز کنند و رویدادها را از تقویم‌های متصل به TickTick بخوانند. هر کاربر از طریق مرورگر به حساب TickTick خود وارد می شود. عوامل دسترسی به خواندن و نوشتن دارند: آنها می توانند وظایف را تکمیل، جابجا و حذف کنند، و برچسب‌ها و سوابق تمرکز را حذف کنند.",
  "marketplace.plugin.ticktick.app":
    "وظایف، فهرست‌ها، عادت‌ها و سوابق تمرکز، روی سرور MCP TickTick با ورود به سیستم مرورگر.",
  "marketplace.plugin.trello.tagline": "تابلوها، لیست‌ها و کارت‌ها",
  "marketplace.plugin.trello.description":
    "Trello به عامل‌ها اجازه می‌دهد تابلوها، فهرست‌ها، کارت‌ها، چک‌لیست‌ها و نظرات را جست‌وجو و بخوانند، تابلوها و کارت‌ها را ایجاد کنند، لیست‌ها و کارت‌ها را جابه‌جا کنند، کارت‌ها را علامت‌گذاری کنند و چک‌لیست‌ها، نظرات و برچسب‌ها را اضافه کنند. عامل‌ها همچنین می‌توانند کارت‌هایی را در صندوق ورودی Trello کاربر بخوانند و اضافه کنند، و رویدادهای Planner را که می‌توانند از تقویم Google یا Outlook متصل باشند، بخوانند. هر کاربر از طریق مرورگر به حساب Trello خود وارد می شود و فضاهای کاری را در صفحه رضایت انتخاب می کند. Agentها همان مجوزهای کاربر را در آن فضاهای کاری دریافت می کنند. آنها می توانند کارت‌ها و لیست‌ها را بایگانی کنند، اما سرور نمی‌تواند چیزی را برای همیشه حذف کند.",
  "marketplace.plugin.trello.app": "تابلوها، فهرست‌ها و کارت‌ها روی سرور MCP Trello با ورود به سیستم مرورگر.",
  "marketplace.plugin.gmail.tagline": "جست‌وجوی ایمیل، پیش‌نویس‌ها و برچسب‌ها",
  "marketplace.plugin.gmail.description":
    "Gmail به عامل‌ها اجازه می‌دهد رشته‌ها و پیام‌های ایمیل را جست‌وجو و بخوانند، پیش‌نویس بنویسند، برچسب‌ها را اضافه و حذف کنند، برچسب‌ها ایجاد کنند، ایمیل‌ها را به سطل زباله و به عقب منتقل کنند و ایمیل را به‌عنوان هرزنامه علامت‌گذاری کنند. یک عامل فقط با تایید ایمیل می فرستد: یک پیش نویس می نویسد، OpenBot گیرندگان، موضوع و متن را نشان می دهد، و ایمیل فقط زمانی ارسال می شود که صاحب سرور یا یک مدیر Send را فشار دهد. عامل‌ها نمی‌توانند ایمیل را برای همیشه حذف کنند. این سرور رسمی Gmail MCP Google است که در پیش‌نمایش برنامه‌نویس قرار دارد. هر کاربر از طریق مرورگر به حساب Google خود وارد می شود و دسترسی به صفحه رضایت Google را تأیید می کند. OpenBot برنامه ورود به سیستم Google خود را دارد، بنابراین کاربر Google Cloud را راه‌اندازی نمی‌کند. ایمیلی از شخص دیگری می‌تواند حاوی دستورالعمل‌هایی برای عامل باشد، بنابراین بررسی کنید که عامل پس از خواندن ایمیل‌های غیرقابل اعتماد چه می‌کند.",
  "marketplace.plugin.gmail.app":
    "جست‌وجوی ایمیل، پیش‌نویس‌ها، برچسب‌ها و سطل زباله، روی سرور Gmail MCP Google با ورود به سیستم مرورگر.",
  "marketplace.plugin.googleDrive.tagline": "جست‌وجو، خواندن و اضافه کردن فایل‌ها",
  "marketplace.plugin.googleDrive.description":
    "Google Drive به عامل‌ها اجازه می‌دهد فایل‌ها را جست‌وجو کنند، فایل‌های اخیر را فهرست کنند، محتوای فایل و جزئیات را بخوانند، ببینند چه کسی به یک فایل دسترسی دارد، و فایل‌ها را ایجاد و کپی کند. Agent ها می توانند تمام فایل‌هایی را که کاربر می تواند باز کند بخواند. آنها می توانند فایل ایجاد کنند و هر فایلی را که می توانند بخوانند کپی کنند. سرور درایو Google هیچ ابزاری برای تغییر، جابجایی یا حذف فایل ندارد. این سرور رسمی Drive MCP Google است که در پیش نمایش برنامه نویس قرار دارد. هر کاربر از طریق مرورگر به حساب Google خود وارد می شود و دسترسی به صفحه رضایت Google را تأیید می کند. OpenBot برنامه ورود به سیستم Google خود را دارد، بنابراین کاربر Google Cloud را راه‌اندازی نمی‌کند. فایلی از شخص دیگری می‌تواند حاوی دستورالعمل‌هایی برای عامل باشد، بنابراین بررسی کنید که عامل پس از خواندن یک فایل نامعتبر چه کاری انجام می‌دهد.",
  "marketplace.plugin.googleDrive.app":
    "جست‌وجوی فایل، خواندن، و ایجاد فایل، از طریق سرور Google's Drive MCP با ورود به سیستم مرورگر.",
  "marketplace.plugin.googleDocs.tagline": "اسناد را بخوانید و ویرایش کنید",
  "marketplace.plugin.googleDocs.description":
    "Google Docs به عامل‌ها اجازه می‌دهد اسناد را بخوانند و محتوای آنها را تغییر دهند. عامل‌ها می توانند تمام اسنادی را که کاربر می تواند باز کند بخوانند و اسنادی را که کاربر می تواند ویرایش کند را ویرایش کنند. این سرور رسمی MCP Docs Google است که در پیش‌نمایش برنامه‌نویس قرار دارد. هر کاربر از طریق مرورگر به حساب Google خود وارد می‌شود و دسترسی به صفحه رضایت Google را تأیید می‌کند. OpenBot برنامه ورود به سیستم Google خود را دارد، بنابراین کاربر Google Cloud را راه‌اندازی نمی‌کند. سندی از شخص دیگری می‌تواند حاوی دستورالعمل‌هایی برای عامل باشد، بنابراین بررسی کنید که عامل پس از خواندن یک سند غیرقابل اعتماد چه می‌کند.",
  "marketplace.plugin.googleDocs.app": "خواندن و ویرایش سند، از طریق سرور MCP Docs Google با ورود به سیستم مرورگر.",
  "marketplace.plugin.googleSheets.tagline": "صفحات گسترده را بخوانید و به‌روز کنید",
  "marketplace.plugin.googleSheets.description":
    "Google Sheets به عامل‌ها اجازه می‌دهد صفحات گسترده و مقادیر سلول را بخوانند، مقادیر و فرمول‌ها را بنویسند، سطرها و ستون‌ها را اضافه کنند و صفحات گسترده را تغییر دهند. عامل‌ها می توانند همه صفحات گسترده ای را که کاربر می تواند باز کند بخوانند و صفحات گسترده ای را که کاربر می تواند ویرایش کند تغییر دهند. این سرور رسمی MCP Sheets Google است که در پیش‌نمایش توسعه‌دهنده است. هر کاربر از طریق مرورگر به حساب Google خود وارد می‌شود و دسترسی به صفحه رضایت Google را تأیید می‌کند. OpenBot برنامه ورود به سیستم Google خود را دارد، بنابراین کاربر Google Cloud را راه‌اندازی نمی‌کند. صفحه‌گسترده شخص دیگری می‌تواند حاوی دستورالعمل‌هایی برای عامل باشد، بنابراین بررسی کنید که عامل پس از خواندن صفحه‌گسترده غیرقابل اعتماد چه می‌کند.",
  "marketplace.plugin.googleSheets.app":
    "مقادیر، فرمول‌ها و به‌روزرسانی‌های صفحه‌گسترده، روی سرور Sheets Google MCP با ورود به سیستم مرورگر.",
  "marketplace.plugin.googleSlides.tagline": "ارائه‌ها را بخوانید و ویرایش کنید",
  "marketplace.plugin.googleSlides.description":
    "Google Slides به عامل‌ها اجازه می‌دهد ارائه‌ها، اسلایدها و تصاویر کوچک اسلایدها را بخوانند و محتوای ارائه را تغییر دهند: اسلایدها، متن، اشکال و تصاویر را اضافه، تغییر و حذف کنید. عامل‌ها می توانند تمام ارائه‌هایی را که کاربر می تواند باز کند بخوانند و ارائه‌هایی را که کاربر می تواند ویرایش کند ویرایش کنند. سرور اسلایدهای Google هیچ ابزاری برای ایجاد یا حذف ارائه ندارد. این سرور رسمی اسلایدهای MCP Google است که در پیش نمایش برنامه نویس قرار دارد. هر کاربر از طریق مرورگر به حساب Google خود وارد می شود و دسترسی به صفحه رضایت Google را تأیید می کند. OpenBot برنامه ورود به سیستم Google خود را دارد، بنابراین کاربر Google Cloud را راه‌اندازی نمی‌کند. ارائه‌ای از شخص دیگری می‌تواند حاوی دستورالعمل‌هایی برای عامل باشد، بنابراین بررسی کنید که عامل پس از خواندن یک ارائه غیرقابل اعتماد چه می‌کند.",
  "marketplace.plugin.googleSlides.app":
    "خواندن و ویرایش ارائه، از طریق سرور MCP اسلایدهای Google با ورود به سیستم مرورگر.",
  "marketplace.plugin.googleCalendar.tagline": "رویدادها، تقویم‌ها و اوقات فراغت",
  "marketplace.plugin.googleCalendar.description":
    "تقویم Google به عامل‌ها اجازه می‌دهد تقویم‌ها را فهرست کنند، رویدادها را بخوانند و جست‌وجو کنند، زمان‌هایی را پیدا کنند که افراد آزاد هستند، رویدادها را ایجاد، تغییر و حذف کنند، و به دعوت‌ها پاسخ دهند. این سرور رسمی تقویم MCP Google است که در پیش نمایش برنامه نویس است. هر کاربر از طریق مرورگر به حساب Google خود وارد می‌شود و دسترسی به صفحه رضایت Google را تأیید می‌کند. OpenBot برنامه ورود به سیستم Google خود را دارد، بنابراین کاربر Google Cloud را راه‌اندازی نمی‌کند. رویدادی از شخص دیگری می‌تواند حاوی دستورالعمل‌هایی برای عامل باشد، بنابراین بررسی کنید که عامل پس از خواندن یک رویداد غیرقابل اعتماد چه می‌کند.",
  "marketplace.plugin.googleCalendar.app":
    "تقویم‌ها، رویدادها و اوقات فراغت، بیش از سرور Google تقویم MCP با ورود به سیستم مرورگر.",
  "marketplace.plugin.clickup.tagline": "وظایف، اسناد و به‌روز رسانی تیم",
  "marketplace.plugin.clickup.description":
    "ClickUp به عامل‌ها اجازه می دهد وظایف، اسناد، نظرات و چت را جست‌وجو کنند، وظایف، لیست‌ها و اسناد را ایجاد و به‌روز کنند، نظرات ارسال کنند، پیام‌های چت ارسال کنند و زمان را پیگیری کنند. هر کاربر از طریق مرورگر وارد حساب ClickUp خود می شود. عامل‌ها همان مجوزهای کاربر را دریافت می کنند. آنها می توانند وظایف را به سطل زباله منتقل کنند و نظرات را حذف کنند.",
  "marketplace.plugin.clickup.app":
    "وظایف، اسناد، نظرات، چت و ردیابی زمان، از طریق سرور MCP ClickUp با ورود به سیستم مرورگر.",
  "marketplace.plugin.coinbase.tagline": "قیمت کریپتو، پرتفوی و معاملات",
  "marketplace.plugin.coinbase.description":
    "Coinbase به عامل‌ها اجازه می‌دهد تا قیمت‌ها، موجودی‌ها، پرتفوی‌ها، سفارش‌ها و کارمزدها را در Coinbase Advanced Trade بخوانند، پیش‌نمایش کنند و سفارش‌ها را ثبت کنند، بین دارایی‌ها تبدیل کنند و وجوه را بین پورتفولیو جابجا کنند. هر کاربر از طریق مرورگر به حساب Coinbase خود وارد می شود. عامل‌ها همان مجوزهای کاربر را دریافت می کنند. سفارش‌ها و تبدیل‌ها از وجوه واقعی استفاده می‌کنند و عامل‌ها می‌توانند برای درخواست‌های x402 از موجودی USDC پرداخت کنند.",
  "marketplace.plugin.coinbase.app":
    "قیمت‌ها، موجودی‌ها، نمونه کارها، سفارش‌ها و تبدیل‌ها، روی سرور MCP Coinbase با ورود به سیستم مرورگر.",
  "marketplace.plugin.robinhood.tagline": "حساب‌های کارگزاری و معاملات نمایندگی",
  "marketplace.plugin.robinhood.description":
    "Robinhood به عامل‌ها اجازه می‌دهد تا حساب‌ها، موقعیت‌ها، موجودی‌ها، تاریخچه تراکنش‌ها و فهرست‌های نظارتی یک مشتری رابین‌هود را بخوانند، داده‌های بازار را بخوانند و سهام، گزینه‌ها و سفارش‌های ارزهای دیجیتال را ثبت کنند. هر کاربر از طریق مرورگر به حساب Robinhood خود وارد می شود. در اولین ورود، Robinhood از کاربر می خواهد که یک حساب Agentic جداگانه باز کند. عامل‌ها فقط در آن حساب می توانند معامله کنند و به‌طور پیش‌فرض بدون اینکه از کاربر بخواهند هر کدام را تایید کند، سفارش می دهند.",
  "marketplace.plugin.robinhood.app":
    "حساب‌ها، موقعیت‌ها، داده‌های بازار و معاملات، روی سرور MCP Robinhood با ورود به سیستم مرورگر.",
  "marketplace.plugin.huggingface.tagline": "مدل‌ها، مجموعه داده‌ها و مقالات در هاب",
  "marketplace.plugin.huggingface.description":
    "Hugging Face به عوامل اجازه می دهد مدل‌ها، مجموعه داده‌ها، فضاها، مجموعه‌ها و مقالات را در Hugging Face Hub جست‌وجو کنند، کارت‌های مدل و فایل‌های مخزن را بخوانند، مجموعه داده‌ها را پیش نمایش کنند و اسناد Hugging Face را جست‌وجو کنند. از داده‌های Hub عمومی استفاده می کند و نیازی به حساب و کلید ندارد. ابزارها فقط می‌خوانند: عامل‌ها نمی‌توانند مخازن ایجاد کنند یا کارهایی را اجرا کنند.",
  "marketplace.plugin.huggingface.app":
    "جست‌وجوی مدل، مجموعه داده، فضا، کاغذ و اسناد، روی سرور MCP Hugging Face بدون ورود به سیستم.",
  "marketplace.auth.apiKey": "کلید API",
  "marketplace.auth.personalApiKey": "کلید شخصی API",
  "marketplace.auth.createKey": "یک کلید ایجاد کنید",
  "marketplace.skill.doc": "SKILL.md",
  "marketplace.try.in": "در {name} امتحان کنید",
  "marketplace.skills.yours": "مهارت‌های شما",
  "marketplace.skills.seeAll": "همه را ببینید",
  "marketplace.skills.seeAllName": "مشاهده همه: {name}",
  "marketplace.skills.none": "هیچ عامل ای هنوز مهارتی ندارد.",
  "marketplace.skills.noneHint":
    "یک مهارت به یک مامور یک وظیفه می آموزد. یکی را در زیر اضافه کنید، یا خود را ایجاد کنید.",
  "marketplace.skills.sourceLabel": "منبع",
  "marketplace.skills.source.all": "همه",
  "marketplace.skills.source.verified": "تایید شده است",
  "marketplace.skills.source.public": "عمومی",
  "marketplace.skills.source.verifiedLong": "تایید شده توسط OpenBot",
  "marketplace.skills.source.publicLong": "بررسی شده توسط OpenBot",
  "marketplace.skills.sortLabel": "مرتب کردن",
  "marketplace.skills.sortName": "مرتب سازی: {name}",
  "marketplace.skills.sort.installs": "بیشترین استفاده را دارد",
  "marketplace.skills.sort.updated": "به تازگی به‌روز شده است",
  "marketplace.skills.sort.name": "نام",
  "marketplace.skills.featured": "برجسته",
  "marketplace.skills.all": "همه مهارت‌ها",
  "marketplace.skills.count": { one: "مهارت {count}", other: "مهارت‌های {count}" },
  "marketplace.skills.searchIn": "جست‌وجوی {name}",
  "marketplace.skills.missing": "این مهارت در بازار نیست.",
  "marketplace.skills.state.off": "خاموش",
  "marketplace.skills.state.repair": "نیاز به تعمیر دارد",
  "marketplace.skills.state.update": "به‌روزرسانی در دسترس است",
  "marketplace.skills.state.modified": "توسط شما تغییر کرده است",
  "marketplace.skills.stateOn": "{state} در {agents}",
  "marketplace.skills.version": "نسخه {version}",
  "marketplace.skills.origin.local": "ساخته شده در این کامپیوتر",
  "marketplace.skills.origin.workspace": "در پوشه این عامل",
  "marketplace.skills.origin.marketplace": "از بازار · نسخه {version}",
  "marketplace.skills.origin.github": "از GitHub · {repository}",
  "marketplace.skills.github.search": "پیوند GitHub را جست‌وجو کنید یا جای‌گذاری کنید",
  "marketplace.skills.github.reading": "به دنبال مهارت در مخزن هستید",
  "marketplace.skills.github.trust":
    "OpenBot مهارت‌های GitHub را بررسی نکرد. قبل از اینکه یک مهارت را اضافه کنید بخوانید.",
  "marketplace.skills.github.source": "GitHub · {repository} در {commit}",
  "marketplace.skills.github.open": "GitHub",
  "marketplace.skills.github.openName": "{repository} را روی GitHub باز کنید",
  "marketplace.skills.status.notAdded": "اضافه نشده است",
  "marketplace.skills.status.on": "در {agents}",
  "marketplace.skills.agentCount": { one: "عامل {count}", other: "عامل‌ها {count}" },
  "marketplace.skills.allAgents": "همه عوامل",
  "marketplace.skills.agentsTitle": "عامل‌ها · {total}",
  "marketplace.skills.agents.search": "جست‌وجوی عامل‌ها",
  "marketplace.skills.agents.searchName": "نمایندگی‌ها را با {name} جست‌وجو کنید",
  "marketplace.skills.agents.noMatch": 'هیچ عامل ای با "{query}" مطابقت ندارد.',
  "marketplace.skills.agents.removeAll": "همه را حذف کنید",
  "marketplace.skills.agents.removeAllName": {
    one: "{name} را از عامل {count} حذف کنید",
    other: "{name} را از تمام عوامل {count} حذف کنید",
  },
  "marketplace.skills.agent.toggle": "{name} برای {agent}",
  "marketplace.skills.agent.remove": "برداشتن",
  "marketplace.skills.agent.removeName": "{name} را از {agent} حذف کنید",
  "marketplace.skills.add": "افزودن",
  "marketplace.skills.addName": "{name} را به عامل‌ها اضافه کنید",
  "marketplace.skills.addToAgents": "به عامل‌ها اضافه کنید",
  "marketplace.skills.onOf": "در {have} از {total}",
  "marketplace.skills.chooseAgents": "{name} روی {agents} است. عامل‌ها را انتخاب کنید",
  "marketplace.skills.dialog.list": "عامل‌ها با {name}",
  "marketplace.skills.dialog.search": { one: "عامل {count} را جست‌وجو کنید", other: "عوامل {count} را جست‌وجو کنید" },
  "marketplace.skills.dialog.all": { one: "تمام نمایندگی {count}", other: "تمامی عامل‌ها {count}" },
  "marketplace.skills.dialog.allMatches": { one: "تمام بازی {count}", other: "همه مسابقات {count}" },
  "marketplace.skills.dialog.checked": "{checked} از {total}",
  "marketplace.skills.dialog.save": "ذخیره",
  "marketplace.skills.dialog.saveBoth": "ذخیره: {added} را اضافه کنید، {removed} را حذف کنید",
  "marketplace.skills.dialog.addTo": "به {agents} اضافه کنید",
  "marketplace.skills.dialog.removeFrom": "حذف از {agents}",
  "marketplace.skills.dialog.full": "به حد مجاز مهارت رسیده است",
  "marketplace.skills.dialog.unread": "مهارت‌هایی که خوانده نمی‌شوند",
  "marketplace.skills.local.gone": "اکنون هیچ عامل ای این مهارت را ندارد.",
  "marketplace.skills.library.deleteTitle": "حذف از کتابخانه",
  "marketplace.skills.library.deleteDescription":
    "این مهارت را از کتابخانه مهارت حذف می کند. عواملی که آن را دارند نیز آن را از دست می دهند.",
  "marketplace.skills.library.confirmTitle": '"{name}" حذف شود؟',
  "marketplace.skills.library.confirmDescription":
    "این مهارت را از کتابخانه مهارت حذف می کند. شما نمی توانید این کار را لغو کنید.",
  "marketplace.skills.library.confirm": "حذف مهارت",
  "marketplace.skills.library.removedFrom": {
    one: "از نمایندگی {count} حذف شد",
    other: "از نمایندگی‌های {count} حذف شد",
  },
  "marketplace.skills.library.unused": "نه روی هیچ عامل ای",
  "marketplace.skills.library.selectAll": "انتخاب همه",
  "marketplace.skills.library.deleteCount": { one: "{count} را حذف کنید", other: "{count} را حذف کنید" },
  "marketplace.skills.library.select": "{name} را انتخاب کنید",
  "marketplace.skills.library.toDelete": "مهارت‌های حذف",
  "marketplace.skills.library.confirmManyTitle": { one: "مهارت {count} حذف شود؟", other: "مهارت‌های {count} حذف شود؟" },
  "marketplace.skills.library.confirmManyDescription":
    "هیچ عامل ای این مهارت‌ها را ندارد. این آنها را از کتابخانه مهارت حذف می کند. شما نمی توانید این کار را لغو کنید.",
  "marketplace.skills.library.confirmMany": { one: "مهارت {count} را حذف کنید", other: "مهارت‌های {count} را حذف کنید" },
  "marketplace.notice.agentAdded": "{name} اضافه شد.",
  "marketplace.notice.agentUpdated": "{name} به‌روز شد.",
  "marketplace.notice.appConnected": "{name} متصل است.",
  "marketplace.notice.appDisconnected": "{name} قطع شد.",
  "marketplace.notice.serverRemoved": "{name} حذف شد.",
  "marketplace.notice.skillInstalled": {
    one: "{name} روی عامل {count} نصب شده است.",
    other: "{name} روی عوامل {count} نصب شده است.",
  },
  "marketplace.notice.skillRemoved": {
    one: "{name} از عامل {count} حذف شد.",
    other: "{name} از عوامل {count} حذف شد.",
  },
  "marketplace.error.skillPartial": "{name} در این عوامل تغییر نکرد: {agents}. {reason}",
  "marketplace.error.openLink": "لینک باز نشد",
  "marketplace.error.copyLink": "پیوند کپی نشد.",
  "marketplace.error.connectNoServer": "یک سرور محلی را برای اتصال این برنامه انتخاب کنید.",
  "marketplace.error.installNoServer": "یک سرور محلی را برای نصب افزونه انتخاب کنید.",
  "marketplace.error.installNoAgent": "عاملی را برای نصب مهارت‌های این افزونه انتخاب کنید.",
  "marketplace.error.installLocalOnHost":
    "{name} را روی رایانه ای که این عوامل را اجرا می کند نصب کنید: برنامه آن سرور خود را روی آن رایانه اجرا می کند.",
  "marketplace.error.installOnHost":
    "{name} را روی رایانه‌ای که این عوامل را اجرا می‌کند نصب کنید: برنامه آن به ورود به سیستم مرورگر نیاز دارد.",
  "marketplace.error.appInvalid": "{name} را نمی توان اضافه کرد: {reason}",
  "marketplace.error.appNotConnected": "اتصال {name} امکان پذیر نیست: {reason}",
  "marketplace.error.uninstallNoServer": "یک سرور محلی را برای حذف نصب یک افزونه انتخاب کنید.",
  "marketplace.error.uninstallPartial": "برخی از {name} حذف نشدند. {failures}",
  "marketplace.error.actionFailed": "عملیات بازار تکمیل نشد. دوباره امتحان کنید.",
  "marketplace.thisAgent": "این عامل",
  "marketplace.plugin.outlookMail.tagline": "جست‌وجوی ایمیل، پیش نویس‌ها و پوشه‌ها",
  "marketplace.plugin.outlookMail.description":
    "Outlook Mail به عوامل امکان جست‌وجو و خواندن پیام‌ها و مکالمات ایمیل، نوشتن و ویرایش پیش‌نویس‌ها، سازماندهی پوشه‌ها و علامت‌گذاری پیام‌های خوانده شده یا پرچم‌گذاری شده را می‌دهد. یک عامل فقط با تایید ایمیل می فرستد: یک پیش نویس می نویسد، OpenBot گیرندگان، موضوع و متن را نشان می دهد، و ایمیل فقط زمانی ارسال می شود که صاحب سرور یا یک مدیر Send را فشار دهد. عامل‌ها نمی‌توانند ایمیل‌های معمولی را برای همیشه حذف کنند. با حساب‌های شخصی Outlook.com و حساب‌های کار یا مدرسه Microsoft 365 روی نمودار Microsoft مستقیماً از این سرور کار می‌کند. ایمیلی از شخص دیگری می‌تواند حاوی دستورالعمل‌هایی برای عامل باشد، بنابراین بررسی کنید که عامل پس از خواندن ایمیل‌های غیرقابل اعتماد چه می‌کند.",
  "marketplace.plugin.outlookMail.app":
    "جست‌وجوی ایمیل، خواندن، پیش‌نویس‌ها و سازماندهی پوشه‌ها برای حساب‌های شخصی Outlook.com و Microsoft 365.",
  "marketplace.plugin.outlookCalendar.tagline": "برنامه، رویدادها و دعوت نامه‌ها",
  "marketplace.plugin.outlookCalendar.description":
    "Outlook Calendar به عامل‌ها اجازه می‌دهد تقویم‌ها را فهرست کنند، رویدادهای آینده را بخوانند، برنامه‌ها را بررسی کنند، رویدادها را ایجاد و به‌روزرسانی کنند، رویدادها را لغو کنند، و دعوت‌ها را بپذیرند یا رد کنند. با حساب‌های شخصی Outlook.com و حساب‌های کار یا مدرسه Microsoft 365 روی نمودار Microsoft مستقیماً از این سرور کار می‌کند. دعوت‌های رویداد از افراد دیگر می‌تواند حاوی دستورالعمل‌هایی برای عامل باشد، بنابراین تغییرات رویدادهای مشترک را بررسی کنید.",
  "marketplace.plugin.outlookCalendar.app":
    "رویدادهای تقویم، زمان‌بندی و پاسخ‌های دعوت‌نامه برای حساب‌های شخصی Outlook.com و Microsoft 365.",
} as const satisfies PartialTranslation<typeof source>;
