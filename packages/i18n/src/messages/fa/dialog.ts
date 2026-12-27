import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/dialog";

export const messages = {
  "dialog.chooseAgentFolder": "انتخاب پوشه برای {agent}",
  "dialog.chooseChannelFolder": "انتخاب پوشه برای {channel}",
  "dialog.chooseAgentExclusion": "انتخاب پوشه‌ای که {agent} نباید تغییر دهد",
  "dialog.filter.images": "تصاویر",
  "dialog.filter.supportedFiles": "فایل‌های پشتیبانی‌شده",
  "dialog.filter.attachment": "پیوست",
  "dialog.filter.zipArchive": "بایگانی ZIP",
  "dialog.filter.jsonDocument": "سند JSON",
  "dialog.chooseAgentExport": "انتخاب فایل خروجی عامل",
  "dialog.chooseHermesFolder": "انتخاب پوشه Hermes",
  "dialog.filter.agentExports": "خروجی‌های عامل",
  "dialog.chooseVaultCsv": "انتخاب فایل خروجی رمزهای عبور",
  "dialog.filter.csv": "فایل‌های CSV",
  "dialog.saveExportSkill": "ذخیره مهارت خروجی",
  "dialog.saveTransfer": "ذخیره فایل انتقال",
  "dialog.chooseTransfer": "انتخاب فایل انتقال",
  "dialog.filter.transfer": "فایل‌های انتقال OpenBot",
  "dialog.saveWorkflow": "ذخیره فایل گردش کار",
  "dialog.filter.workflow": "فایل‌های گردش کار OpenBot",
  "dialog.chooseExternalLinkApp": "انتخاب مرورگر",
  "dialog.filter.applications": "برنامه‌ها",
} as const satisfies PartialTranslation<typeof source>;
