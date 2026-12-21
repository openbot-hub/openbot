import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/plugin";

export const messages = {
  "plugin.link.website": "Вебсайт",
  "plugin.link.privacyPolicy": "Політика приватності",
  "plugin.link.terms": "Умови користування",
  "plugin.copyLink": "Копіювати посилання",
  "plugin.askPrompt": "Запитай {name}: {prompt}",
  "plugin.section.skills": "Навички",
  "plugin.section.information": "Інформація",
  "plugin.info.developer": "Розробник",
  "plugin.info.category": "Категорія",
  "plugin.info.version": "Версія",
  "plugin.uninstallDialog.title": "Від’єднати {name}?",
  "plugin.uninstallDialog.description":
    "Це видалить усе, що {name} установив на цьому комп’ютері. Більше нічого на цьому хості чи в цього агента не зміниться.",
  "plugin.uninstallDialog.confirm": "Від’єднати",
  "plugin.uninstallDialog.appsLabel": "Програми для видалення, {number}",
  "plugin.uninstallDialog.appsTitle": "Програми, видалені з цього хоста",
  "plugin.uninstallDialog.appsNote":
    "Їхні інструменти перестануть бути доступними, а всі входи, які OpenBot для них зберігав, буде стерто.",
  "plugin.uninstallDialog.skillsLabel": "Навички для видалення, {number}",
  "plugin.uninstallDialog.skillsTitle": "Навички, видалені з {agentName}",
} as const satisfies PartialTranslation<typeof source>;
