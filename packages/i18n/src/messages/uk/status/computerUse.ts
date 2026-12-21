import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/computerUse";

export const messages = {
  "status.computerUse.driverNotStarted": "Драйвер Керування комп’ютером не запустився: {reason}",
  "status.computerUse.driverStoppedBeforeAnswer": "Драйвер Керування комп’ютером зупинився до відповіді.",
  "status.computerUse.driverNoAnswer": "Драйвер Керування комп’ютером не відповів: {reason}",
  "status.computerUse.driverStopped": "Драйвер Керування комп’ютером зупинився.",
  "status.computerUse.unsupported": "Керування комп’ютером доступне на macOS, Windows і Linux.",
  "status.computerUse.driverMissing": "Ця збірка OpenBot не містить драйвера Керування комп’ютером.",
  "status.computerUse.inputRefused":
    "На цьому робочому столі OpenBot не може друкувати або натискати в інших програмах. Для завдань на сайтах попроси агента скористатися браузером OpenBot.",
  "status.computerUse.progressActing": "Робота з програмою на цьому комп’ютері…",
  "status.computerUse.progressDeciding": "Визначення наступного кроку в програмі…",
} as const satisfies PartialTranslation<typeof source>;
