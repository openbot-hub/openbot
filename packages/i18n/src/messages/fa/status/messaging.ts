import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/messaging";

export const messages = {
  "status.messaging.working": "در حال انجام…",
  "status.messaging.queued": "در انتظار تکمیل درخواست قبلی پاسخ اینجا می آید.",
  "status.messaging.busy": "درخواست‌های زیادی در انتظار است. بعداً دوباره امتحان کنید.",
  "status.messaging.requestRefused":
    "پیامی از طرف {name} به عامل نرسید زیرا درخواست‌های زیادی در انتظار بود. وقتی عامل آزاد شد دوباره ارسال کنید.",
  "status.messaging.failed": "OpenBot نتوانست این درخواست را تکمیل کند. میزبان OpenBot جزئیات را دارد.",
  "status.messaging.stalled":
    "عامل برای مدت طولانی هیچ پیشرفتی نشان نداد، بنابراین OpenBot به این درخواست پایان داد. دوباره پیام را ارسال کنید.",
  "status.messaging.noAnswer": "OpenBot بدون پاسخ کتبی به پایان رسید.",
  "status.messaging.noAgent": "هنوز هیچ عامل ای نمی‌تواند در اینجا پاسخ دهد. ارکستراتور Slack را در OpenBot اضافه کنید.",
  "status.messaging.delegated": "یک هم تیمی روی آن کار می کند. پاسخ اینجا می آید.",
  "status.messaging.delegatedBehindOtherWork":
    "یک هم تیمی پس از اتمام کار فعلی خود، آن را شروع می کند. پاسخ اینجا می آید.",
  "status.messaging.delegatedTo": "هم تیمی {agent} روی آن کار می کند. پاسخ اینجا می آید.",
  "status.messaging.delegatedToBusy": "هم تیمی {agent} پس از اتمام کار فعلی خود، آن را شروع می کند. پاسخ اینجا می آید.",
  "status.messaging.stopped": "متوقف شد.",
  "status.messaging.stop": "توقف",
  "status.messaging.approvalTitle": "OpenBot برای ادامه درخواست تأییدیه می‌کند.",
  "status.messaging.approvalTitleTeammate": "هم تیمی {agent} برای ادامه درخواست تأییدیه می کند.",
  "status.messaging.approvalCommand": "یک دستور را اجرا کنید",
  "status.messaging.approvalFileChange": "فایل‌ها را تغییر دهید",
  "status.messaging.approvalPermissions": "مجوزهای بیشتری دریافت کنید",
  "status.messaging.approve": "تأیید",
  "status.messaging.deny": "رد کردن",
  "status.messaging.approvedBy": "تایید شده توسط {user}.",
  "status.messaging.deniedBy": "توسط {user} تکذیب شد.",
  "status.messaging.answeredOnHost": "در هاست OpenBot پاسخ داده شد.",
  "status.messaging.requestInactive": "این درخواست دیگر فعال نیست.",
  "status.messaging.onlyRequester": "فقط {user} می تواند این کار را انجام دهد. هاست OpenBot نیز می تواند پاسخ دهد.",
  "status.messaging.hostOnly": "فقط میزبان OpenBot می تواند به این درخواست پاسخ دهد.",
  "status.messaging.filesSkipped": "برخی از فایل‌ها ارسال نشد: {names}.",
  "status.messaging.orchestratorName": "هماهنگ‌کنندهٔ Slack",
  "status.messaging.orchestratorTitle": "در Slack پاسخ می‌دهد و از تیم سؤال می‌کند",
  "status.messaging.discordNoAgent":
    "هنوز هیچ عامل ای نمی‌تواند در اینجا پاسخ دهد. ارکستراتور Discord را در OpenBot اضافه کنید.",
  "status.messaging.discordOrchestratorName": "هماهنگ‌کنندهٔ Discord",
  "status.messaging.discordOrchestratorTitle": "در Discord پاسخ می‌دهد و از تیم سؤال می‌کند",
  "status.messaging.integrationsSection": "ادغام‌ها",
  "status.messaging.signInReceived": "OpenBot نصب Slack را دریافت کرد. می توانید این برگه را ببندید.",
  "status.messaging.signInUnknown": "OpenBot این نصب Slack را شروع نکرد. آن را دوباره در OpenBot شروع کنید.",
  "status.messaging.telegramNoAgent":
    "هنوز هیچ عامل ای نمی‌تواند در اینجا پاسخ دهد. در OpenBot، Marketplace > Apps > Telegram را باز کنید و روی Add agent کلیک کنید.",
  "status.messaging.telegramLinked":
    "OpenBot به این چت متصل است. {bot} را ذکر کنید یا به پیام OpenBot پاسخ دهید تا از عامل‌ها سوال کنید.",
  "status.messaging.telegramNotLinked":
    "OpenBot به این چت متصل نیست. برای اتصال آن، برنامه OpenBot را باز کنید، به Marketplace → Apps → Telegram بروید و افزودن به یک گروه یا باز کردن یک چت مستقیم را انتخاب کنید.",
  "status.messaging.telegramLinkTaken":
    "یک حساب دیگر OpenBot به این چت متصل است. برای اتصال آن به OpenBot خود، ابتدا آن را در حساب دیگر قطع کنید: Marketplace → Apps → Telegram → Disconnect.",
  "status.messaging.telegramLinkLimit":
    "این سرور OpenBot دارای حداکثر تعداد چت Telegram است. برای اتصال این گپ، یک چت دیگر را در OpenBot قطع کنید: Marketplace → Apps → Telegram.",
  "status.messaging.telegramLinkExpired":
    "این پیوند منقضی شده یا قبلاً استفاده شده است. در OpenBot، به بازار ← برنامه‌ها ← Telegram بروید و باز کردن گپ مستقیم یا افزودن به یک گروه را دوباره انتخاب کنید.",
  "status.messaging.telegramLinkFailed":
    "OpenBot نتوانست این چت را متصل کند. چند دقیقه صبر کنید. سپس، در OpenBot، به Marketplace → Apps → Telegram بروید و گزینه Add to a group یا Open a direct chat را دوباره انتخاب کنید.",
  "status.messaging.telegramLinkRefusedGroup":
    "OpenBot نتوانست این گروه را متصل کند. دلایل احتمالی: پیوند منقضی شده است، سرور OpenBot دارای حداکثر تعداد چت است، یا یک حساب دیگر OpenBot به این گروه متصل است. در OpenBot، به Marketplace → Apps → Telegram بروید و دوباره Add to a group را انتخاب کنید.",
  "status.messaging.telegramOrchestratorName": "هماهنگ‌کنندهٔ Telegram",
  "status.messaging.telegramOrchestratorTitle": "در Telegram پاسخ می‌دهد و از تیم سؤال می‌کند",
  "status.messaging.whatsappGroupFailed": "من نتوانستم درخواست شما را تکمیل کنم.",
  "status.messaging.whatsappNoAgent":
    "هنوز هیچ عامل ای نمی‌تواند در اینجا پاسخ دهد. ارکستراتور WhatsApp را در OpenBot اضافه کنید.",
  "status.messaging.whatsappApprovalMenu": "1 برای تأیید یا 2 برای رد پاسخ دهید.",
  "status.messaging.whatsappStopMenu": "پاسخ توقف به توقف.",
  "status.messaging.whatsappPairingCode":
    "این شماره فقط به افرادی پاسخ می دهد که صاحب آن اجازه داده است. به مالک این کد را بدهید: {code}",
  "status.messaging.whatsappPairingApproved": "اکنون می توانید درخواست‌ها را به این شماره ارسال کنید.",
  "status.messaging.whatsappOwnChat": "به خودت پیام بده",
  "status.messaging.whatsappWelcomeOwn":
    "👋 * OpenBot متصل است* \n \n اینجا بنویسید تا از عامل‌ها خود سوال کنید. ارکستراتور WhatsApp پاسخ می دهد، یا کار را به عامل مناسب می دهد. \n \n برای توقف درخواست، *stop* را ارسال کنید.",
  "status.messaging.whatsappWelcomeDedicated":
    "👋 * OpenBot متصل است* \n \n افرادی که در OpenBot اجازه می دهید اکنون می توانند به این شماره بنویسند. یک شخص جدید یک کد دریافت می کند: آن را در OpenBot در بخش درخواست‌ها تأیید کنید. \n \n برای توقف درخواست، *stop* را ارسال کنید.",
  "status.messaging.whatsappOtherOpenBot":
    "OpenBot دیگر به این شماره WhatsApp پیوند داده شده است، بنابراین می توانید دو پاسخ دریافت کنید. برای رفع این مشکل، دستگاه‌های Linked را در WhatsApp در تلفن خود باز کنید و OpenBot را که استفاده نمی کنید از سیستم خارج شوید.",
  "status.messaging.whatsappPaused":
    "OpenBot به مدت 10 دقیقه در اینجا پاسخ نمی‌دهد: پیام‌های زیادی در مدت کوتاهی ارسال شد. اگر OpenBot دیگری به این شماره پیوند داده شده است، دستگاه‌های Linked را در WhatsApp در تلفن خود باز کنید و OpenBot را که استفاده نمی کنید از سیستم خارج شوید.",
  "status.messaging.whatsappNotDelivered": "WhatsApp این پاسخ را نپذیرفت، بنابراین شخص آن را دریافت نکرد.",
  "status.messaging.whatsappPartlyDelivered":
    "WhatsApp همه این پاسخ را نپذیرفت، بنابراین شخص تنها بخشی از آن را دریافت کرد.",
  "status.messaging.whatsappOrchestratorName": "هماهنگ‌کنندهٔ WhatsApp",
  "status.messaging.whatsappOrchestratorTitle": "در WhatsApp پاسخ می‌دهد و از تیم سؤال می‌کند",
} as const satisfies PartialTranslation<typeof source>;
