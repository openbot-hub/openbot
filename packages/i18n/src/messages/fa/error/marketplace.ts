import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/marketplace";

export const messages = {
  "error.marketplace.timezoneInvalid": "منطقه زمانی محلی نامعتبر است.",
  "error.marketplace.installedAgentMissing": "عامل نصب شده دیگر وجود ندارد.",
  "error.marketplace.differentListing": "این عامل محلی از یک عامل بازار متفاوت نصب شده است.",
  "error.marketplace.marketplaceAvatarInvalid": "آواتار عامل بازار نامعتبر است.",
  "error.marketplace.shareCardInvalid": "کارت اشتراک نامعتبر است.",
  "error.marketplace.cannotPublish": "این عامل قابل انتشار نیست.",
  "error.marketplace.templateName": {
    one: "به این عامل نامی از 1 تا نویسه {count} بدهید.",
    other: "به این عامل نامی از 1 تا نویسه {count} بدهید.",
  },
  "error.marketplace.templateRole": {
    one: "نقش طولانی تر از شخصیت‌های {count} است. کوتاهش کن",
    other: "نقش طولانی تر از شخصیت‌های {count} است. کوتاهش کن",
  },
  "error.marketplace.templateNoInstructions": "قبل از انتشار دستورالعمل‌ها را به این عامل اضافه کنید.",
  "error.marketplace.templateInstructions": {
    one: "دستورالعمل‌ها طولانی تر از کاراکترهای {count} هستند. آنها را کوتاه کنید.",
    other: "دستورالعمل‌ها طولانی تر از کاراکترهای {count} هستند. آنها را کوتاه کنید.",
  },
  "error.marketplace.templateAvatar": "آواتار این عامل معتبر نیست. دوباره آن را در تنظیمات عامل انتخاب کنید.",
  "error.marketplace.templateSkills": {
    one: "یک عامل می تواند تا مهارت‌های {count} را منتشر کند. برخی از آنها را حذف کنید.",
    other: "یک عامل می تواند تا مهارت‌های {count} را منتشر کند. برخی از آنها را حذف کنید.",
  },
  "error.marketplace.templateLocalSkills": {
    one: "یک عامل می تواند تا {count} مهارت‌های محلی را منتشر کند. برخی از آنها را حذف کنید.",
    other: "یک عامل می تواند تا {count} مهارت‌های محلی را منتشر کند. برخی از آنها را حذف کنید.",
  },
  "error.marketplace.templateSkill": 'مهارت "{name}" قابل انتشار نیست. نام و SKILL.md آن را بررسی کنید.',
  "error.marketplace.templateRoutines": {
    one: "یک عامل می تواند تا {count} روتین را منتشر کند. برخی از آنها را حذف کنید.",
    other: "یک عامل می تواند تا {count} روتین را منتشر کند. برخی از آنها را حذف کنید.",
  },
  "error.marketplace.templateRoutine": {
    one: 'روال "{name}" به نامی حداکثر از نویسه‌های {count} و یک دستورالعمل نیاز دارد.',
    other: 'روال "{name}" به نامی حداکثر از نویسه‌های {count} و یک دستورالعمل نیاز دارد.',
  },
  "error.marketplace.templateRoutineNoName": "بدون نام",
  "error.marketplace.templateTooLarge":
    "این عامل برای انتشار بیش از حد بزرگ است. دستورالعمل‌ها، مهارت‌ها یا روال‌های آن را کوتاه کنید.",
  "error.marketplace.linkInvalid": "لینک عامل نامعتبر است.",
  "error.marketplace.changedSinceOpened":
    "این عامل پس از باز کردن آن تغییر کرد. برای بررسی نسخه جدید لینک را دوباره باز کنید.",
  "error.marketplace.avatarInvalid": "آواتار عامل نامعتبر است.",
  "error.marketplace.secretInName": "قبل از انتشار، راز یا آدرس ایمیل را از نام حذف کنید.",
  "error.marketplace.secretInTitle": "قبل از انتشار، راز یا آدرس ایمیل را از عنوان حذف کنید.",
  "error.marketplace.secretInInstructions": "قبل از انتشار، راز یا آدرس ایمیل را از دستورالعمل‌ها حذف کنید.",
  "error.marketplace.secretInRoutine": 'قبل از انتشار، راز یا آدرس ایمیل را از روتین "{name}" حذف کنید.',
  "error.marketplace.secretInSkill": 'قبل از انتشار، راز یا آدرس ایمیل را از مهارت "{name}" حذف کنید.',
  "error.marketplace.savedSecretInName":
    "یک کلمه در نام یک رمز عبور یا رمز دیگری است که OpenBot نگه می دارد یا حاوی آن است. آن کلمه یا آن راز را تغییر دهید، سپس دوباره منتشر کنید.",
  "error.marketplace.savedSecretInTitle":
    "یک کلمه در عنوان یک رمز عبور یا رمز دیگری است که OpenBot نگه می دارد یا حاوی آن است. آن کلمه یا آن راز را تغییر دهید، سپس دوباره منتشر کنید.",
  "error.marketplace.savedSecretInInstructions":
    "یک کلمه در دستورالعمل‌ها یک رمز عبور یا رمز دیگری است که OpenBot نگه می دارد یا حاوی آن است. آن کلمه یا آن راز را تغییر دهید، سپس دوباره منتشر کنید.",
  "error.marketplace.savedSecretInRoutine":
    'یک کلمه در روال "{name}" رمز عبور یا رمز دیگری است که OpenBot آن را نگه می دارد، یا حاوی آن است. آن کلمه یا آن راز را تغییر دهید، سپس دوباره منتشر کنید.',
  "error.marketplace.savedSecretInSkill":
    'کلمه ای در مهارت "{name}" رمز عبور یا رمز دیگری است که OpenBot آن را نگه می دارد یا حاوی آن است. آن کلمه یا آن راز را تغییر دهید، سپس دوباره منتشر کنید.',
  "error.marketplace.catalogLoadFailed": "بازار بارگیری نشد. دوباره امتحان کنید.",
  "error.marketplace.templateUnreadable": "این عامل مشترک خوانده نشد. ممکن است صاحبش آن را حذف کرده باشد.",
} as const satisfies PartialTranslation<typeof source>;
