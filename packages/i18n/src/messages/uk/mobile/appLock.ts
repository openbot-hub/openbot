import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/appLock";

export const messages = {
  "mobile.appLock.title": "Блокування",
  "mobile.appLock.method.pin": "PIN-код",
  "mobile.appLock.method.faceId": "Face ID",
  "mobile.appLock.method.touchId": "Touch ID",
  "mobile.appLock.method.phone": "Як на телефоні",
  "mobile.appLock.methods.title": "Розблокування",
  "mobile.appLock.methods.footer":
    "Увімкни PIN-код, {method} або обидва способи. Щойно ти вийдеш із OpenBot, застосунок заблокується. Коли повернешся, обери один зі способів розблокування.",
  "mobile.appLock.methods.footerPinOnly":
    "Увімкни PIN-код. Коли ти вийдеш із OpenBot, застосунок заблокується, а після повернення попросить PIN-код.",
  "mobile.appLock.changePin": "Змінити PIN",
  "mobile.appLock.lockAfter.title": "Блокувати OpenBot",
  "mobile.appLock.lockAfter.immediately": "Одразу",
  "mobile.appLock.lockAfter.minutes": {
    one: "Через {count} хвилину",
    few: "Через {count} хвилини",
    many: "Через {count} хвилин",
    other: "Через {count} хвилини",
  },
  "mobile.appLock.lockAfter.hours": {
    one: "Через {count} годину",
    few: "Через {count} години",
    many: "Через {count} годин",
    other: "Через {count} години",
  },
  "mobile.appLock.lockWithPhone": "Під час блокування телефона",
  "mobile.appLock.lockAfter.footer":
    "Відлік починається, коли ти залишаєш OpenBot. Після перезапуску OpenBot завжди блокується.",
  "mobile.appLock.device.turnOnPrompt": "Увімкни {method} для OpenBot",
  "mobile.appLock.device.failed": "{method} не підтверджено. Спробуй ще раз.",
  "mobile.appLock.device.unavailable": "Спершу встанови код доступу на телефоні.",
  "mobile.appLock.pinSetup.title": "PIN-код",
  "mobile.appLock.pinSetup.enter": "Введи новий PIN із 4 цифр",
  "mobile.appLock.pinSetup.confirm": "Повтори PIN-код",
  "mobile.appLock.pinSetup.mismatch": "PIN-коди різні. Спробуй ще раз.",
  "mobile.appLock.pinSetup.saveFailed": "Не вдалося зберегти PIN-код. Спробуй ще раз.",
  "mobile.appLock.lock.title": "OpenBot заблоковано",
  "mobile.appLock.lock.confirmTitle": "Підтвердь, що це ти",
  "mobile.appLock.lock.enterPin": "Введи PIN-код",
  "mobile.appLock.lock.unlockPrompt": "Розблокувати OpenBot",
  "mobile.appLock.lock.useDevice": "Застосуй {method}",
  "mobile.appLock.lock.unlock": "Розблокуй",
  "mobile.appLock.lock.wrongPin": "Хибний PIN-код.",
  "mobile.appLock.lock.attemptsLeft": {
    one: "Хибний PIN. До виходу залишилася {count} спроба.",
    few: "Хибний PIN. До виходу залишилися {count} спроби.",
    many: "Хибний PIN. До виходу залишилося {count} спроб.",
    other: "Хибний PIN. До виходу залишилося {count} спроби.",
  },
  "mobile.appLock.lock.waitSeconds": {
    one: "Забагато спроб. Повтори через {count} секунду.",
    few: "Забагато спроб. Повтори через {count} секунди.",
    many: "Забагато спроб. Повтори через {count} секунд.",
    other: "Забагато спроб. Повтори через {count} секунди.",
  },
  "mobile.appLock.lock.waitMinutes": {
    one: "Забагато спроб. Повтори через {count} хвилину.",
    few: "Забагато спроб. Повтори через {count} хвилини.",
    many: "Забагато спроб. Повтори через {count} хвилин.",
    other: "Забагато спроб. Повтори через {count} хвилини.",
  },
  "mobile.appLock.lock.checkFailed": "Не вдалося перевірити PIN-код. Спробуй ще раз.",
  "mobile.appLock.lock.pinMissing":
    "На телефоні немає PIN-коду для OpenBot. Вийди з облікового запису, щоб скинути блокування.",
  "mobile.appLock.lock.loadFailed": "Не вдалося прочитати налаштування блокування.",
  "mobile.appLock.lock.retry": "Повтори",
  "mobile.appLock.lock.forgotPin": "Забуто PIN?",
  "mobile.appLock.lock.signOut": "Вийти",
  "mobile.appLock.lock.signOutTitle": "Вийти з OpenBot?",
  "mobile.appLock.lock.signOutBody":
    "Блокування застосунку буде знято, а сеанс на телефоні завершено. Щоб підключитися знову, відскануй новий код з OpenBot на комп’ютері.",
  "mobile.appLock.lock.delete": "Стерти цифру",
  "mobile.appLock.lock.progress": {
    one: "Введено {count} з 4 цифр",
    few: "Введено {count} з 4 цифр",
    many: "Введено {count} з 4 цифр",
    other: "Введено {count} з 4 цифр",
  },
} as const satisfies PartialTranslation<typeof source>;
