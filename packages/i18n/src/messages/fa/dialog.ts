import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/dialog";

export const messages = {
  "dialog.chooseSiteDirectory": "یک فهرست سایت ثابت را انتخاب کنید",
  "dialog.chooseAgentFolder": "یک پوشه برای {agent} انتخاب کنید",
  "dialog.chooseChannelFolder": "یک پوشه برای {channel} انتخاب کنید",
  "dialog.chooseAgentExclusion": "پوشه ای را انتخاب کنید که {agent} نباید آن را تغییر دهد",
  "dialog.chooseSkill": "یک پوشه مهارت یا ZIP را انتخاب کنید",
  "dialog.filter.skillPackages": "بسته‌های مهارتی",
  "dialog.filter.images": "تصاویر",
  "dialog.filter.supportedFiles": "فایل‌های پشتیبانی شده",
  "dialog.filter.attachment": "پیوست",
  "dialog.filter.zipArchive": "آرشیو ZIP",
  "dialog.filter.jsonDocument": "سند JSON",
  "dialog.chooseAgentExport": "انتخاب خروجی عامل",
  "dialog.chooseHermesFolder": "پوشه Hermes را انتخاب کنید",
  "dialog.filter.agentExports": "خروجی‌های عامل",
  "dialog.chooseVaultCsv": "صادرات رمز عبور را انتخاب کنید",
  "dialog.filter.csv": "فایل‌های CSV",
  "dialog.saveExportSkill": "مهارت صادرات را ذخیره کنید",
  "dialog.saveTransfer": "فایل انتقال را ذخیره کنید",
  "dialog.chooseTransfer": "فایل انتقال را انتخاب کنید",
  "dialog.filter.transfer": "OpenBot فایل‌ها را انتقال دهد",
  "dialog.saveWorkflow": "فایل گردش کار را ذخیره کنید",
  "dialog.filter.workflow": "فایل‌های گردش کار OpenBot",
  "dialog.chooseExternalLinkApp": "یک مرورگر انتخاب کنید",
  "dialog.filter.applications": "برنامه‌ها",
} as const satisfies PartialTranslation<typeof source>;
