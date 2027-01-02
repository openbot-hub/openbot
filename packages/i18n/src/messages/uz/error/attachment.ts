import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/attachment";

export const messages = {
  "error.attachment.notFound": "Biriktirma topilmadi.",
  "error.attachment.fileTooLarge": "Fayl 100 MB chegarasidan oshib ketdi.",
  "error.attachment.namedFileTooLarge": "{name} 100 MB chegarasidan katta.",
  "error.attachment.emptyFile": "{name} boʻsh yoki OpenBot uni oʻqiy olmaydi. Faylni qayta saqlab, yana biriktiring.",
  "error.attachment.totalTooLarge": "Biriktirmalar umumiy 250 MB chegarasidan oshib ketdi.",
  "error.attachment.unavailable": "Bu fayl endi mavjud emas.",
  "error.attachment.noApp":
    "Ushbu kompyuterda hech bir ilova bu faylni ocha olmadi. Uni yuklab olib, fayl menejeringiz orqali oching.",
  "error.attachment.downloadsUnavailable":
    "OpenBot Yuklamalar jildingizni topa olmayapti yoki yarata olmayapti. Jildni tekshirib, qayta urinib koʻring.",
  "error.attachment.tooMany": "Koʻpi bilan {limit} ta fayl tanlang.",
  "error.attachment.hiddenFiles":
    "Ushbu xabarda yana fayllar bor ({total}): {names}. Ularni koʻrish uchun OpenBot ilovasini yangilang.",
  "error.attachment.mediaUnsupported":
    "Bu server MP3 yoki MOV biriktirmalarini qoʻllab-quvvatlamaydi. Xostdagi OpenBot ilovasini yangilab, qayta urinib koʻring.",
  "error.attachment.emlUnsupported":
    "Bu server EML biriktirmalarini qoʻllab-quvvatlamaydi. Xostdagi OpenBot ilovasini yangilab, qayta urinib koʻring.",
  "error.attachment.zipUnsupported":
    "Bu server ZIP biriktirmalarini qoʻllab-quvvatlamaydi. Xostdagi OpenBot ilovasini yangilab, qayta urinib koʻring.",
  "error.attachment.mp4Unsupported":
    "Bu server MP4 biriktirmalarini qoʻllab-quvvatlamaydi. Xostdagi OpenBot ilovasini yangilab, qayta urinib koʻring.",
  "error.attachment.svgUnsupported":
    "Bu server SVG biriktirmalarini qoʻllab-quvvatlamaydi. Xostdagi OpenBot ilovasini yangilab, qayta urinib koʻring.",
  "error.attachment.previewTooLarge": "Fayl 100 MB chegarasidan oshib ketdi.",
  "error.attachment.fileOverOneGb": "Har bir fayl 1 GB gacha bo‘lishi mumkin.",
  "error.attachment.namedFileOverOneGb": "{name} 1 GB dan katta.",
  "error.attachment.totalOverTwoGb": "Bitta xabardagi fayllar jami 2 GB gacha bo‘lishi mumkin.",
  "error.attachment.serverNoSpace": "Serverda bu fayl uchun bo‘sh disk joyi yetarli emas.",
  "error.attachment.uploadClosed": "Faylni yuklash to‘xtadi. Qayta urinib ko‘ring.",
  "error.attachment.uploadPartInvalid": "Faylning bir qismi to‘g‘ri yetib kelmadi. Qayta urinib ko‘ring.",
} as const satisfies PartialTranslation<typeof source>;
