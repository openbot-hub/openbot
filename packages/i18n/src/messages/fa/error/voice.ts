import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/voice";

export const messages = {
  "error.voice.downloadFailed": "مدل صوتی دانلود نشد. دوباره امتحان کنید.",
  "error.voice.downloadUnreachable":
    "برای دانلود مدل صوتی به huggingface.co متصل نشد. اتصال اینترنت و تنظیمات پروکسی را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.voice.downloadDiskSpace":
    "فضای دیسک آزاد کافی برای مدل صوتی وجود ندارد. مقداری فضا خالی کنید، سپس دوباره امتحان کنید.",
  "error.voice.downloadDamaged": "دانلود مدل صوتی آسیب دیده بود. دوباره امتحان کنید.",
  "error.voice.downloadUnavailable":
    "huggingface.co نمی‌تواند مدل صوتی را در حال حاضر ارسال کند. بعداً دوباره امتحان کنید.",
  "error.voice.downloadStopped": "دانلود مدل صوتی متوقف شد.",
  "error.voice.removeBusy": "صبر کنید تا رونویسی صدا به پایان برسد، سپس مدل را بردارید.",
  "error.voice.removeFailed": "مدل صوتی حذف نشد. دوباره امتحان کنید.",
  "error.voice.runtimeUnavailable": "رونویسی صدای محلی در این پلتفرم در دسترس نیست.",
  "error.voice.modelUnavailable": "مدل صدا در دسترس نیست.",
  "error.voice.transcriptionTimedOut": "زمان رونویسی صدا تمام شد.",
  "error.voice.prepareRequired":
    "رونویسی صدای محلی در دسترس نیست. `bun run voice:prepare` را اجرا کنید و OpenBot را مجددا راه‌اندازی کنید.",
  "error.voice.runtimeLoadFailed":
    "رونویسی صدای محلی شروع نشد. OpenBot را به‌روزرسانی کنید، یا یک مدل دیکته ابری یا یک سرور صوتی را در تنظیمات → Voice انتخاب کنید.",
  "error.voice.transcriptionFailed": "OpenBot نتوانست این فایل صوتی را به متن تبدیل کند.",
  "error.voice.notUnderstood":
    "OpenBot نتوانست این ضبط را درک کند. دوباره صحبت کنید یا زبان و مدل تشخیص گفتار را در تنظیمات ← صدا بررسی کنید.",
  "error.voice.videoModelMissing": "هیچ مدل تشخیص گفتار برای ضبط‌ها در تنظیمات → صدا تنظیم نشده است.",
  "error.voice.videoModelMissingServer":
    "هیچ مدل تشخیص گفتار در این سرور تنظیم نشده است. یک مالک یا یک سرپرست می تواند یک مدل را در تنظیمات سرور در تشخیص گفتار تنظیم کند.",
  "error.voice.cloud.keyRequired": "کلید {provider} API خود را در تنظیمات → صدا اضافه کنید.",
  "error.voice.cloud.keyRejected": "{provider} کلید API را قبول نکرد. کلید را در تنظیمات → صدا بررسی کنید.",
  "error.voice.cloud.quotaExceeded": "سهمیه {provider} شما تمام شده است.",
  "error.voice.cloud.rateLimited": "{provider} مشغول است. یک لحظه دیگر دوباره امتحان کنید.",
  "error.voice.cloud.termsRequired": "شرایط ElevenLabs را در حساب ElevenLabs خود بپذیرید، سپس دوباره امتحان کنید.",
  "error.voice.cloud.streamEnded": "جریان دیکته به پایان رسید. دوباره ضبط کن",
  "error.voice.cloud.tooLong": "ضبط خیلی طولانی است.",
  "error.voice.cloud.keySaveFailed": "کلید {provider} API ذخیره نشد.",
  "error.voice.speech.runtimeUnavailable": "گفتار محلی در این پلت فرم در دسترس نیست.",
  "error.voice.speech.modelRequired": "مدل گفتار را در تنظیمات → Voice دانلود کنید.",
  "error.voice.speech.timedOut": "زمان خواندن پاسخ با صدای بلند تمام شد.",
  "error.voice.speech.failed": "OpenBot نتوانست پاسخ را با صدای بلند بخواند.",
  "error.voice.speech.providerFailed": "{provider} صدا را ارسال نکرد. دوباره امتحان کنید.",
  "error.voice.speech.providerRefused": "{provider} از ساختن صدا خودداری کرد: {reason}",
  "error.voice.speech.providerUnreachable": "نمی توان به {provider} متصل شد. اتصال را بررسی کنید.",
  "error.voice.recordingNotKept": "OpenBot نتوانست صدای ضبط شده را حفظ کند.",
  "error.voice.live.timedOut": "صدای زنده Codex به موقع شروع نشد. دوباره امتحان کنید.",
  "error.voice.live.failed": "صدای زنده متوقف شد: {reason}",
  "error.voice.live.disconnected": "صدای زنده قطع شد.",
  "error.voice.live.connectionLost": "صدای زنده ارتباط خود را از دست داد. برای شروع دوباره میکروفون را خاموش کنید.",
  "error.voice.live.startFailed":
    "صدای زنده شروع نشد. بعداً دوباره امتحان کنید یا صدای زنده را در تنظیمات خاموش کنید تا با صدا صحبت کنید. دلیل: {reason}",
  "error.voice.live.hostFailed":
    "سرور نمی‌تواند صدای زنده را شروع کند. اگر نسخه قدیمی OpenBot را اجرا می کند، از مالک آن بخواهید OpenBot را در آن رایانه به‌روز کند، سپس دوباره امتحان کنید. یا صدای زنده را در تنظیمات خاموش کنید تا با صدا صحبت کنید.",
  "error.voice.live.signIn": "برای استفاده از صدای زنده، با حساب ChatGPT خود وارد Codex شوید.",
  "error.voice.live.chooseAccount":
    "این حساب ChatGPT نمی‌تواند از صدای زنده استفاده کند. در تنظیمات ← صدا، حسابی را انتخاب کنید که طرح آن شامل صدا باشد.",
  "error.voice.live.unavailable":
    "OpenAI نتوانست صدای زنده را شروع کند. مشکل در سمت OpenAI است. بعداً دوباره امتحان کنید.",
  "error.voice.live.refused":
    "OpenAI از شروع صدای زنده امتناع کرد. بعداً دوباره امتحان کنید یا صدای زنده را در تنظیمات خاموش کنید تا با صدا صحبت کنید.",
  "error.voice.live.off": "صدای زنده Codex خاموش است. آن را در تنظیمات → صدا روشن کنید.",
  "error.voice.geminiLive.off": "صدای زنده Gemini خاموش است. آن را در تنظیمات → صدا روشن کنید.",
  "error.voice.geminiLive.serverKeyRequired":
    "این سرور کلید Gemini API ندارد. یک مالک یا مدیر آن را در تنظیمات سرور → پیش‌فرض‌های عامل اضافه می کند.",
  "error.voice.geminiLive.serverKeyRejected":
    "Google کلید Gemini API این سرور را نپذیرفت. یک مالک یا مدیر آن را در تنظیمات سرور → پیش‌فرض‌های عامل تغییر می دهد.",
  "error.voice.geminiLive.unavailable": "این کلید Gemini API نمی‌تواند از Gemini 4 Live استفاده کند.",
  "error.voice.geminiLive.failed": "صدای زنده Gemini شروع نشد: {reason}",
  "error.voice.geminiLive.badAnswer":
    "Google پاسخی را ارسال کرد که OpenBot قادر به خواندن آن نیست. دوباره امتحان کنید.",
  "error.voice.geminiLive.connectionLost":
    "صدای زنده Gemini اتصال خود را قطع کرد. برای شروع دوباره میکروفون را خاموش کنید.",
  "error.voice.server.routeOff": "سرور صوتی برای این کار تنظیم نشده است. تنظیمات → صدا را بررسی کنید.",
  "error.voice.server.keyRefused": "{host} کلید API را رد کرد.",
  "error.voice.server.invalidAnswer": "{host} پاسخ سازگار با OpenAI ارسال نکرد.",
  "error.voice.server.invalidAudio":
    "{host} صدایی را ارسال کرد که OpenBot نمی‌تواند پخش کند. از سروری استفاده کنید که WAV می فرستد.",
  "error.voice.server.tooLarge": "پاسخ {host} خیلی بزرگ است.",
  "error.voice.server.modelUnsupported":
    "{host} نمی‌تواند با {model} رونویسی کند. در تنظیمات ← صدا، مدل دیکته متفاوتی را برای سرور صوتی انتخاب کنید.",
  "error.voice.host.preparing": "سرور در حال دانلود مدل تشخیص گفتار خود است. چند دقیقه دیگر دوباره امتحان کنید.",
  "error.voice.host.notSetUp":
    "تشخیص گفتار در این سرور تنظیم نشده است. از مالک آن بخواهید آن را در تنظیمات → صدا تنظیم کند.",
  "error.voice.host.invalidRecording": "ضبط معتبر نیست. دوباره ضبط کن",
  "error.voice.host.tooLong": "ضبط خیلی طولانی است. 2 دقیقه یا کمتر صحبت کنید.",
} as const satisfies PartialTranslation<typeof source>;
