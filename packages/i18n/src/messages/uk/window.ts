import type { PartialTranslation } from "../../message";
import type { messages as source } from "../en/window";

export const messages = {
  "window.localHostTitle": "Локальний хост OpenBot",
  "window.localClientTitle": "Локальний клієнт OpenBot",
  "window.computerUsePermissionTitle": "Увімкни Керування комп’ютером",
  "window.rendererStoppedTitle": "OpenBot припинив роботу",
  "window.rendererStoppedBody": "Вікно зупинялося кілька разів. Твої чати збережено, а агенти продовжують працювати.",
  "window.rendererStoppedReload": "Перезавантажити",
} as const satisfies PartialTranslation<typeof source>;
