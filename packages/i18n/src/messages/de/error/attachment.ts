import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/attachment";

export const messages = {
  "error.attachment.notFound": "Der Anhang wurde nicht gefunden.",
  "error.attachment.fileTooLarge": "Eine Datei überschreitet die Grenze von 100 MB.",
  "error.attachment.namedFileTooLarge": "{name} ist größer als die Grenze von 100 MB.",
  "error.attachment.emptyFile":
    "{name} ist leer oder OpenBot kann die Datei nicht lesen. Speichere die Datei erneut und hänge sie dann erneut an.",
  "error.attachment.totalTooLarge": "Die Anhänge überschreiten die Gesamtgrenze von 250 MB.",
  "error.attachment.unavailable": "Diese Datei ist nicht mehr verfügbar.",
  "error.attachment.noApp":
    "Keine App auf diesem Computer hat diese Datei geöffnet. Lade sie herunter und öffne sie dann im Dateimanager.",
  "error.attachment.downloadsUnavailable":
    "OpenBot kann deinen Ordner „Downloads“ weder finden noch erstellen. Prüfe den Ordner und versuche es erneut.",
  "error.attachment.tooMany": "Wähle höchstens {limit} Dateien.",
  "error.attachment.hiddenFiles":
    "Weitere Dateien in dieser Nachricht ({total}): {names}. Aktualisiere OpenBot, um sie zu sehen.",
  "error.attachment.mediaUnsupported":
    "Dieser Server unterstützt keine MP3- oder MOV-Anhänge. Aktualisiere OpenBot auf dem Host und versuche es erneut.",
  "error.attachment.emlUnsupported":
    "Dieser Server unterstützt keine EML-Anhänge. Aktualisiere OpenBot auf dem Host und versuche es erneut.",
  "error.attachment.zipUnsupported":
    "Dieser Server unterstützt keine ZIP-Anhänge. Aktualisiere OpenBot auf dem Host und versuche es erneut.",
  "error.attachment.mp4Unsupported":
    "Dieser Server unterstützt keine MP4-Anhänge. Aktualisiere OpenBot auf dem Host und versuche es erneut.",
  "error.attachment.svgUnsupported":
    "Dieser Server unterstützt keine SVG-Anhänge. Aktualisiere OpenBot auf dem Host und versuche es erneut.",
  "error.attachment.previewTooLarge": "Die Datei überschreitet die Grenze von 100 MB.",
  "error.attachment.fileOverOneGb": "Jede Datei kann bis zu 1 GB groß sein.",
  "error.attachment.namedFileOverOneGb": "{name} ist größer als 1 GB.",
  "error.attachment.totalOverTwoGb": "Die Dateien einer Nachricht können zusammen bis zu 2 GB groß sein.",
  "error.attachment.serverNoSpace": "Auf dem Server ist nicht genug freier Speicherplatz für diese Datei.",
  "error.attachment.uploadClosed": "Das Hochladen der Datei wurde beendet. Versuche es erneut.",
  "error.attachment.uploadPartInvalid": "Ein Teil der Datei kam nicht richtig an. Versuche es erneut.",
} as const satisfies PartialTranslation<typeof source>;
