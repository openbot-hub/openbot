import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/auth";

export const messages = {
  "error.auth.serviceUnavailable":
    "OpenBot не зміг зв’язатися із сервісом облікових записів. Перевір, чи працює API, і спробуй ще раз.",
  "error.auth.sessionTimeout": "OpenBot не відповів вчасно. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.auth.networkBlocked":
    "Брандмауер або проксі в цій мережі заблокував доступ OpenBot до {host}. Попроси адміністратора мережі дозволити доступ до {host}, а потім спробуй ще раз.",
  "error.auth.signInFirst": "Спочатку ввійди в OpenBot.",
  "error.auth.signInRequired": "Потрібен вхід в обліковий запис.",
  "error.auth.chatColorUnavailable": "Сервіс облікових записів ще не підтримує кольори чатів. Спробуй пізніше.",
  "error.auth.accountChangedDuringRegister": "Поточний обліковий запис змінився під час реєстрації цього сервера.",
  "error.auth.hostCredentialUnavailable": "Облікові дані віддаленого хоста недоступні. Зареєструй хост повторно.",
  "error.auth.codeNotVerified": "Не вдалося перевірити код входу.",
  "error.auth.serviceError": "Сервіс облікових записів повернув помилку.",
  "error.auth.serviceUnreachable":
    "OpenBot не зміг зв’язатися із сервісом облікових записів. Перевір з’єднання та спробуй ще раз.",
  "error.auth.serviceTimeout": "Сервіс облікових записів не відповів вчасно. Спробуй ще раз.",
  "error.auth.serviceStatus": "Сервіс облікових записів повернув помилку ({status}). Спробуй пізніше.",
  "error.auth.invalidHostedServer": "Сервіс облікових записів повернув некоректні дані хмарного сервера.",
  "error.auth.invalidServerClaim": "Сервіс облікових записів повернув некоректне підтвердження прав на сервер.",
  "error.auth.invalidAccountDeletion":
    "Сервіс облікових записів повернув некоректний статус видалення облікового запису.",
  "error.auth.codeNotSent": "OpenBot не зміг надіслати код входу.",
  "error.auth.emailUndeliverable": "Лист на цю адресу не доставлено. Перевір адресу або використай іншу пошту.",
  "error.auth.hostedServerSessionProtected":
    "Сесію цього сервера не можна відключити. Щоб видалити сервер, відкрий «Оплата».",
  "error.auth.deliveryTimeout":
    "OpenBot не встиг підтвердити доставку. Код ще може надійти — перевір пошту перед повторним надсиланням.",
  "error.auth.deliveryInterrupted":
    "З’єднання перервалося до того, як OpenBot підтвердив доставку. Перевір пошту, щоб не надсилати зайвий код.",
  "error.auth.deliveryUnknown":
    "OpenBot не зміг підтвердити, чи надіслано код входу. Перевір пошту перед повторним надсиланням.",
  "error.auth.companySignInFailed": "Корпоративний вхід не завершився. Спробуй ще раз.",
  "error.auth.companySignInCancelled": "Корпоративний вхід скасовано.",
  "error.auth.companySignInTimeout": "Корпоративний вхід тривав занадто довго. Відкрий сторінку входу знову.",
  "error.auth.companySignInRefused": "Вхід через компанію скасовано або відхилено.",
  "error.auth.companySignInDomainMismatch":
    "Корпоративний обліковий запис має пошту на домені, якого немає в налаштуваннях.",
  "error.auth.companySignInAccountDisabled": "Твоя компанія вимкнула цей обліковий запис. Звернися до адміністратора.",
  "error.auth.companySignInOff": "Корпоративний вхід вимкнено для цієї електронної адреси.",
  "error.auth.companySignInEmailMissing": "Корпоративний обліковий запис не надав підтвердженої електронної адреси.",
  "error.auth.companySignInUnavailable": "Цей OpenBot не може відкрити браузер для корпоративного входу.",
  "error.auth.companySignInProviderRejected": "Провайдер не прийняв client ID або секрет.",
  "error.auth.companySignInTokenInvalid": "Провайдер надав дані входу, які OpenBot не може перевірити.",
  "error.auth.companySignInProviderUnreachable": "Провайдер корпоративного входу не відповів.",
  "error.auth.companySignInDomainTaken": "Один із цих доменів уже використовується для входу через інший сервер.",
  "error.auth.companySignInNoServer": "Запусти цей сервер перед налаштуванням корпоративного входу.",
} as const satisfies PartialTranslation<typeof source>;
