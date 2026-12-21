import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/site";

export const messages = {
  "status.site.protectedTitle": "Захищена сторінка",
  "status.site.passwordPrompt": "Ця сторінка потребує пароля.",
  "status.site.passwordLabel": "Пароль сторінки",
  "status.site.open": "Відкрити",
  "status.site.wrongPassword": "Пароль неправильний.",
  "status.site.unsupported": "Цей браузер не може відкрити цю сторінку.",
  "status.site.showPassword": "Показати пароль",
  "status.site.hidePassword": "Сховати пароль",
  "status.site.encryptedNote": "Цю сторінку зашифровано. Відкрити її можна лише за допомогою пароля.",
  "status.site.publishDashboard": "Опублікувати останню версію «{title}» для всіх, хто має посилання?",
  "status.site.publishLockedDashboard": "Опублікувати останню версію «{title}» із паролем?",
  "status.site.stopDashboard": "Припинити публікацію «{title}»?",
  "status.site.deleteDashboard": "Видалити «{title}» для всіх учасників? Цю дію не можна скасувати.",
} as const satisfies PartialTranslation<typeof source>;
