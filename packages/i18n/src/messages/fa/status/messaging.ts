import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/messaging";

export const messages = {
  "status.messaging.working": "در حال انجام…",
  "status.messaging.queued": "در انتظار پایان درخواست قبلی. پاسخ همین‌جا می‌آید.",
  "status.messaging.busy": "درخواست‌های زیادی در صف هستند. کمی بعد دوباره تلاش کنید.",
  "status.messaging.requestRefused":
    "پیامی از {name} به عامل نرسید، چون درخواست‌های زیادی در صف بودند. وقتی عامل آزاد شد دوباره آن را ارسال کنید.",
  "status.messaging.failed": "OpenBot نتوانست این درخواست را به پایان برساند. جزئیات در میزبان OpenBot است.",
  "status.messaging.stalled":
    "عامل برای مدت طولانی پیشرفتی نداشت؛ بنابراین OpenBot این درخواست را متوقف کرد. پیام را دوباره ارسال کنید.",
  "status.messaging.noAnswer": "OpenBot بدون پاسخ نوشتاری به پایان رسید.",
  "status.messaging.answerNotPosted":
    "عامل کار را تمام کرد، اما OpenBot نتوانست تأیید کند که پاسخ این‌جا منتشر شده است. اگر آن را نمی‌بینید، پیامتان را دوباره ارسال کنید.",
  "status.messaging.answerNotConfirmed":
    "OpenBot نتوانست انتشار این پاسخ را تأیید کند؛ بنابراین ممکن است مخاطب آن را دریافت نکرده باشد.",
  "status.messaging.noAgent": "هنوز عاملی نمی‌تواند این‌جا پاسخ دهد. هماهنگ‌کننده Slack را در OpenBot اضافه کنید.",
  "status.messaging.delegated": "یک هم‌تیمی در حال کار روی آن است. پاسخ همین‌جا می‌آید.",
  "status.messaging.delegatedBehindOtherWork":
    "یک هم‌تیمی پس از پایان کار فعلی خود روی آن کار می‌کند. پاسخ همین‌جا می‌آید.",
  "status.messaging.delegatedTo": "هم‌تیمی {agent} در حال کار روی آن است. پاسخ همین‌جا می‌آید.",
  "status.messaging.delegatedToBusy": "هم‌تیمی {agent} پس از پایان کار فعلی خود روی آن کار می‌کند. پاسخ همین‌جا می‌آید.",
  "status.messaging.stopped": "متوقف شد.",
  "status.messaging.stop": "توقف",
  "status.messaging.approvalTitle": "OpenBot برای ادامه درخواست تأیید دارد.",
  "status.messaging.approvalTitleTeammate": "هم‌تیمی {agent} برای ادامه درخواست تأیید دارد.",
  "status.messaging.approvalCommand": "اجرای یک دستور",
  "status.messaging.approvalFileChange": "تغییر فایل‌ها",
  "status.messaging.approvalPermissions": "دریافت مجوزهای بیشتر",
  "status.messaging.approve": "تأیید",
  "status.messaging.deny": "رد کردن",
  "status.messaging.approvedBy": "تأییدشده توسط {user}.",
  "status.messaging.deniedBy": "ردشده توسط {user}.",
  "status.messaging.answeredOnHost": "در میزبان OpenBot پاسخ داده شد.",
  "status.messaging.requestInactive": "این درخواست دیگر فعال نیست.",
  "status.messaging.onlyRequester": "فقط {user} می‌تواند این کار را انجام دهد. میزبان OpenBot هم می‌تواند پاسخ دهد.",
  "status.messaging.hostOnly": "فقط میزبان OpenBot می‌تواند به این درخواست پاسخ دهد.",
  "status.messaging.filesSkipped": "برخی فایل‌ها ارسال نشدند: {names}.",
  "status.messaging.orchestratorName": "هماهنگ‌کننده Slack",
  "status.messaging.orchestratorTitle": "در Slack پاسخ می‌دهد و از تیم می‌پرسد",
  "status.messaging.discordNoAgent":
    "هنوز عاملی نمی‌تواند این‌جا پاسخ دهد. هماهنگ‌کننده Discord را در OpenBot اضافه کنید.",
  "status.messaging.discordOrchestratorName": "هماهنگ‌کننده Discord",
  "status.messaging.discordOrchestratorTitle": "در Discord پاسخ می‌دهد و از تیم می‌پرسد",
  "status.messaging.integrationsSection": "یکپارچه‌سازی‌ها",
  "status.messaging.signInReceived": "OpenBot نصب Slack را دریافت کرد. می‌توانید این تب را ببندید.",
  "status.messaging.signInUnknown": "OpenBot این نصب Slack را شروع نکرده است. آن را دوباره در OpenBot شروع کنید.",
  "status.messaging.telegramNoAgent":
    "هنوز عاملی نمی‌تواند این‌جا پاسخ دهد. در OpenBot، مسیر فروشگاه > برنامه‌ها > Telegram را باز کنید و روی افزودن عامل کلیک کنید.",
  "status.messaging.telegramLinked":
    "OpenBot به این چت متصل است. برای پرسش از عامل‌ها، {bot} را منشن کنید یا به پیامی از OpenBot پاسخ دهید.",
  "status.messaging.telegramNotLinked":
    "OpenBot به این چت متصل نیست. برای اتصال آن، برنامه OpenBot را باز کنید و به فروشگاه > برنامه‌ها > Telegram بروید. در رایانه، ابتدا «اتصال Telegram» را انتخاب کنید، یا اگر از قبل چت پیوندشده دارید، «پیوند یک چت» را بزنید. سپس «افزودن به گروه» یا «باز کردن چت مستقیم» را انتخاب کنید.",
  "status.messaging.telegramLinkTaken":
    "حساب OpenBot دیگری به این چت متصل است. برای اتصال آن به OpenBot خودتان، ابتدا اتصال آن را در حساب دیگر قطع کنید: فروشگاه > برنامه‌ها > Telegram > قطع اتصال.",
  "status.messaging.telegramLinkLimit":
    "این سرور OpenBot به حداکثر تعداد چت‌های Telegram رسیده است. برای اتصال این چت، چت دیگری را در OpenBot قطع کنید: فروشگاه > برنامه‌ها > Telegram.",
  "status.messaging.telegramLinkExpired":
    "این لینک منقضی شده یا قبلاً استفاده شده است. در OpenBot به فروشگاه > برنامه‌ها > Telegram بروید. در رایانه، ابتدا «اتصال Telegram» را انتخاب کنید، یا اگر از قبل چت پیوندشده دارید، «پیوند یک چت» را بزنید. سپس دوباره «باز کردن چت مستقیم» یا «افزودن به گروه» را انتخاب کنید.",
  "status.messaging.telegramLinkFailed":
    "OpenBot نتوانست این چت را متصل کند. چند دقیقه صبر کنید. سپس در OpenBot به فروشگاه > برنامه‌ها > Telegram بروید. در رایانه، ابتدا «اتصال Telegram» را انتخاب کنید، یا اگر از قبل چت پیوندشده دارید، «پیوند یک چت» را بزنید. بعد دوباره «افزودن به گروه» یا «باز کردن چت مستقیم» را انتخاب کنید.",
  "status.messaging.telegramLinkRefusedGroup":
    "OpenBot نتوانست این گروه را متصل کند. علت‌های احتمالی: لینک منقضی شده، سرور OpenBot به حداکثر تعداد چت‌ها رسیده، یا حساب OpenBot دیگری به این گروه متصل است. در OpenBot به فروشگاه > برنامه‌ها > Telegram بروید. در رایانه، ابتدا «اتصال Telegram» را انتخاب کنید، یا اگر از قبل چت پیوندشده دارید، «پیوند یک چت» را بزنید. سپس دوباره «افزودن به گروه» را انتخاب کنید.",
  "status.messaging.telegramOrchestratorName": "هماهنگ‌کننده Telegram",
  "status.messaging.telegramOrchestratorTitle": "در Telegram پاسخ می‌دهد و از تیم می‌پرسد",
  "status.messaging.whatsappGroupFailed": "نتوانستم درخواست شما را انجام دهم.",
  "status.messaging.whatsappNoAgent":
    "هنوز عاملی نمی‌تواند این‌جا پاسخ دهد. هماهنگ‌کننده WhatsApp را در OpenBot اضافه کنید.",
  "status.messaging.whatsappApprovalMenu": "برای تأیید عدد 1 و برای رد کردن عدد 2 را پاسخ دهید.",
  "status.messaging.whatsappStopMenu": "برای توقف، عبارت stop را پاسخ دهید.",
  "status.messaging.whatsappQuotedMedia": "پیوست",
  "status.messaging.whatsappPairingCode":
    "این شماره فقط به افرادی پاسخ می‌دهد که مالک آن اجازه داده است. این کد را به مالک بدهید: {code}",
  "status.messaging.whatsappPairingApproved": "اکنون می‌توانید به این شماره درخواست بفرستید.",
  "status.messaging.whatsappOwnChat": "پیام به خودتان",
  "status.messaging.whatsappWelcomeOwn":
    "👋 *OpenBot متصل شد*\n\nاین‌جا بنویسید تا از عامل‌هایتان بپرسید. هماهنگ‌کننده WhatsApp پاسخ می‌دهد یا کار را به عامل مناسب می‌سپارد.\n\nبرای توقف یک درخواست، *stop* بفرستید.",
  "status.messaging.whatsappWelcomeDedicated":
    "👋 *OpenBot متصل شد*\n\nافرادی که در OpenBot مجاز می‌کنید اکنون می‌توانند به این شماره پیام دهند. افراد جدید یک کد دریافت می‌کنند؛ آن را در OpenBot در بخش «درخواست‌ها» تأیید کنید.\n\nبرای توقف یک درخواست، *stop* بفرستید.",
  "status.messaging.whatsappOtherOpenBot":
    "یک OpenBot دیگر به این شماره WhatsApp پیوند داده شده است؛ بنابراین ممکن است دو پاسخ دریافت کنید. برای رفع این مشکل، در WhatsApp تلفن خود بخش «دستگاه‌های پیوندشده» را باز کنید و از آن OpenBot که استفاده نمی‌کنید خارج شوید.",
  "status.messaging.whatsappPaused":
    "OpenBot به مدت 10 دقیقه پاسخ‌گویی در این‌جا را متوقف کرد: پیام‌های زیادی در زمان کوتاه دریافت شد. اگر OpenBot دیگری به این شماره پیوند داده شده، در WhatsApp تلفن خود بخش «دستگاه‌های پیوندشده» را باز کنید و از آن OpenBot که استفاده نمی‌کنید خارج شوید.",
  "status.messaging.whatsappNotDelivered": "WhatsApp این پاسخ را نپذیرفت؛ بنابراین مخاطب آن را دریافت نکرد.",
  "status.messaging.whatsappPartlyDelivered":
    "WhatsApp همه این پاسخ را نپذیرفت؛ بنابراین مخاطب فقط بخشی از آن را دریافت کرد.",
  "status.messaging.whatsappOrchestratorName": "هماهنگ‌کننده WhatsApp",
  "status.messaging.whatsappOrchestratorTitle": "در WhatsApp پاسخ می‌دهد و از تیم می‌پرسد",
} as const satisfies PartialTranslation<typeof source>;
