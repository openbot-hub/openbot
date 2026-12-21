import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/notification";

export const messages = {
  "notification.needsInput": "به نظرات شما نیاز دارد",
  "notification.needsApproval": "به تایید شما نیاز دارد",
  "notification.needsBrowserStep": "به شما نیاز دارد تا مرحله ای را در مرورگر به پایان برسانید.",
  "notification.waitsForSignIn": "منتظر ورود به سیستم {provider} است.",
  "notification.needsApprovalFor": "به تایید شما نیاز دارد: {action}",
  "notification.finished": "کار را تمام کرد.",
  "notification.workflowApproval": "یک قدم منتظر تایید شماست.",
  "notification.workflowOutput": "یک گردش کار نتیجه جدیدی دارد.",
  "notification.failed": "با یک خطا متوقف شد.",
  "notification.subagentFailed": "یک عامل فرعی با یک خطا متوقف شد.",
  "notification.subagentFailedFor": "یک عامل فرعی با یک خطا متوقف شد: {task}",
  "notification.channelTitle": "{agent} در {channel}",
  "notification.channelMessage": "پیام فرستاد.",
  "notification.usageLimit.title": "حساب {provider} به حد مجاز خود رسیده است",
  "notification.usageLimit.body": {
    one: "عامل {count} منتظر می ماند. OpenBot بعداً دوباره امتحان خواهد کرد.",
    other: "عامل‌ها {count} منتظر می مانند. OpenBot بعداً دوباره امتحان خواهد کرد.",
  },
  "notification.usageLimit.bodyResets": {
    one: "عامل {count} منتظر می ماند. {reset} را بازنشانی می کند.",
    other: "عامل‌ها {count} منتظر می مانند. {reset} را بازنشانی می کند.",
  },
  "notification.machineAlert.disk": "{server}: دیسک {percent} پر است",
  "notification.machineAlert.memory": "{server}: حافظه {percent} استفاده شده است",
  "notification.machineAlert.cpu": "{server}: CPU {percent} مشغول",
  "notification.machineAlert.body": "از سطح هشدار {level} گذشت. به تنظیمات سرور > فضای ذخیره‌سازی مراجعه کنید.",
  "notification.test": "اعلان‌ها کار می کنند.",
  "notification.welcome": "OpenBot در اینجا به شما می گوید زمانی که یک عامل به شما نیاز دارد.",
  "notification.toast.region": "اعلان‌ها",
  "notification.toast.close": "بستن اعلان",
} as const satisfies PartialTranslation<typeof source>;
