import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/attachment";

export const messages = {
  "error.attachment.notFound": "No se encontró el archivo adjunto.",
  "error.attachment.fileTooLarge": "Un archivo supera el límite de 100 MB.",
  "error.attachment.namedFileTooLarge": "{name} supera el límite de 100 MB.",
  "error.attachment.emptyFile":
    "{name} está vacío o OpenBot no puede leerlo. Guarda el archivo de nuevo y vuelve a adjuntarlo.",
  "error.attachment.totalTooLarge": "Los archivos adjuntos superan el límite total de 250 MB.",
  "error.attachment.unavailable": "Este archivo ya no está disponible.",
  "error.attachment.noApp":
    "Ninguna app de este ordenador abrió este archivo. Descárgalo y ábrelo desde tu gestor de archivos.",
  "error.attachment.downloadsUnavailable":
    "OpenBot no puede encontrar ni crear tu carpeta Descargas. Revisa la carpeta y vuelve a intentarlo.",
  "error.attachment.tooMany": "Elige un máximo de {limit} archivos.",
  "error.attachment.hiddenFiles": "Más archivos en este mensaje ({total}): {names}. Actualiza OpenBot para verlos.",
  "error.attachment.mediaUnsupported":
    "Este servidor no admite archivos adjuntos MP3 o MOV. Actualiza OpenBot en el host e inténtalo de nuevo.",
  "error.attachment.emlUnsupported":
    "Este servidor no admite archivos adjuntos EML. Actualiza OpenBot en el host e inténtalo de nuevo.",
  "error.attachment.zipUnsupported":
    "Este servidor no admite archivos adjuntos ZIP. Actualiza OpenBot en el host e inténtalo de nuevo.",
  "error.attachment.mp4Unsupported":
    "Este servidor no admite archivos adjuntos MP4. Actualiza OpenBot en el host e inténtalo de nuevo.",
  "error.attachment.svgUnsupported":
    "Este servidor no admite archivos adjuntos SVG. Actualiza OpenBot en el host e inténtalo de nuevo.",
  "error.attachment.previewTooLarge": "El archivo supera el límite de 100 MB.",
  "error.attachment.fileOverOneGb": "Cada archivo puede tener hasta 1 GB.",
  "error.attachment.namedFileOverOneGb": "{name} supera 1 GB.",
  "error.attachment.totalOverTwoGb": "Los archivos de un mensaje pueden sumar hasta 2 GB.",
  "error.attachment.serverNoSpace": "No hay suficiente espacio libre en el disco del servidor para este archivo.",
  "error.attachment.uploadClosed": "La subida del archivo se detuvo. Inténtalo de nuevo.",
  "error.attachment.uploadPartInvalid": "Una parte del archivo no llegó correctamente. Inténtalo de nuevo.",
} as const satisfies PartialTranslation<typeof source>;
