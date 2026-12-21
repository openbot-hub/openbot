import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/remote";

export const messages = {
  "status.remote.setupMacOnly": "تنظیم مجوز در macOS در دسترس است.",
  "status.remote.setupInstallHost": "مؤلفه میزبان دسکتاپ راه دور را نصب کنید، سپس دوباره بررسی کنید.",
  "status.remote.setupUpdateRuntime": "برای بررسی مجوزهای macOS، زمان اجرا از راه دور دسکتاپ را به‌روز کنید.",
  "status.remote.setupCheckFailed":
    "Sunshine نتوانست بررسی مجوز را کامل کند. جلسه میزبان را بررسی کنید، سپس دوباره امتحان کنید.",
  "status.remote.setupServiceFailed":
    "سرویس دسکتاپ از راه دور نمی‌تواند راه‌اندازی شود. بررسی کنید که این کاربر macOS یک جلسه رابط کاربری گرافیکی فعال دارد.",
  "status.remote.connectingSunshine": "اتصال از طریق Sunshine…",
  "status.remote.switchingMonitor": "در حال تعویض مانیتور مشترک…",
  "status.remote.controlConnected": "کنترل از راه دور متصل است.",
  "status.remote.controlFailed": "کنترل از راه دور ناموفق بود.",
  "status.remote.stagePreferences": "بارگیری تنظیمات چت محلی: {reason}",
  "status.remote.stageConnection": "اتصال به دسکتاپ: {reason}",
  "status.remote.stageCompatibility": "بررسی سازگاری دسکتاپ: {reason}",
  "status.remote.stageAgents": "عوامل بارگیری: {reason}",
  "status.remote.stageReads": "در حال بارگیری وضعیت خواندن: {reason}",
  "status.remote.suspendedDetail": "قبل از اتصال OpenBot Mobile یا برنامه دسکتاپ را به‌روز کنید. \n {detail}",
  "status.remote.cooldownDetail":
    "پس از تلاش‌های {limit}، اتصال ناموفق بود. تلاش مجدد در {minutes}: {seconds}. \n {detail}",
  "status.remote.cooldown": "پس از تلاش‌های {limit}، اتصال ناموفق بود. تلاش مجدد در {minutes}: {seconds}.",
  "status.remote.connectionLostDetail": {
    one: "اتصال قطع شد. تلاش مجدد در {count} s. \n {detail}",
    other: "اتصال قطع شد. تلاش مجدد در {count} s. \n {detail}",
  },
  "status.remote.connectionLost": {
    one: "اتصال قطع شد. تلاش مجدد در {count} s.",
    other: "اتصال قطع شد. تلاش مجدد در {count} s.",
  },
  "status.remote.attemptFailedDetail": {
    one: "تلاش برای اتصال ناموفق بود. تلاش مجدد در {count} s. \n {detail}",
    other: "تلاش برای اتصال ناموفق بود. تلاش مجدد در {count} s. \n {detail}",
  },
  "status.remote.attemptFailed": {
    one: "تلاش برای اتصال ناموفق بود. تلاش مجدد در {count} s.",
    other: "تلاش برای اتصال ناموفق بود. تلاش مجدد در {count} s.",
  },
  "status.remote.reconnectingDetail": {
    one: "اتصال مجدد {attempt} / {count} \n {detail}",
    other: "اتصال مجدد {attempt} / {count} \n {detail}",
  },
  "status.remote.reconnecting": { one: "اتصال مجدد {attempt} / {count}", other: "اتصال مجدد {attempt} / {count}" },
  "status.remote.messageCut":
    "[ {size} مگابایت این پیام در این دستگاه نشان داده نمی‌شود. آن را در رایانه ای که سرور را اجرا می کند باز کنید تا همه آن را بخوانید.]",
} as const satisfies PartialTranslation<typeof source>;
