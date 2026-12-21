import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/crm";

export const messages = {
  "error.crm.serverTooOld": "Цей сервер не підтримує CRM. Онови OpenBot на комп’ютері, де він працює.",
  "error.crm.tooLargeToSend": "Ця сторінка CRM завелика для передачі цьому клієнту.",
  "error.crm.customerMissing": "Цього клієнта більше немає.",
  "error.crm.planMissing": "Цього плану більше немає.",
  "error.crm.paymentMissing": "Цього платежу більше немає.",
  "error.crm.tagMissing": "Цього тегу більше немає.",
  "error.crm.statusMissing": "Цього статусу більше немає.",
  "error.crm.proposalMissing": "Цієї пропозиції більше немає або за нею вже ухвалено рішення.",
  "error.crm.tagExists": "Тег із такою назвою вже існує.",
  "error.crm.statusExists": "Статус із такою назвою вже існує.",
  "error.crm.builtinStatus": "Вбудований статус не можна перейменувати або видалити.",
  "error.crm.tooManyStatuses": "У CRM уже максимальна кількість статусів. Спочатку видали один із них.",
  "error.crm.tooManyTags": "У CRM уже максимальна кількість тегів. Спочатку видали один із них.",
  "error.crm.tooManyPlans": "У цього клієнта вже максимальна кількість планів. Спочатку видали один із них.",
  "error.crm.paymentPaid": "Цей платіж уже оплачено. Спочатку познач його як неоплачений.",
  "error.crm.splitTotal": "Сума частин має дорівнювати сумі платежу.",
  "error.crm.planEndsBeforeStart": "План не може завершуватися раніше, ніж починається.",
  "error.crm.currencyInUse": "Не можна змінити валюту клієнта, у якого вже є плани або платежі.",
  "error.crm.badCursor": "Ця сторінка більше не дійсна. Завантаж список знову.",
  "error.crm.invalidChange": "Ця зміна некоректна.",
  "error.crm.agentNotAllowed":
    "Цей агент не має доступу до CRM. Власник або адміністратор може надати доступ: відкрий сторінку CRM, натисни «Пропозиції», натисни кнопку з кількістю агентів і ввімкни цього агента.",
  "error.crm.tooManyProposals":
    "Забагато пропозицій очікують на рішення. Почекай, доки людина ухвалить рішення щодо них.",
  "error.crm.amountInvalid": "Укажи суму числом, наприклад 129.00.",
  "error.crm.amountDecimals": "Сума містить забагато знаків після коми для {currency}.",
  "error.crm.fieldPrivate": "Це поле приватне. Агенти не можуть його читати або фільтрувати за ним.",
  "error.crm.sourceOwned":
    "Цим рядком керує Stripe. Зміни його у Stripe — CRM отримає зміни під час наступної синхронізації.",
  "error.crm.sourceConnected": "Stripe уже підключено до цієї CRM.",
  "error.crm.sourceMissing": "Цього підключення Stripe більше немає.",
  "error.crm.sourceSecretKey":
    "Це секретний ключ, який може змінювати твій обліковий запис Stripe. Створи обмежений ключ лише з правами на читання.",
  "error.crm.sourceInvalidKey": "Stripe не приймає цей ключ. Скопіюй обмежений ключ знову.",
  "error.crm.sourcePermission":
    "Цей ключ не може читати клієнтів, рахунки, підписки, події та продукти. Надай йому дозвіл на читання цих даних.",
  "error.crm.sourceRateLimited": "Stripe отримав забагато запитів. Спробуй за хвилину.",
  "error.crm.sourceNetwork": "OpenBot не може підключитися до Stripe. Перевір інтернет-з’єднання.",
  "error.crm.sourceFailed": "Stripe надіслав відповідь, яку OpenBot не може прочитати. Спробуй пізніше.",
  "error.crm.sourceKeySaveFailed": "OpenBot не може зберегти ключ Stripe на цьому комп’ютері.",
  "error.crm.off":
    "CRM вимкнено. Власник або адміністратор може ввімкнути її в Налаштуваннях сервера > Експериментальні.",
  "error.crm.settingsSaveFailed": "OpenBot не може зберегти налаштування CRM на цьому сервері.",
} as const satisfies PartialTranslation<typeof source>;
