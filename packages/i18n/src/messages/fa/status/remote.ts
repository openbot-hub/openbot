import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/remote";

export const messages = {
  "status.remote.setupMacOnly": "راه‌اندازی مجوزها در macOS در دسترس است.",
  "status.remote.setupInstallHost": "بخش میزبان دسکتاپ از راه دور را نصب کنید و سپس دوباره بررسی کنید.",
  "status.remote.setupUpdateRuntime": "برای بررسی مجوزهای macOS، محیط اجرای دسکتاپ از راه دور را به‌روزرسانی کنید.",
  "status.remote.setupCheckFailed":
    "Sunshine نتوانست بررسی مجوزها را کامل کند. نشست میزبان را بررسی کنید و دوباره تلاش کنید.",
  "status.remote.setupServiceFailed":
    "سرویس دسکتاپ از راه دور راه‌اندازی نشد. بررسی کنید که این کاربر macOS یک نشست گرافیکی فعال داشته باشد.",
  "status.remote.connectingSunshine": "در حال اتصال از طریق Sunshine…",
  "status.remote.switchingMonitor": "در حال جابه‌جایی نمایشگر اشتراکی…",
  "status.remote.controlConnected": "کنترل از راه دور متصل شد.",
  "status.remote.controlFailed": "کنترل از راه دور ناموفق بود.",
  "status.remote.stagePreferences": "در حال بارگذاری ترجیحات محلی چت: {reason}",
  "status.remote.stageConnection": "در حال اتصال به دسکتاپ: {reason}",
  "status.remote.stageCompatibility": "در حال بررسی سازگاری دسکتاپ: {reason}",
  "status.remote.stageAgents": "در حال بارگذاری عامل‌ها: {reason}",
  "status.remote.stageReads": "در حال بارگذاری وضعیت خوانده‌شدن: {reason}",
  "status.remote.suspendedDetail": "پیش از اتصال، OpenBot Mobile یا برنامه دسکتاپ را به‌روزرسانی کنید.\n{detail}",
  "status.remote.cooldownDetail":
    "اتصال پس از {limit} تلاش ناموفق بود. تلاش دوباره تا {minutes}:{seconds} دیگر.\n{detail}",
  "status.remote.cooldown": "اتصال پس از {limit} تلاش ناموفق بود. تلاش دوباره تا {minutes}:{seconds} دیگر.",
  "status.remote.connectionLostDetail": {
    one: "اتصال قطع شد. تلاش دوباره تا {count} ثانیه دیگر.\n{detail}",
    other: "اتصال قطع شد. تلاش دوباره تا {count} ثانیه دیگر.\n{detail}",
  },
  "status.remote.connectionLost": {
    one: "اتصال قطع شد. تلاش دوباره تا {count} ثانیه دیگر.",
    other: "اتصال قطع شد. تلاش دوباره تا {count} ثانیه دیگر.",
  },
  "status.remote.attemptFailedDetail": {
    one: "تلاش برای اتصال ناموفق بود. تلاش دوباره تا {count} ثانیه دیگر.\n{detail}",
    other: "تلاش برای اتصال ناموفق بود. تلاش دوباره تا {count} ثانیه دیگر.\n{detail}",
  },
  "status.remote.attemptFailed": {
    one: "تلاش برای اتصال ناموفق بود. تلاش دوباره تا {count} ثانیه دیگر.",
    other: "تلاش برای اتصال ناموفق بود. تلاش دوباره تا {count} ثانیه دیگر.",
  },
  "status.remote.reconnectingDetail": {
    one: "در حال اتصال دوباره {attempt}/{count}\n{detail}",
    other: "در حال اتصال دوباره {attempt}/{count}\n{detail}",
  },
  "status.remote.reconnecting": {
    one: "در حال اتصال دوباره {attempt}/{count}",
    other: "در حال اتصال دوباره {attempt}/{count}",
  },
  "status.remote.messageCut":
    "[{size} MB از این پیام در این دستگاه نمایش داده نمی‌شود. برای خواندن کامل آن، آن را روی رایانه‌ای که سرور را اجرا می‌کند باز کنید.]",
} as const satisfies PartialTranslation<typeof source>;
