import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/voice";

export const messages = {
  "error.voice.downloadFailed": "Не вдалося завантажити голосову модель. Спробуй ще раз.",
  "error.voice.downloadUnreachable":
    "Не вдалося підключитися до huggingface.co для завантаження голосової моделі. Перевір інтернет-з’єднання та параметри проксі й спробуй ще раз.",
  "error.voice.downloadDiskSpace":
    "Недостатньо вільного місця на диску для голосової моделі. Звільни трохи місця та спробуй ще раз.",
  "error.voice.downloadDamaged": "Завантажену голосову модель пошкоджено. Спробуй ще раз.",
  "error.voice.downloadUnavailable": "huggingface.co зараз не може надіслати голосову модель. Спробуй пізніше.",
  "error.voice.downloadStopped": "Завантаження голосової моделі зупинено.",
  "error.voice.removeBusy": "Зачекай завершення розшифрування голосу, перш ніж видаляти модель.",
  "error.voice.removeFailed": "Не вдалося видалити голосову модель. Спробуй ще раз.",
  "error.voice.runtimeUnavailable": "Локальне розшифрування голосу недоступне на цій платформі.",
  "error.voice.modelUnavailable": "Голосова модель недоступна.",
  "error.voice.transcriptionTimedOut": "Час розшифрування голосу вичерпано.",
  "error.voice.prepareRequired":
    "Локальне розшифрування голосу недоступне. Запусти `bun run voice:prepare` і перезапусти OpenBot.",
  "error.voice.runtimeLoadFailed":
    "Локальне розшифрування голосу не змогло запуститися. Онови OpenBot або обери хмарну модель диктування чи голосовий сервер у розділі «Налаштування → Голос».",
  "error.voice.transcriptionFailed": "OpenBot не зміг розшифрувати цей запис.",
  "error.voice.notUnderstood":
    "OpenBot не зміг розпізнати цей запис. Скажи ще раз або перевір мову та модель розпізнавання мовлення в розділі «Налаштування → Голос».",
  "error.voice.videoModelMissing":
    "У розділі «Налаштування → Голос» не налаштовано модель розпізнавання мовлення для записів.",
  "error.voice.videoModelMissingServer":
    "На цьому сервері не налаштовано модель розпізнавання мовлення. Власник або адміністратор може налаштувати її в налаштуваннях сервера, у розділі «Розпізнавання мовлення».",
  "error.voice.cloud.keyRequired": "Додай свій API-ключ {provider} у розділі «Налаштування → Голос».",
  "error.voice.cloud.keyRejected": "{provider} не прийняв API-ключ. Перевір ключ у розділі «Налаштування → Голос».",
  "error.voice.cloud.quotaExceeded": "Твою квоту {provider} вичерпано.",
  "error.voice.cloud.rateLimited": "{provider} зараз зайнятий. Спробуй за мить.",
  "error.voice.cloud.termsRequired": "Прийми умови ElevenLabs у своєму обліковому записі ElevenLabs і спробуй ще раз.",
  "error.voice.cloud.streamEnded": "Потік диктування завершився. Запиши ще раз.",
  "error.voice.cloud.tooLong": "Запис задовгий.",
  "error.voice.cloud.keySaveFailed": "Не вдалося зберегти API-ключ {provider}.",
  "error.voice.speech.runtimeUnavailable": "Локальне озвучення недоступне на цій платформі.",
  "error.voice.speech.modelRequired": "Завантаж модель озвучення в розділі «Налаштування → Голос».",
  "error.voice.speech.timedOut": "Час озвучення відповіді вичерпано.",
  "error.voice.speech.failed": "OpenBot не зміг озвучити відповідь.",
  "error.voice.speech.providerFailed": "{provider} не надіслав аудіо. Спробуй ще раз.",
  "error.voice.speech.providerRefused": "{provider} відмовився створити аудіо: {reason}",
  "error.voice.speech.providerUnreachable": "Не вдалося підключитися до {provider}. Перевір з’єднання.",
  "error.voice.recordingNotKept": "OpenBot не зміг зберегти голосовий запис.",
  "error.voice.live.timedOut": "Живий голос Codex не запустився вчасно. Спробуй ще раз.",
  "error.voice.live.failed": "Живий голос зупинився: {reason}",
  "error.voice.live.disconnected": "Живий голос відключено.",
  "error.voice.live.connectionLost": "Живий голос втратив з’єднання. Увімкни мікрофон, щоб запустити його знову.",
  "error.voice.live.startFailed":
    "Живий голос не зміг запуститися. Спробуй пізніше або вимкни живий голос у Налаштуваннях, щоб спілкуватися голосом. Причина: {reason}",
  "error.voice.live.hostFailed":
    "Сервер не зміг запустити живий голос. Якщо там працює старіша версія OpenBot, попроси власника оновити OpenBot на тому комп’ютері та спробуй ще раз. Або вимкни живий голос у Налаштуваннях, щоб спілкуватися голосом.",
  "error.voice.live.signIn": "Увійди в Codex зі своїм обліковим записом ChatGPT, щоб використовувати живий голос.",
  "error.voice.live.chooseAccount":
    "Цей обліковий запис ChatGPT не підтримує живий голос. У розділі «Налаштування → Голос» обери обліковий запис, тариф якого включає голос.",
  "error.voice.live.unavailable": "OpenAI не зміг запустити живий голос. Проблема на боці OpenAI. Спробуй пізніше.",
  "error.voice.live.refused":
    "OpenAI відхилив запуск живого голосу. Спробуй пізніше або вимкни живий голос у Налаштуваннях, щоб спілкуватися голосом.",
  "error.voice.live.off": "Живий голос Codex вимкнено. Увімкни його в розділі «Налаштування → Голос».",
  "error.voice.geminiLive.off": "Живий голос Gemini вимкнено. Увімкни його в розділі «Налаштування → Голос».",
  "error.voice.geminiLive.serverKeyRequired":
    "Цей сервер не має API-ключа Gemini. Власник або адміністратор додає його в розділі «Налаштування сервера → Типові параметри агента».",
  "error.voice.geminiLive.serverKeyRejected":
    "Google не прийняв API-ключ Gemini цього сервера. Власник або адміністратор змінює його в розділі «Налаштування сервера → Типові параметри агента».",
  "error.voice.geminiLive.unavailable": "Цей API-ключ Gemini не може використовувати Gemini 4 Live.",
  "error.voice.geminiLive.failed": "Живий голос Gemini не зміг запуститися: {reason}",
  "error.voice.geminiLive.badAnswer": "Google надіслав відповідь, яку OpenBot не може прочитати. Спробуй ще раз.",
  "error.voice.geminiLive.connectionLost":
    "Живий голос Gemini втратив з’єднання. Увімкни мікрофон, щоб запустити його знову.",
  "error.voice.server.routeOff": "Голосовий сервер не налаштовано для цього. Перевір Налаштування → Голос.",
  "error.voice.server.keyRefused": "{host} відхилив API-ключ.",
  "error.voice.server.invalidAnswer": "{host} не надіслав OpenAI-сумісну відповідь.",
  "error.voice.server.invalidAudio":
    "{host} надіслав аудіо, яке OpenBot не може відтворити. Використовуй сервер, що надсилає WAV.",
  "error.voice.server.tooLarge": "Відповідь від {host} завелика.",
  "error.voice.server.modelUnsupported":
    "{host} не може розшифровувати за допомогою {model}. У розділі «Налаштування → Голос» обери іншу модель диктування для голосового сервера.",
  "error.voice.host.preparing": "Сервер завантажує модель розпізнавання мовлення. Спробуй за кілька хвилин.",
  "error.voice.host.notSetUp":
    "На цьому сервері не налаштовано розпізнавання мовлення. Попроси його власника налаштувати це в розділі «Налаштування → Голос».",
  "error.voice.host.invalidRecording": "Запис некоректний. Запиши ще раз.",
  "error.voice.host.tooLong": "Запис задовгий. Говори не довше 2 хвилин.",
} as const satisfies PartialTranslation<typeof source>;
