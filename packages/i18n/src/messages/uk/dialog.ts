import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/dialog";

export const messages = {
  "dialog.chooseSiteDirectory": "Обери теку статичного сайту",
  "dialog.chooseAgentFolder": "Обери теку для {agent}",
  "dialog.chooseChannelFolder": "Обери теку для {channel}",
  "dialog.chooseAgentExclusion": "Обери теку, яку {agent} не повинен змінювати",
  "dialog.chooseSkill": "Обери теку навички або ZIP-архів",
  "dialog.filter.skillPackages": "Пакунки навичок",
  "dialog.filter.images": "Зображення",
  "dialog.filter.supportedFiles": "Підтримувані файли",
  "dialog.filter.attachment": "Вкладення",
  "dialog.filter.zipArchive": "ZIP-архів",
  "dialog.filter.jsonDocument": "Документ JSON",
  "dialog.chooseAgentExport": "Обери експорт агента",
  "dialog.chooseHermesFolder": "Обери теку Hermes",
  "dialog.filter.agentExports": "Експорти агентів",
  "dialog.chooseVaultCsv": "Обери експорт паролів",
  "dialog.filter.csv": "Файли CSV",
  "dialog.saveExportSkill": "Зберегти експортовану навичку",
  "dialog.saveTransfer": "Зберегти файл перенесення",
  "dialog.chooseTransfer": "Обери файл перенесення",
  "dialog.filter.transfer": "Файли перенесення OpenBot",
  "dialog.saveWorkflow": "Зберегти файл робочого процесу",
  "dialog.filter.workflow": "Файли робочих процесів OpenBot",
  "dialog.chooseExternalLinkApp": "Обери браузер",
  "dialog.filter.applications": "Програми",
} as const satisfies PartialTranslation<typeof source>;
