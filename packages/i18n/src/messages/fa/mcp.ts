import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/mcp";

export const messages = {
  "mcp.connect.unreachable": "دسترسی به این سرور ممکن نشد.",
  "mcp.connect.title": "اتصال به {name}",
  "mcp.connect.notConnected": "متصل نیست",
  "mcp.connect.close": "بستن اتصال {name}",
  "mcp.connect.getKey": "دریافت کلید",
  "mcp.connect.useKey": "استفاده از کلید API به‌جای آن",
  "mcp.connect.useSignIn": "ورود به‌جای آن",
  "mcp.connect.keyDescription":
    "اعتبارنامه {name} را بچسبانید. OpenBot با آن متصل می‌شود و آن را روی {host} نگه می‌دارد.",
  "mcp.connect.thisComputer": "این رایانه",
  "mcp.connect.noCredentialDescription":
    "{name} نیازی به اعتبارنامه ندارد. OpenBot یک بار متصل می‌شود تا ببیند چه ابزارهایی ارائه می‌دهد.",
  "mcp.connect.connect": "اتصال",
  "mcp.connect.required": "الزامی.",
  "mcp.connect.keptOn": "روی {host} نگهداری می‌شود.",
  "mcp.connect.httpsLinkRequired": "یک لینک https از {hostname} وارد کنید.",
  "mcp.local.description":
    "{name} این سرور را در برنامه دسکتاپ خود، روی این رایانه اجرا می‌کند. آن را آنجا روشن کنید و سپس متصل شوید.",
  "mcp.local.stepsTitle": "روشن کردن سرور در {name}",
  "mcp.local.address": "آدرس",
  "mcp.local.docs": "راهنمای راه‌اندازی",
  "mcp.signIn.description":
    "وارد حساب {name} خود شوید. OpenBot به ابزارهایی که این حساب به آن‌ها دسترسی دارد دست پیدا می‌کند و رمز عبوری دریافت نمی‌کند.",
  "mcp.signIn.waiting": "در انتظار مرورگر…",
  "mcp.signIn.continue": "ادامه به {name}",
  "mcp.signIn.pageDescription": "این صفحه در مرورگر روی {host} باز است. اینجا وارد شوید.",
  "mcp.signIn.copyHint": "اگر صفحه بارگذاری نشد، لینک را کپی کنید و در مرورگر دیگری باز کنید.",
  "mcp.signIn.copyLink": "کپی لینک",
  "mcp.signIn.otherDevice": "در دستگاه دیگری وارد شده‌اید؟",
  "mcp.signIn.pasteHint":
    "اگر در دستگاه دیگری وارد می‌شوید، آدرسی را که مرورگر آن در پایان نشان می‌دهد کپی کنید و اینجا بچسبانید.",
  "mcp.test.connected": { one: "متصل · {count} ابزار", other: "متصل · {count} ابزار" },
  "mcp.test.noTools":
    "متصل شد، اما سرور هیچ ابزاری فهرست نمی‌کند. در تنظیمات خودِ سرویس بررسی کنید کدام ابزارها روشن هستند و دوباره آزمایش کنید.",
  "mcp.status.testing": "در حال آزمایش…",
  "mcp.status.failed": "ناموفق",
  "mcp.status.enabled": "فعال",
  "mcp.status.disabled": "غیرفعال",
  "mcp.status.signedIn": "واردشده",
  "mcp.status.signingIn": "در حال ورود…",
  "mcp.status.signInNeeded": "نیازمند ورود",
  "mcp.status.signInAppNeeded": "نیازمند برنامه ورود",
  "mcp.status.refused": "رد شد",
  "mcp.status.checkUrl": "URL را بررسی کنید",
  "mcp.status.noAnswer": "پاسخی نرسید",
  "mcp.status.didNotStart": "شروع نشد",
  "mcp.status.unreachable": "غیرقابل‌دسترس",
  "mcp.server.providerLimitNote":
    "برخی ارائه‌دهندگان این سرور را دریافت نمی‌کنند، چون نمی‌توانند آن را در یک پوشه کاری اجرا کنند.",
  "mcp.server.runtimeDownloading":
    "در حال دانلود محیط اجرایی لازم برای راه‌اندازی سرور STDIO. ممکن است تا پایان دانلود، سرور شروع به کار نکند.",
  "mcp.server.runtimeDownloadingProgress":
    "در حال دانلود محیط اجرایی لازم برای راه‌اندازی سرور STDIO ({percent}%). ممکن است تا پایان دانلود، سرور شروع به کار نکند.",
  "mcp.server.runtimeDownloadFailed":
    "محیط اجرایی لازم برای راه‌اندازی سرور STDIO دانلود نشد. اگر Node روی این رایانه نصب باشد، سرور همچنان اجرا می‌شود.",
  "mcp.panel.saveFailed": "ذخیره این تغییر انجام نشد.",
  "mcp.panel.noAnswer": "این سرور پاسخی نداد.",
  "mcp.panel.connectTitle": "اتصال به MCP سفارشی",
  "mcp.panel.editTitle": "ویرایش سرور MCP",
  "mcp.panel.enable": "فعال کردن {name}",
  "mcp.panel.detailsTitle": "جزئیات",
  "mcp.panel.detailsDescription": "برای این سرور نامی بگذارید و انتخاب کنید OpenBot چگونه به آن متصل شود.",
  "mcp.panel.transport": "انتقال",
  "mcp.panel.name": "نام",
  "mcp.panel.namePlaceholder": "نام سرور MCP",
  "mcp.panel.launchTitle": "راه‌اندازی",
  "mcp.panel.command": "دستور راه‌اندازی",
  "mcp.panel.commandDescription":
    "فقط نام برنامه. هنگام راه‌اندازی این فیلد به‌عنوان خط فرمان خوانده نمی‌شود؛ بنابراین مقداری مانند serve-sqlite باید در بخش آرگومان‌ها در پایین قرار گیرد.",
  "mcp.panel.arguments": "آرگومان‌ها",
  "mcp.panel.argumentsDescription":
    "هر آرگومان را در یک ردیف جداگانه بگذارید؛ برای مثال -y در یک ردیف و نام بسته در ردیف بعدی. مسیر پوشه دارای فاصله را در یک ردیف نگه دارید.",
  "mcp.panel.addArgument": "افزودن آرگومان",
  "mcp.panel.argument": "آرگومان {position}",
  "mcp.panel.removeArgument": "برداشتن آرگومان {position}",
  "mcp.panel.environmentVariables": "متغیرهای محیطی",
  "mcp.panel.addEnvironmentVariable": "افزودن متغیر محیطی",
  "mcp.panel.environmentVariableKey": "کلید متغیر محیطی {position}",
  "mcp.panel.environmentVariableValue": "مقدار متغیر محیطی {position}",
  "mcp.panel.removeEnvironmentVariable": "برداشتن متغیر محیطی {position}",
  "mcp.panel.passthrough": "عبور متغیرهای محیطی",
  "mcp.panel.addVariable": "افزودن متغیر",
  "mcp.panel.passthroughVariable": "متغیر عبوری {position}",
  "mcp.panel.removePassthroughVariable": "برداشتن متغیر عبوری {position}",
  "mcp.panel.workingDirectory": "پوشه کاری",
  "mcp.panel.workingDirectoryDescription":
    "عامل‌ها و آزمایش اتصال، سرور را اینجا اجرا می‌کنند. برای اینکه این سرور در دسترس همه ارائه‌دهندگان باشد، آن را خالی بگذارید: برخی ارائه‌دهندگان نمی‌توانند پوشه تعیین کنند، پس سروری را که پوشه دارد نادیده می‌گیرند.",
  "mcp.panel.endpointTitle": "نقطه پایانی",
  "mcp.panel.endpointDescription": "همه ارائه‌دهندگان می‌توانند از سرور MCP از نوع HTTP استفاده کنند.",
  "mcp.panel.serverUrl": "URL سرور",
  "mcp.panel.headers": "هدرها",
  "mcp.panel.addHeader": "افزودن هدر",
  "mcp.panel.headerKey": "کلید هدر {position}",
  "mcp.panel.headerValue": "مقدار هدر {position}",
  "mcp.panel.removeHeader": "برداشتن هدر {position}",
  "mcp.panel.key": "کلید",
  "mcp.panel.value": "مقدار",
  "mcp.panel.testTitle": "آزمایش",
  "mcp.panel.testDescription":
    "یک بار با این تنظیمات متصل می‌شود و ابزارهای ارائه‌شده را گزارش می‌دهد. تنظیمات سرور ذخیره نمی‌شود.",
  "mcp.panel.testConnection": "آزمایش اتصال",
  "mcp.panel.notTested": "هنوز آزمایش نشده است.",
  "mcp.panel.signIn": "ورود",
  "mcp.panel.signOut": "خروج",
  "mcp.panel.alreadySignedIn":
    "OpenBot از قبل وارد {name} شده است. برای ورود دوباره، ابتدا «خروج» و سپس «ورود» را انتخاب کنید.",
  "mcp.panel.cancelSignIn": "لغو ورود",
  "mcp.panel.useAddress": "استفاده از این آدرس",
  "mcp.panel.signInTo": "ورود به {name}",
  "mcp.panel.noSignInNeeded": "{name} نیازی به ورود ندارد و همین‌طور کار می‌کند.",
  "mcp.panel.signInAppNeeded":
    "سرور ورود نمی‌تواند OpenBot را به‌عنوان برنامه ثبت کند. برای ورود، یک برنامه ورود در بخش «برنامه ورود» اضافه کنید.",
  "mcp.panel.signInAppNeededTools": {
    one: "سرور پاسخ می‌دهد و {count} ابزار دارد. سرور ورود آن نمی‌تواند OpenBot را به‌عنوان برنامه ثبت کند. برای ورود، یک برنامه ورود در بخش «برنامه ورود» اضافه کنید.",
    other:
      "سرور پاسخ می‌دهد و {count} ابزار دارد. سرور ورود آن نمی‌تواند OpenBot را به‌عنوان برنامه ثبت کند. برای ورود، یک برنامه ورود در بخش «برنامه ورود» اضافه کنید.",
  },
  "mcp.panel.signInWaiting": {
    one: "ورود را در مرورگر خود کامل کنید. OpenBot پس از {count} دقیقه دست از انتظار می‌کشد.",
    other: "ورود را در مرورگر خود کامل کنید. OpenBot پس از {count} دقیقه دست از انتظار می‌کشد.",
  },
  "mcp.panel.addSignInApp": "افزودن برنامه ورود",
  "mcp.panel.appTitle": "برنامه ورود",
  "mcp.panel.appDescription":
    "از یک برنامه OAuth استفاده کنید که نزد ارائه‌دهنده سرور ثبت کرده‌اید. زمانی که سرور نتواند OpenBot را به‌صورت خودکار ثبت کند، از آن استفاده می‌شود. برای اینکه OpenBot خودش ثبت شود، آن را خالی بگذارید.",
  "mcp.panel.appSaveFirst": "ابتدا این سرور را ذخیره کنید. سپس می‌توانید برنامه ورود را اضافه کنید.",
  "mcp.panel.appUrlChanged": "ابتدا URL جدید سرور را ذخیره کنید. برنامه ورود به URL ذخیره‌شده تعلق دارد.",
  "mcp.panel.appLoadFailed": "خواندن برنامه ورود انجام نشد.",
  "mcp.panel.callbackUrl": "URL بازگشت",
  "mcp.panel.callbackUrlDescription": "دقیقاً همین URL را به آدرس‌های تغییر مسیر مجاز برنامه اضافه کنید.",
  "mcp.panel.callbackUrlOnHost":
    "{host} با مرورگر خودش وارد می‌شود، بنابراین این URL روی {host} قرار دارد. دقیقاً همین URL را به آدرس‌های تغییر مسیر مجاز برنامه اضافه کنید.",
  "mcp.panel.callbackUrlUnavailable": "هیچ URL بازگشتی در دسترس نیست.",
  "mcp.panel.copyCallbackUrl": "کپی URL بازگشت",
  "mcp.panel.clientId": "Client ID",
  "mcp.panel.clientSecret": "Client secret",
  "mcp.panel.clientSecretDescription": "اختیاری. فقط برای برنامه‌ای که رمز کلاینت دارد.",
  "mcp.panel.clientSecretSaved": "رمز ذخیره شد. برای جایگزینی، رمز جدیدی وارد کنید.",
  "mcp.panel.clientSecretRemoved": "هنگام ذخیره برنامه، رمز برداشته می‌شود.",
  "mcp.panel.removeClientSecret": "برداشتن رمز",
  "mcp.panel.scopes": "محدوده‌های دسترسی",
  "mcp.panel.scopesDescription": "اختیاری. محدوده‌ها را با فاصله جدا کنید.",
  "mcp.panel.saveApp": "ذخیره برنامه",
  "mcp.panel.removeApp": "برداشتن برنامه",
  "mcp.panel.appSaved": "برنامه ذخیره شد. برای استفاده از آن وارد شوید.",
  "mcp.panel.appRemoved": "برنامه برداشته شد.",
  "mcp.signIn.relayDescription":
    "در مرورگر خود وارد {page} شوید. پس از پایان، OpenBot اطلاعات ورود را به {host} می‌فرستد.",
  "mcp.signIn.relayOpenDescription":
    "در مرورگر خود وارد {page} شوید. پس از پایان، آدرسی را که مرورگر نشان می‌دهد اینجا بچسبانید. سپس OpenBot اطلاعات ورود را به {host} می‌فرستد.",
  "mcp.signIn.relayDeviceDescription":
    "در مرورگر خود وارد {page} شوید و فرآیند را آنجا تمام کنید. {host} خودش ورود را تشخیص می‌دهد.",
  "mcp.signIn.relayOpen": "باز کردن صفحه ورود",
  "mcp.signIn.relayCopy": "کپی لینک",
  "mcp.signIn.relayPasteHint": "اگر مرورگر به OpenBot برنگشت، آدرسی را که نشان می‌دهد کپی کنید و اینجا بچسبانید.",
  "mcp.signIn.relayPasteRequired":
    "OpenBot نمی‌تواند ورود را خودش از مرورگر دریافت کند. پس از پایان، آدرسی را که مرورگر نشان می‌دهد کپی کنید و اینجا بچسبانید.",
  "mcp.signIn.relayAddress": "آدرس مرورگر",
  "mcp.signIn.relaySend": "ارسال",
  "mcp.panel.callbackUrlRelayed":
    "صفحه ورود در مرورگر شما باز می‌شود و OpenBot روی رایانه شما اطلاعات ورود را به {host} می‌فرستد. دقیقاً همین URL را به آدرس‌های تغییر مسیر مجاز برنامه اضافه کنید.",
  "mcp.installLink.title": "افزودن سرور MCP از طریق لینک",
  "mcp.installLink.refusedTitle": "OpenBot نمی‌تواند از این لینک MCP استفاده کند",
  "mcp.installLink.description":
    "یک برنامه خارج از OpenBot این لینک را فرستاده است. OpenBot فرم را پر می‌کند، اما تا وقتی مقادیر را بررسی نکنید و «ذخیره» را انتخاب نکنید چیزی ذخیره نمی‌شود.",
  "mcp.installLink.noServer":
    "شما نمی‌توانید روی سرورهای OpenBot خود سرور MCP اضافه کنید. از یک مدیر سرور درخواست دسترسی کنید.",
  "mcp.installLink.server": "سرور مقصد",
  "mcp.installLink.noticeTitle": "این مقادیر از یک لینک آمده‌اند",
  "mcp.installLink.notice":
    "یک برنامه خارج از OpenBot این نام و آدرس را فرستاده است. پیش از ذخیره آن‌ها را بررسی کنید و فقط سرورهایی را اضافه کنید که به آن‌ها اعتماد دارید.",
  "mcp.installLink.refused.config": "لینک خراب یا ناقص است.",
  "mcp.installLink.refused.name":
    "نام موجود در لینک جا افتاده یا بیش از حد طولانی است، یا OpenBot از قبل از آن استفاده می‌کند.",
  "mcp.installLink.refused.stdio":
    "این لینک از OpenBot می‌خواهد یک دستور اجرا کند. OpenBot از طریق لینک فقط سرورهای MCP از نوع HTTP اضافه می‌کند.",
  "mcp.installLink.refused.transport":
    "سرور از SSE استفاده می‌کند. OpenBot فقط به سرورهای MCP از نوع Streamable HTTP متصل می‌شود.",
  "mcp.installLink.refused.credentials":
    "لینک شامل هدر یا متغیر محیطی است. OpenBot کلید را از لینک دریافت نمی‌کند؛ سرور باید از ورود استفاده کند.",
  "mcp.installLink.refused.url": "آدرس سرور در لینک یک آدرس معتبر http یا https نیست.",
} as const satisfies PartialTranslation<typeof source>;
