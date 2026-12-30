import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/voice";

export const messages = {
  "error.voice.downloadFailed": "دانلود مدل صوتی ممکن نشد. دوباره تلاش کنید.",
  "error.voice.downloadUnreachable":
    "اتصال به huggingface.co برای دانلود مدل صوتی ممکن نشد. اتصال اینترنت و تنظیمات پروکسی را بررسی کنید، سپس دوباره تلاش کنید.",
  "error.voice.downloadDiskSpace": "فضای خالی دیسک برای مدل صوتی کافی نیست. کمی فضا آزاد کنید، سپس دوباره تلاش کنید.",
  "error.voice.downloadDamaged": "فایل دانلودشده مدل صوتی آسیب دیده است. دوباره تلاش کنید.",
  "error.voice.downloadUnavailable": "huggingface.co اکنون نمی‌تواند مدل صوتی را ارسال کند. کمی بعد دوباره تلاش کنید.",
  "error.voice.downloadStopped": "دانلود مدل صوتی متوقف شد.",
  "error.voice.removeBusy": "صبر کنید تا رونویسی صدا به پایان برسد، سپس مدل را بردارید.",
  "error.voice.removeFailed": "برداشتن مدل صوتی ممکن نشد. دوباره تلاش کنید.",
  "error.voice.runtimeUnavailable": "رونویسی محلی صدا در این پلتفرم در دسترس نیست.",
  "error.voice.modelUnavailable": "مدل صوتی در دسترس نیست.",
  "error.voice.transcriptionTimedOut": "مهلت رونویسی صدا به پایان رسید.",
  "error.voice.prepareRequired":
    "رونویسی محلی صدا در دسترس نیست. دستور `bun run voice:prepare` را اجرا کنید و OpenBot را دوباره راه‌اندازی کنید.",
  "error.voice.runtimeLoadFailed":
    "رونویسی محلی صدا نتوانست راه‌اندازی شود. OpenBot را به‌روزرسانی کنید، یا در تنظیمات > صدا یک مدل تایپ صوتی ابری یا سرور صوتی انتخاب کنید.",
  "error.voice.transcriptionFailed": "OpenBot نتوانست این ضبط صدا را رونویسی کند.",
  "error.voice.notUnderstood":
    "OpenBot نتوانست این ضبط صدا را متوجه شود. دوباره صحبت کنید، یا زبان و مدل تشخیص گفتار را در تنظیمات > صدا بررسی کنید.",
  "error.voice.videoModelMissing": "هیچ مدل تشخیص گفتاری برای ضبط صدا در تنظیمات > صدا تنظیم نشده است.",
  "error.voice.videoModelMissingServer":
    "هیچ مدل تشخیص گفتاری روی این سرور تنظیم نشده است. مالک یا مدیر می‌تواند در تنظیمات سرور، در بخش «تشخیص گفتار»، یک مدل تنظیم کند.",
  "error.voice.cloud.keyRequired": "کلید API مربوط به {provider} را در تنظیمات > صدا اضافه کنید.",
  "error.voice.cloud.keyRejected": "{provider} کلید API را نپذیرفت. کلید را در تنظیمات > صدا بررسی کنید.",
  "error.voice.cloud.quotaExceeded": "سهمیه {provider} شما به پایان رسیده است.",
  "error.voice.cloud.rateLimited": "{provider} شلوغ است. لحظه‌ای دیگر دوباره تلاش کنید.",
  "error.voice.cloud.termsRequired": "شرایط ElevenLabs را در حساب ElevenLabs خود بپذیرید، سپس دوباره تلاش کنید.",
  "error.voice.cloud.streamEnded": "جریان تایپ صوتی به پایان رسید. دوباره ضبط کنید.",
  "error.voice.cloud.tooLong": "مدت ضبط بیش از حد طولانی است.",
  "error.voice.cloud.keySaveFailed": "ذخیره کلید API مربوط به {provider} ممکن نشد.",
  "error.voice.speech.runtimeUnavailable": "تولید گفتار محلی در این پلتفرم در دسترس نیست.",
  "error.voice.speech.modelRequired": "مدل گفتار را در تنظیمات > صدا دانلود کنید.",
  "error.voice.speech.timedOut": "مهلت خواندن پاسخ با صدای بلند به پایان رسید.",
  "error.voice.speech.failed": "OpenBot نتوانست پاسخ را با صدای بلند بخواند.",
  "error.voice.speech.providerFailed": "{provider} صدا را ارسال نکرد. دوباره تلاش کنید.",
  "error.voice.speech.providerRefused": "{provider} از ساخت صدا خودداری کرد: {reason}",
  "error.voice.speech.providerUnreachable": "اتصال به {provider} ممکن نشد. اتصال را بررسی کنید.",
  "error.voice.recordingNotKept": "OpenBot نتوانست ضبط صدا را نگه دارد.",
  "error.voice.live.timedOut":
    "صدای زنده Codex به‌موقع شروع نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید، یا برای صحبت صوتی، صدای زنده را در تنظیمات خاموش کنید.",
  "error.voice.live.failed": "صدای زنده متوقف شد: {reason}",
  "error.voice.live.disconnected": "صدای زنده قطع شد.",
  "error.voice.live.connectionLost": "اتصال صدای زنده قطع شد. برای شروع دوباره، میکروفون را از حالت بی‌صدا خارج کنید.",
  "error.voice.live.startFailed":
    "صدای زنده نتوانست شروع شود. کمی بعد دوباره تلاش کنید، یا برای صحبت صوتی، صدای زنده را در تنظیمات خاموش کنید. دلیل: {reason}",
  "error.voice.live.hostFailed":
    "سرور نتوانست صدای زنده را شروع کند. اگر نسخه قدیمی‌تر OpenBot روی آن اجرا می‌شود، از مالکش بخواهید OpenBot را در آن رایانه به‌روزرسانی کند و دوباره تلاش کنید. یا برای صحبت صوتی، صدای زنده را در تنظیمات خاموش کنید.",
  "error.voice.live.signIn": "برای استفاده از صدای زنده، با حساب ChatGPT خود وارد Codex شوید.",
  "error.voice.live.chooseAccount":
    "این حساب ChatGPT نمی‌تواند از صدای زنده استفاده کند. در تنظیمات > صدا، حسابی را انتخاب کنید که طرح آن شامل صدا باشد.",
  "error.voice.live.unavailable":
    "OpenAI نتوانست صدای زنده را شروع کند. مشکل از سمت OpenAI است. کمی بعد دوباره تلاش کنید.",
  "error.voice.live.refused":
    "OpenAI از شروع صدای زنده خودداری کرد. کمی بعد دوباره تلاش کنید، یا برای صحبت صوتی، صدای زنده را در تنظیمات خاموش کنید.",
  "error.voice.live.signInRefused":
    "صدای زنده ورود Codex را نپذیرفت. دوباره وارد Codex شوید و بررسی کنید که طرح ChatGPT شامل صدا باشد، یا برای صحبت صوتی، صدای زنده را در تنظیمات خاموش کنید.",
  "error.voice.live.limited":
    "صدای زنده به محدودیت رسید. کمی بعد دوباره تلاش کنید، یا برای صحبت صوتی، صدای زنده را در تنظیمات خاموش کنید.",
  "error.voice.live.off": "صدای زنده Codex خاموش است. آن را در تنظیمات > صدا روشن کنید.",
  "error.voice.geminiLive.off": "صدای زنده Gemini خاموش است. آن را در تنظیمات > صدا روشن کنید.",
  "error.voice.geminiLive.serverKeyRequired":
    "این سرور کلید API مربوط به Gemini ندارد. مالک یا مدیر آن را در تنظیمات سرور > پیش‌فرض‌های عامل اضافه می‌کند.",
  "error.voice.geminiLive.serverKeyRejected":
    "Google کلید API مربوط به Gemini این سرور را نپذیرفت. مالک یا مدیر آن را در تنظیمات سرور > پیش‌فرض‌های عامل تغییر می‌دهد.",
  "error.voice.geminiLive.unavailable": "این کلید API مربوط به Gemini نمی‌تواند از Gemini 4 Live استفاده کند.",
  "error.voice.geminiLive.failed": "صدای زنده Gemini نتوانست شروع شود: {reason}",
  "error.voice.geminiLive.badAnswer": "Google پاسخی فرستاد که OpenBot نمی‌تواند بخواند. دوباره تلاش کنید.",
  "error.voice.geminiLive.connectionLost":
    "اتصال صدای زنده Gemini قطع شد. برای شروع دوباره، میکروفون را از حالت بی‌صدا خارج کنید.",
  "error.voice.server.routeOff": "سرور صوتی برای این کار تنظیم نشده است. تنظیمات > صدا را بررسی کنید.",
  "error.voice.server.keyRefused": "{host} کلید API را نپذیرفت.",
  "error.voice.server.invalidAnswer": "{host} پاسخی سازگار با OpenAI ارسال نکرد.",
  "error.voice.server.invalidAudio":
    "{host} صدایی فرستاد که OpenBot نمی‌تواند پخش کند. از سروری استفاده کنید که WAV ارسال کند.",
  "error.voice.server.tooLarge": "پاسخ دریافتی از {host} بیش از حد بزرگ است.",
  "error.voice.server.modelUnsupported":
    "{host} نمی‌تواند با {model} رونویسی کند. در تنظیمات > صدا، مدل تایپ صوتی دیگری برای سرور صوتی انتخاب کنید.",
  "error.voice.server.speechModelUnsupported":
    "{host} نمی‌تواند با {model} پاسخ‌ها را با صدای بلند بخواند. در تنظیمات > صدا، مدل دیگری برای پاسخ‌های صوتی سرور صوتی انتخاب کنید.",
  "error.voice.server.noModels": "{host} هیچ مدلی برای تایپ صوتی یا پاسخ‌های صوتی فهرست نمی‌کند. نشانی را بررسی کنید.",
  "error.voice.server.httpsRequired": "iOS اجازه اتصال http:// به {host} را نمی‌دهد. از یک نشانی https:// استفاده کنید.",
  "error.voice.host.preparing": "سرور در حال دانلود مدل تشخیص گفتار خود است. چند دقیقه دیگر دوباره تلاش کنید.",
  "error.voice.host.notSetUp":
    "تشخیص گفتار روی این سرور راه‌اندازی نشده است. از مالکش بخواهید آن را در تنظیمات > صدا راه‌اندازی کند.",
  "error.voice.host.invalidRecording": "ضبط صدا معتبر نیست. دوباره ضبط کنید.",
  "error.voice.host.tooLong": "مدت ضبط بیش از حد طولانی است. 2 دقیقه یا کمتر صحبت کنید.",
} as const satisfies PartialTranslation<typeof source>;
