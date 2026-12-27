import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/host";

export const messages = {
  "error.host.iceServersMissing": "Signal از راه دور سرورهای ICE را ارائه نکرده است.",
  "error.host.keyRotationUnavailable": "این سرور نمی‌تواند بدون سرویس حساب، کلید خود را تغییر دهد.",
  "error.host.keyRotationRefused": "سرویس حساب کلید جدید سرور را نپذیرفت. کلید فعلی همچنان فعال می‌ماند.",
  "error.host.webRtcNotConfigured": "سرویس میزبان WebRTC پیکربندی نشده است.",
  "error.host.runtimeNotInstalled": "محیط اجرای دسکتاپ از راه دور نصب نشده است.",
  "error.host.setupUnavailable": "راه‌اندازی مجوزها در دسترس نیست.",
  "error.host.accountChangedDuringUpdate": "حساب واردشده در حین به‌روزرسانی این سرور تغییر کرد.",
  "error.host.nameBeforePublish": "پیش از انتشار این OpenBot، نامی برای آن انتخاب کنید.",
  "error.host.memberNotFound": "عضو از راه دور وجود ندارد.",
  "error.host.publishBeforeInvite": "پیش از ایجاد دعوت‌نامه، این OpenBot را عمومی کنید.",
  "error.host.teamAccessUnavailable": "دسترسی تیمی شما در دسترس نیست.",
  "error.host.ownerIdentityUnavailable": "هویت مالک میزبان در دسترس نیست.",
  "error.host.reserveAddressFailed": "رزرو نشانی عمومی انجام نشد.",
  "error.host.publishFailed": "انتشار این OpenBot انجام نشد.",
  "error.host.mobileConnectPublishFailed": "انتشار این OpenBot برای Mobile Connect انجام نشد.",
  "error.host.mobileConnectHostChanged": "میزبان Mobile Connect تغییر کرد. دوباره تلاش کنید.",
  "error.host.mobileConnectHostMismatch": "حساب شما کلید متفاوتی برای این سرور دارد. دوباره تلاش کنید.",
  "error.host.noServer": "این رایانه سروری برای تغییر ندارد.",
  "error.host.identityLocalOnly": "نام و لوگوی سرور فقط روی رایانه‌ای که آن را اجرا می‌کند قابل تغییر است.",
  "error.host.timezoneInvalid": "این منطقه زمانی شناخته‌شده نیست.",
  "error.host.signalHomeUnknown": "این سرور Signal در دسترس نیست.",
  "error.host.turnLimitInvalid": "این محدودیت رشته معتبر نیست.",
  "error.host.agentLimitInvalid": "این محدودیت عامل معتبر نیست.",
  "error.host.maintenanceInterrupted":
    "نگهداری میزبان متوقف شد. پیش از تلاش دوباره، برنامه را بررسی کرده و وضعیت میزبان را بازنشانی کنید.",
  "error.host.updateFailed":
    "به‌روزرسانی میزبان در مرحله {phase} ناموفق بود. پیش از بازنشانی وضعیت، مالکیت بسته، امضای آن، وضعیت مستأجرها و فضای آزاد دیسک را بررسی کنید.",
  "error.host.tenantsNotIdle": "مستأجرها در طول دو ساعت به مدت پنج دقیقه بدون فعالیت باقی نماندند.",
  "error.host.tenantShutdownTimeout": "زمان خاموش شدن مستأجرها به پایان رسید. جایگزینی برنامه آغاز نشد.",
  "error.host.tenantHealthMissing":
    "گزارش‌های سلامت مستأجرها پس از راه‌اندازی مجدد وجود ندارند یا ناسالم هستند. پیش از به‌روزرسانی بعدی، نشست‌های مستأجرها را بررسی کنید.",
  "error.host.sharedInstructionsInvalid": "این متن معتبر نیست یا بیش از حد طولانی است.",
  "error.host.personalityInvalid": "این سبک پاسخ‌گویی شناخته‌شده نیست.",
} as const satisfies PartialTranslation<typeof source>;
