import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/mcp";

export const messages = {
  "error.mcp.managementFailed":
    "OpenBot не зміг оновити доступ MCP. Перевір назву підключення, дозволи й ліміти та спробуй ще раз.",
  "error.mcp.linkUnavailable":
    "Цей сервер не може зв’язуватися з іншими серверами. Спочатку опублікуй його у своєму обліковому записі.",
  "error.mcp.redirectByName": "Ця адреса недоступна за назвою.",
  "error.mcp.redirectNotSignIn": "Ця адреса не є частиною процесу входу.",
  "error.mcp.redirectRefused": "Вхід відхилено. Повернися в OpenBot і спробуй ще раз.",
  "error.mcp.redirectNoSignIn": "Цей вхід більше не активний. Повернися в OpenBot і почни вхід знову.",
  "error.mcp.redirectNotWaiting":
    "OpenBot на цьому комп’ютері не очікує на цей вхід. Якщо вхід розпочато у вебпрограмі OpenBot, у мобільній програмі або на іншому комп’ютері — скопіюй повну адресу цієї сторінки з адресного рядка та встав у вікно входу там. Якщо вхід розпочато на цьому комп’ютері — повернися в OpenBot і почни вхід знову.",
  "error.mcp.redirectSignedIn": "OpenBot виконав вхід. Можеш закрити це вікно.",
  "error.mcp.redirectNotSaved": "Вхід не завершився. Повернися в OpenBot, щоб дізнатися причину.",
  "error.mcp.signInFileUnreadable": "Файл входу MCP неможливо прочитати.",
  "error.mcp.signInFileTooLarge": "Файл входу MCP завеликий.",
  "error.mcp.unsupported": "Цей сервер не підтримує сервери MCP.",
  "error.mcp.signInOnHost": "Вхід на сервер MCP працює лише в OpenBot на хост-комп’ютері.",
  "error.mcp.signInPageOnServer":
    "Ця сторінка входу відкривається лише на сервері. Попроси власника або адміністратора сервера виконати вхід.",
  "error.mcp.signInPageOnServerSwitch":
    "Ця сторінка входу відкривається лише на сервері. Перемкнися на цей сервер і вибери «Увійти» ще раз.",
  "error.mcp.signInAppUnsupported": "Цей сервер не підтримує програми для входу. Онови OpenBot на хості.",
  "error.mcp.redirectRelayed": "OpenBot передав дані входу на сервер. Можеш закрити це вікно.",
  "error.mcp.relayEnded": "Цей вхід завершився. Запусти його знову.",
  "error.mcp.signInLinkNotReady": "Сторінка входу ще не відкрита. Спробуй за мить.",
  "error.mcp.relayNoState":
    "Сторінка входу сервера не захищає свою адресу повернення, тому OpenBot не відкриває її на цьому комп’ютері.",
  "error.mcp.relayAddressInvalid":
    "Це не та адреса, яка відкривається наприкінці цього входу. Скопіюй повну адресу з браузера.",
} as const satisfies PartialTranslation<typeof source>;
