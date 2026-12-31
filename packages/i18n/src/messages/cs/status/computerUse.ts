import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/status/computerUse";

export const messages = {
  "status.computerUse.driverNotStarted": "Ovladač pro Ovládání počítače se nespustil. {reason}",
  "status.computerUse.driverStoppedBeforeAnswer": "Ovladač pro Ovládání počítače se zastavil, než stihl odpovědět.",
  "status.computerUse.driverNoAnswer": "Ovladač pro Ovládání počítače neodpověděl. {reason}",
  "status.computerUse.driverStopped": "Ovladač pro Ovládání počítače se zastavil.",
  "status.computerUse.unsupported": "Ovládání počítače je k dispozici v systémech macOS, Windows a Linux.",
  "status.computerUse.driverMissing": "Toto sestavení OpenBot neobsahuje ovladač pro Ovládání počítače.",
  "status.computerUse.inputRefused":
    "V tomto desktopovém prostředí nemůže OpenBot psát ani klikat v jiných aplikacích. Pro úlohy na webech požádejte agenta o použití prohlížeče OpenBot.",
  "status.computerUse.progressActing": "Používání aplikace v tomto počítači…",
  "status.computerUse.progressDeciding": "Rozhodování o dalším kroku v aplikaci…",
} as const satisfies PartialTranslation<typeof source>;
