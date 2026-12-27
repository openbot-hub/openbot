import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/notification";

export const messages = {
  "notification.needsInput": "به ورودی شما نیاز دارد.",
  "notification.needsApproval": "به تأیید شما نیاز دارد.",
  "notification.needsBrowserStep": "لازم است مرحله‌ای را در مرورگر تکمیل کنید.",
  "notification.waitsForSignIn": "در انتظار ورود به {provider}.",
  "notification.needsApprovalFor": "به تأیید شما نیاز دارد: {action}",
  "notification.finished": "کار را به پایان رساند.",
  "notification.workflowApproval": "یک مرحله در انتظار تأیید شما است.",
  "notification.workflowOutput": "یک گردش کار نتیجه جدیدی دارد.",
  "notification.failed": "با خطا متوقف شد.",
  "notification.workStopped": "کار پیش از پایان متوقف شد. آن را ادامه دهید یا دوباره واگذار کنید.",
  "notification.subagentFailed": "یک زیرعامل با خطا متوقف شد.",
  "notification.subagentFailedFor": "یک زیرعامل با خطا متوقف شد: {task}",
  "notification.channelTitle": "{agent} در {channel}",
  "notification.channelMessage": "پیامی ارسال کرد.",
  "notification.usageLimit.title": "حساب {provider} به سقف مصرف خود رسید",
  "notification.usageLimit.body": {
    one: "{count} عامل در انتظار است. OpenBot بعداً دوباره تلاش می‌کند.",
    other: "{count} عامل در انتظار است. OpenBot بعداً دوباره تلاش می‌کند.",
  },
  "notification.usageLimit.bodyResets": {
    one: "{count} عامل در انتظار است. زمان بازنشانی: {reset}.",
    other: "{count} عامل در انتظار است. زمان بازنشانی: {reset}.",
  },
  "notification.machineAlert.disk": "{server}: {percent} از دیسک پر است",
  "notification.machineAlert.memory": "{server}: {percent} از حافظه مصرف شده است",
  "notification.machineAlert.cpu": "{server}: {percent} از CPU مشغول است",
  "notification.machineAlert.body": "از سطح هشدار {level} عبور کرده است. به تنظیمات سرور > فضای ذخیره‌سازی بروید.",
  "notification.test": "اعلان‌ها درست کار می‌کنند.",
  "notification.welcome": "وقتی عاملی به شما نیاز داشته باشد، OpenBot اینجا به شما اطلاع می‌دهد.",
  "notification.toast.region": "اعلان‌ها",
  "notification.toast.close": "بستن اعلان",
} as const satisfies PartialTranslation<typeof source>;
