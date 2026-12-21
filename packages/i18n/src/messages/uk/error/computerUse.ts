import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/computerUse";

export const messages = {
  "error.computerUse.noAppToDrag": "У цій збірці OpenBot немає програми для перетягування.",
  "error.computerUse.helpWindowChanged": "Вікно підказки щодо дозволів змінилося до початку перетягування.",
  "error.computerUse.noAppToShow": "У цій збірці OpenBot немає програми для показу.",
  "error.computerUse.noDriver": "На цьому комп’ютері немає драйвера Керування комп’ютером.",
  "error.computerUse.socketPathTooLong":
    "Шлях до сокета Керування комп’ютером має {length} символів, а система дозволяє {limit}.",
  "error.computerUse.socketDirectoryNotDirectory": "Каталог сокета Керування комп’ютером {path} не є каталогом.",
  "error.computerUse.socketDirectoryOtherOwner":
    "Каталог сокета Керування комп’ютером {path} належить іншому користувачу.",
  "error.computerUse.socketDirectoryShared":
    "Каталог сокета Керування комп’ютером {path} відкритий для інших користувачів.",
  "error.computerUse.socketNotReady": "Не вдалося прийняти з’єднання за {seconds} с. {reason}",
  "error.computerUse.stoppedByUser":
    "Користувач зупинив Керування комп’ютером для цього агента. Не використовуй Керування комп’ютером знову в цьому кроці.",
} as const satisfies PartialTranslation<typeof source>;
