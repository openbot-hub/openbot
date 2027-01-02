import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/attachment";

export const messages = {
  "error.attachment.notFound": "Nie znaleziono załącznika.",
  "error.attachment.fileTooLarge": "Plik przekracza limit 100 MB.",
  "error.attachment.namedFileTooLarge": "{name} przekracza limit 100 MB.",
  "error.attachment.emptyFile":
    "Plik {name} jest pusty lub OpenBot nie może go odczytać. Zapisz plik ponownie, a potem dołącz go ponownie.",
  "error.attachment.totalTooLarge": "Załączniki przekraczają łączny limit 250 MB.",
  "error.attachment.unavailable": "Ten plik nie jest już dostępny.",
  "error.attachment.noApp":
    "Żadna aplikacja na tym komputerze nie otworzyła tego pliku. Pobierz go, a potem otwórz w menedżerze plików.",
  "error.attachment.downloadsUnavailable":
    "OpenBot nie może znaleźć ani utworzyć folderu Pobrane. Sprawdź folder i spróbuj ponownie.",
  "error.attachment.tooMany": "Maksymalna liczba plików: {limit}.",
  "error.attachment.hiddenFiles":
    "Więcej plików w tej wiadomości ({total}): {names}. Zaktualizuj OpenBot, aby je zobaczyć.",
  "error.attachment.mediaUnsupported":
    "Ten serwer nie obsługuje załączników MP3 ani MOV. Zaktualizuj OpenBot na hoście i spróbuj ponownie.",
  "error.attachment.emlUnsupported":
    "Ten serwer nie obsługuje załączników EML. Zaktualizuj OpenBot na hoście i spróbuj ponownie.",
  "error.attachment.zipUnsupported":
    "Ten serwer nie obsługuje załączników ZIP. Zaktualizuj OpenBot na hoście i spróbuj ponownie.",
  "error.attachment.mp4Unsupported":
    "Ten serwer nie obsługuje załączników MP4. Zaktualizuj OpenBot na hoście i spróbuj ponownie.",
  "error.attachment.svgUnsupported":
    "Ten serwer nie obsługuje załączników SVG. Zaktualizuj OpenBot na hoście i spróbuj ponownie.",
  "error.attachment.previewTooLarge": "Plik przekracza limit 100 MB.",
  "error.attachment.fileOverOneGb": "Każdy plik może mieć do 1 GB.",
  "error.attachment.namedFileOverOneGb": "{name} ma więcej niż 1 GB.",
  "error.attachment.totalOverTwoGb": "Pliki jednej wiadomości mogą mieć łącznie do 2 GB.",
  "error.attachment.serverNoSpace": "Na dysku serwera jest za mało wolnego miejsca na ten plik.",
  "error.attachment.uploadClosed": "Przesyłanie pliku zostało przerwane. Spróbuj ponownie.",
  "error.attachment.uploadPartInvalid": "Część pliku nie dotarła poprawnie. Spróbuj ponownie.",
} as const satisfies PartialTranslation<typeof source>;
