import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.unavailable": "На цьому комп’ютері немає сховища секретів, тому Сейф не може зберігати елементи.",
  "error.vault.unreadable": "Файл Сейфа неможливо прочитати. Скинь Сейф, щоб користуватися ним знову.",
  "error.vault.tooLarge": "Сейф переповнений. Видали частину елементів і спробуй ще раз.",
  "error.vault.itemMissing": "Цього елемента більше немає в Сейфі.",
  "error.vault.valueTooLong": "Значення задовге.",
  "error.vault.websiteInvalid": "Введи адресу сайту з HTTP або HTTPS.",
  "error.vault.passwordRequired": "Введи пароль.",
  "error.vault.twoStepKeyInvalid":
    "Це не ключ двоетапної перевірки. Введи ключ налаштування або посилання otpauth:// сайту.",
  "error.vault.cardNumberInvalid": "Введи коректний номер картки.",
  "error.vault.securityCodeInvalid": "Введи код безпеки з 3 або 4 цифр.",
  "error.vault.expiryInvalid": "Введи коректні місяць і рік завершення дії.",
  "error.vault.contactEmpty": "Введи ім’я, адресу, номер телефону або електронну пошту.",
  "error.vault.contactMissing": "Платіжного контакту більше немає в Сейфі.",
  "error.vault.apiKeyRequired": "Введи API-ключ.",
  "error.vault.apiKeyNameInvalid":
    "Введи назву змінної з великих літер A–Z, цифр і символу _, що починається з літери, наприклад OPENAI_API_KEY.",
  "error.vault.apiKeyNameTaken": "У Сейфі вже є API-ключ із такою назвою змінної.",
  "error.vault.apiKeyAgentTaken": "Обраний агент уже має API-ключ із такою назвою змінної.",
  "error.vault.agentsRequired": "Обери принаймні одного агента.",
  "error.vault.csvInvalid": "Цей файл не є експортом паролів у форматі CSV.",
  "error.vault.csvTooLarge": "Файл CSV завеликий.",
} as const satisfies PartialTranslation<typeof source>;
