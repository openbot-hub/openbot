import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/emailAccounts";

export const messages = {
  "mobile.emailAccounts.signIn.microsoft": "Iniciar sesión con Microsoft",
  "mobile.emailAccounts.signIn.waiting": "Termina de iniciar sesión en la página de Microsoft en tu navegador.",
  "mobile.emailAccounts.signIn.pasteRequired":
    "La última página de Microsoft no se carga. Es correcto. Copia su dirección completa y pégala aquí.",
  "mobile.emailAccounts.signIn.failed": "No se pudo iniciar sesión con Microsoft. Inténtalo de nuevo.",
  "mobile.emailAccounts.signIn.ended":
    "Microsoft cerró la sesión de este buzón. Vuelve a iniciar sesión para recibir correo nuevo.",
} as const satisfies PartialTranslation<typeof source>;
