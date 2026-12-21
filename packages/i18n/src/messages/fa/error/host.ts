import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/host";

export const messages = {
  "error.host.iceServersMissing": "Remote Signal سرورهای ICE را ارائه نکرده است.",
  "error.host.keyRotationUnavailable": "این سرور نمی‌تواند کلید خود را بدون سرویس حساب تغییر دهد.",
  "error.host.keyRotationRefused": "سرویس حساب، کلید سرور جدید را نپذیرفت. کلید فعلی همچنان در حال استفاده است.",
  "error.host.webRtcNotConfigured": "سرویس میزبان WebRTC پیکربندی نشده است.",
  "error.host.runtimeNotInstalled": "زمان اجرا از راه دور دسکتاپ نصب نشده است.",
  "error.host.setupUnavailable": "تنظیم مجوز در دسترس نیست.",
  "error.host.accountChangedDuringUpdate": "هنگام به‌روزرسانی این سرور، حساب وارد شده تغییر کرد.",
  "error.host.nameBeforePublish": "قبل از انتشار نام آن را OpenBot بگذارید.",
  "error.host.memberNotFound": "عضو راه دور وجود ندارد.",
  "error.host.publishBeforeInvite": "قبل از ایجاد دعوت، این OpenBot را عمومی کنید.",
  "error.host.teamAccessUnavailable": "دسترسی تیم شما در دسترس نیست.",
  "error.host.ownerIdentityUnavailable": "هویت مالک میزبان در دسترس نیست.",
  "error.host.reserveAddressFailed": "آدرس عمومی رزرو نشد.",
  "error.host.publishFailed": "این OpenBot منتشر نشد.",
  "error.host.mobileConnectPublishFailed": "این OpenBot نمی‌تواند برای Mobile Connect منتشر شود.",
  "error.host.mobileConnectHostChanged": "میزبان Mobile Connect تغییر کرد. دوباره امتحان کنید.",
  "error.host.mobileConnectHostMismatch": "حساب شما یک کلید متفاوت برای این سرور دارد. دوباره امتحان کنید.",
  "error.host.noServer": "این کامپیوتر هیچ سروری برای تغییر ندارد.",
  "error.host.identityLocalOnly": "نام و لوگوی سرور فقط در رایانه ای که آن را اجرا می کند قابل تغییر است.",
  "error.host.timezoneInvalid": "این منطقه زمانی مشخص نیست.",
  "error.host.signalHomeUnknown": "این سرور سیگنال در دسترس نیست.",
  "error.host.turnLimitInvalid": "این محدودیت تاپیک معتبر نیست.",
  "error.host.agentLimitInvalid": "این محدودیت عامل معتبر نیست.",
  "error.host.maintenanceInterrupted":
    "تعمیر و نگهداری میزبان قطع شده است. قبل از تلاش مجدد، برنامه را بررسی کنید و حالت میزبان را بازنشانی کنید.",
  "error.host.updateFailed":
    "به‌روزرسانی میزبان در طول {phase} انجام نشد. قبل از تنظیم مجدد وضعیت، مالکیت بسته، امضا، وضعیت مستاجر و فضای آزاد دیسک را بررسی کنید.",
  "error.host.tenantsNotIdle": "مستاجران در عرض دو ساعت پنج دقیقه بیکار نماندند.",
  "error.host.tenantShutdownTimeout": "زمان تعطیلی مستاجر به پایان رسیده است. هیچ جایگزینی برنامه شروع نشده است.",
  "error.host.tenantHealthMissing":
    "گزارش‌های سلامتی مستاجران پس از راه‌اندازی مجدد وجود ندارد یا ناسالم است. جلسات مستاجر را قبل از به‌روزرسانی دیگر بررسی کنید.",
  "error.host.sharedInstructionsInvalid": "این متن معتبر نیست یا خیلی طولانی است.",
  "error.host.personalityInvalid": "این سبک پاسخ مشخص نیست.",
} as const satisfies PartialTranslation<typeof source>;
