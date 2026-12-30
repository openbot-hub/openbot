import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/shared";

export const messages = {
  "mobile.shared.crop.choose": "انتخاب",
  "mobile.shared.crop.label": "برش عکس",
  "mobile.shared.crop.hint": "برای جابه‌جایی عکس بکشید. برای تغییر اندازه با دو انگشت جمع یا باز کنید.",
  "mobile.shared.splash.loading": "در حال بارگذاری حساب",
  "mobile.shared.photo.openFailed": "باز کردن این عکس انجام نشد. دوباره تلاش کنید.",
  "mobile.shared.photo.tooLarge": "OpenBot نتوانست حجم این عکس را به‌اندازه کافی کم کند. عکس ساده‌تری انتخاب کنید.",
  "mobile.shared.save.changes": "ذخیره تغییرات",
  "mobile.shared.permission.openSettings": "باز کردن تنظیمات",
  "mobile.shared.permission.notNow": "اکنون نه",
  "mobile.shared.permission.camera.title": "دسترسی به دوربین خاموش است",
  "mobile.shared.permission.camera.body": "برای اسکن کدها و گرفتن عکس، دوربین را برای OpenBot در تنظیمات روشن کنید.",
  "mobile.shared.permission.microphone.title": "میکروفون خاموش است",
  "mobile.shared.permission.microphone.body":
    "برای تایپ صوتی و صحبت کردن، میکروفون را برای OpenBot در تنظیمات روشن کنید.",
  "mobile.shared.permission.photos.title": "دسترسی به عکس‌ها خاموش است",
  "mobile.shared.permission.photos.body":
    "برای ذخیره و پیوست کردن عکس‌ها، دسترسی به عکس‌ها را برای OpenBot در تنظیمات روشن کنید.",
  "mobile.shared.permission.notifications.title": "اعلان‌ها خاموش هستند",
  "mobile.shared.permission.notifications.body":
    "برای دریافت پاسخ‌ها و درخواست‌ها، اعلان‌ها را برای OpenBot در تنظیمات روشن کنید.",
  "mobile.shared.permission.location.title": "دسترسی به موقعیت مکانی خاموش است",
  "mobile.shared.permission.location.body":
    "برای اشتراک‌گذاری موقعیت مکانی خود، دسترسی به موقعیت مکانی را برای OpenBot در تنظیمات روشن کنید.",
  "mobile.shared.unavailable.permissionTitle": "برای نقش شما در دسترس نیست",
  "mobile.shared.unavailable.permissionBody": "از مالک یا مدیر این سرور بخواهید.",
  "mobile.shared.unavailable.updateTitle": "این سرور نیاز به به‌روزرسانی دارد",
  "mobile.shared.unavailable.updateBody":
    "برای استفاده از این بخش روی تلفن خود، OpenBot را روی این سرور به‌روزرسانی کنید.",
  "mobile.shared.unavailable.offlineTitle": "این سرور آفلاین است",
  "mobile.shared.unavailable.offlineBody": "هنگام اتصال سرور نمایش داده می‌شود.",
} as const satisfies PartialTranslation<typeof source>;
