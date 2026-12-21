import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/connector";

export const messages = {
  "error.connector.githubUnavailable": "У цій збірці OpenBot немає GitHub App.",
  "error.connector.githubDenied": "Вхід у GitHub відхилено.",
  "error.connector.githubCodeExpired": "Термін дії коду GitHub минув. Підключи GitHub знову.",
  "error.connector.githubDeviceFlowDisabled": "GitHub App не дозволяє вхід із пристрою.",
  "error.connector.githubClientUnknown": "GitHub не розпізнає Client ID цього GitHub App.",
  "error.connector.githubUnexpected": "GitHub надіслав неочікувану відповідь: {detail}",
  "error.connector.githubUnreachable": "OpenBot не може зв’язатися з GitHub: {detail}",
  "error.connector.githubOffline":
    "OpenBot не може зв’язатися з GitHub. Перевір інтернет-з’єднання та параметри DNS комп’ютера чи сервера, на якому працює OpenBot, і спробуй ще раз.",
  "error.connector.githubExpired": "Термін дії підключення GitHub минув. Підключи GitHub знову.",
  "error.connector.githubTooManyAccounts":
    "OpenBot може підключити щонайбільше {limit} облікових записів GitHub. Спочатку видали один із них.",
  "error.connector.githubFileUnreadable": "Файл підключення GitHub неможливо прочитати.",
  "error.connector.githubFileTooLarge": "Файл підключення GitHub завеликий.",
  "error.connector.linkDenied": "Вхід у Link відхилено.",
  "error.connector.linkCodeExpired": "Термін дії входу Link минув. Підключи Link знову.",
  "error.connector.linkUnexpected": "Link надіслав неочікувану відповідь: {detail}",
  "error.connector.linkUnreachable": "OpenBot не може зв’язатися з Link: {detail}",
  "error.connector.linkExpired": "Термін дії підключення Link минув. Підключи Link знову.",
  "error.connector.linkNotConnected":
    "Link не підключено. Підключи його в розділі «Налаштування сервера > Сейф > Картки».",
  "error.connector.linkNoCard": "В обліковому записі Link немає картки. Додай картку в Link.",
  "error.connector.linkFileUnreadable": "Файл підключення Link неможливо прочитати.",
  "error.connector.linkFileTooLarge": "Файл підключення Link завеликий.",
  "error.connector.nearSignIn": "Увійди в OpenBot, щоб користуватися криптогаманцем.",
  "error.connector.nearServiceUnavailable": "Сервіс криптогаманця недоступний. Спробуй пізніше.",
  "error.connector.nearWalletNotFound": "Цей гаманець не належить цьому обліковому запису чи серверу OpenBot.",
  "error.connector.nearWalletLimit": "Забагато нових гаманців за сьогодні. Спробуй завтра.",
  "error.connector.nearProviderBusy": "NEAR Intents зараз не відповідає. Спробуй за кілька хвилин.",
  "error.connector.nearNoWallet":
    "Криптогаманець не налаштовано. Налаштуй його в розділі «Налаштування сервера > Сейф > Крипто».",
  "error.connector.nearWalletExists": "Криптогаманець уже налаштовано.",
  "error.connector.nearFrozen":
    "Платежі з криптогаманця призупинено. Віднови їх у розділі «Налаштування сервера > Сейф > Крипто».",
  "error.connector.nearAgentNotAllowed":
    "Цей агент не може платити з криптогаманця. Увімкни його в розділі «Налаштування сервера > Сейф > Крипто».",
  "error.connector.nearGrantExpired":
    "OpenBot не має дозволу на оплату з криптогаманця. Понови його в розділі «Налаштування сервера > Сейф > Крипто».",
  "error.connector.nearUnknownAsset": "У криптогаманці немає активу {asset}.",
  "error.connector.nearAmountInvalid": "{amount} не є коректною сумою {asset}.",
  "error.connector.nearRecipientInvalid": "{recipient} не є обліковим записом NEAR або адресою формату chain:address.",
  "error.connector.nearRefused": "NEAR Intents Agent API відхилив запит: {detail}",
  "error.connector.nearUnexpected": "NEAR Intents Agent API надіслав неочікувану відповідь: {detail}",
  "error.connector.nearUnreachable": "OpenBot не може зв’язатися з NEAR Intents Agent API: {detail}",
  "error.connector.nearFileUnreadable": "Файл криптогаманця неможливо прочитати.",
  "error.connector.nearFileTooLarge": "Файл криптогаманця завеликий.",
  "error.connector.nearSigningCanceled": "Підписання скасовано.",
  "error.connector.nearSigningExpired": "Підпис не надійшов вчасно. Спробуй ще раз.",
  "error.connector.nearSigningInvalid": "Підпис із браузера некоректний.",
  "error.connector.nearSigningBusy": "У браузері очікує інший підпис. Спочатку заверш або скасуй його.",
  "error.connector.nearPolicyCooldown": "Ти зможеш знову змінити правила гаманця о {time}.",
  "error.connector.nearPolicyPending": "Зміна політики не завершилася. Спробуй за кілька хвилин.",
  "error.connector.nearDeclined": "Власник відхилив платіж.",
  "error.connector.nearUncertain":
    "OpenBot не знає, чи надіслано платіж. Не плати повторно. Власник може перевірити історію гаманця.",
  "error.connector.nearPaymentFailed": "Платіж не вдався: {detail}",
  "error.connector.nearPaymentUnknown": "Цей платіж більше не очікує відповіді.",
  "error.connector.nearRuleFull": "Правило оплати може містити щонайбільше {limit} отримувачів.",
  "error.connector.nearRulesFull": "Гаманець може мати щонайбільше {limit} правил оплати.",
  "error.connector.onePasswordCliMissing":
    "OpenBot не може знайти 1Password CLI. Встанови його та ввімкни інтеграцію в програмі 1Password або використай токен сервісного облікового запису.",
  "error.connector.onePasswordCliInstallFailed":
    "OpenBot не зміг встановити 1Password CLI. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.connector.onePasswordCliSignedOut":
    "1Password CLI не авторизовано. Увімкни його інтеграцію в програмі 1Password і підключи знову.",
  "error.connector.onePasswordAppUnreachable":
    "OpenBot не може зв’язатися з програмою 1Password. Відкрий 1Password і розблокуй його. У Settings > Developer переконайся, що «Integrate with 1Password CLI» увімкнено. Потім спробуй ще раз.",
  "error.connector.onePasswordCliFailed": "Помилка 1Password CLI: {detail}",
  "error.connector.onePasswordCliForbidden":
    "Твій обліковий запис 1Password не дозволяє створити спільне сховище або сервісний обліковий запис. Попроси власника чи адміністратора облікового запису надати цей дозвіл або передати токен сервісного облікового запису й натисни «Використати токен».",
  "error.connector.onePasswordUnexpected": "1Password надіслав неочікувану відповідь: {detail}",
  "error.connector.onePasswordTokenRejected": "1Password не прийняв токен сервісного облікового запису.",
  "error.connector.onePasswordUnreachable":
    "OpenBot не може зв’язатися з 1Password. Перевір інтернет-з’єднання та спробуй ще раз.",
  "error.connector.onePasswordRateLimited":
    "1Password отримав забагато запитів. Зачекай кілька хвилин і спробуй ще раз.",
  "error.connector.onePasswordRequestLimit":
    "1Password отримав забагато запитів від сервісних облікових записів. Спробуй за 1 годину. Якщо помилка не зникне, обліковий запис 1Password вичерпав денний ліміт: спробуй за 24 години. Усі сервісні облікові записи враховуються в цьому ліміті.",
  "error.connector.onePasswordNoVault":
    "Сервісний обліковий запис не може читати жодне сховище. Надай йому доступ до сховища та спробуй ще раз.",
  "error.connector.onePasswordReadFailed":
    "OpenBot не може прочитати твої логіни в 1Password. Відключи 1Password і підключи знову.",
  "error.connector.onePasswordFileUnreadable": "Файл підключення 1Password неможливо прочитати.",
  "error.connector.onePasswordFileTooLarge": "Файл підключення 1Password завеликий.",
  "error.connector.bitwardenFailed":
    "Не вдалося прочитати Bitwarden. Встанови bw CLI, увійди, розблокуй його та створи одну папку з назвою «Shared with OpenBot». Підключися з новим ключем сесії.",
  "error.connector.bitwardenCliMissing":
    "OpenBot не може знайти Bitwarden CLI. Встанови bw, переконайся, що він працює в новому терміналі, і підключися знову.",
  "error.connector.bitwardenFolderMissing":
    "У Bitwarden має бути рівно одна папка з назвою «Shared with OpenBot». Створи її або видали зайву та підключися знову.",
  "error.connector.bitwardenHostInput":
    "Введи HTTPS-адресу сервера, client_id і client_secret API-ключа та майстер-пароль.",
  "error.connector.bitwardenHostFailed":
    "Не вдалося відкрити Bitwarden на цьому сервері. Перевір адресу сервера, API-ключ і майстер-пароль, а також переконайся, що є одна папка з назвою «Shared with OpenBot». Потім підключися знову.",
  "error.connector.bitwardenHostSignInFailed":
    "Не вдалося ввійти в Bitwarden на цьому сервері. Перевір адресу сервера та API-ключ, а потім підключися знову.",
  "error.connector.bitwardenHostUnlockFailed":
    "Не вдалося розблокувати Bitwarden на цьому сервері. Перевір майстер-пароль і підключися знову.",
  "error.connector.bitwardenCliInstallFailed":
    "Не вдалося встановити Bitwarden CLI на цьому сервері. Перевір мережеве з’єднання та підключися знову.",
  "error.connector.bitwardenCliCannotStart":
    "Bitwarden CLI не запустився на цьому сервері. Підключися знову. Якщо проблема повториться, обери Довідка > Повідомити про проблему.",
  "error.connector.bitwardenCliOutdated":
    "Bitwarden відхилив Bitwarden CLI на цьому сервері, бо він застарілий. Онови OpenBot на цьому сервері та підключися знову. Якщо bw установлено на сервері самостійно, онови його теж.",
  "error.connector.bitwardenFileUnreadable": "Файл підключення Bitwarden неможливо прочитати.",
  "error.connector.passwordManagerUnknown": "OpenBot не підтримує цей менеджер паролів.",
  "error.connector.passwordManagerMethod": "Цей менеджер паролів не може підключитися в такий спосіб.",
  "error.connector.passwordManagerNoSignIn": "Жодна сторінка входу не відкрита. Підключися знову.",
  "error.connector.protonPassFailed": "Не вдалося підключити Proton Pass. Підключися знову.",
  "error.connector.protonPassCliInstallFailed":
    "Не вдалося встановити Proton Pass CLI. Перевір мережеве з’єднання та підключися знову.",
  "error.connector.protonPassPlan": "Твій тариф Proton не дозволяє Proton Pass CLI. Зміни тариф і підключися знову.",
  "error.connector.protonPassPlanMissing":
    "Твій тариф Proton не включає Proton Pass CLI. Потрібен тариф Proton із Pass Plus. Зміни тариф і підключися знову.",
  "error.connector.protonPassExpired": "Доступ до Proton Pass завершився. Підключися знову.",
  "error.connector.protonPassKeyInvalid": "Введи ключ доступу Proton Pass, що починається з pst_.",
  "error.connector.protonPassExtraPassword": "Додатковий пароль неправильний. Введи його знову.",
  "error.connector.protonPassExtraPasswordNotAsked": "Proton Pass не запитував додатковий пароль.",
  "error.connector.protonPassFileUnreadable": "Файл підключення Proton Pass неможливо прочитати.",
  "error.connector.protonPassSignInTimeout": "Вхід у Proton тривав занадто довго. Підключися знову.",
  "error.connector.protonPassSetupFailed":
    "Не вдалося створити сховище «Shared with OpenBot» або його ключ доступу в Proton Pass. Підключися знову.",
} as const satisfies PartialTranslation<typeof source>;
