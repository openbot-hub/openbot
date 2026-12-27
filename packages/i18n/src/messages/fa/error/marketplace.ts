import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/marketplace";

export const messages = {
  "error.marketplace.timezoneInvalid": "منطقه زمانی محلی نامعتبر است.",
  "error.marketplace.installedAgentMissing": "عامل نصب‌شده دیگر وجود ندارد.",
  "error.marketplace.differentListing": "این عامل محلی از یک عامل فروشگاه متفاوت نصب شده است.",
  "error.marketplace.marketplaceAvatarInvalid": "آواتار عامل فروشگاه نامعتبر است.",
  "error.marketplace.shareCardInvalid": "کارت اشتراک‌گذاری نامعتبر است.",
  "error.marketplace.cannotPublish": "انتشار این عامل ممکن نیست.",
  "error.marketplace.templateName": {
    one: "برای این عامل نامی بین 1 تا {count} کاراکتر انتخاب کنید.",
    other: "برای این عامل نامی بین 1 تا {count} کاراکتر انتخاب کنید.",
  },
  "error.marketplace.templateRole": {
    one: "نقش طولانی‌تر از {count} کاراکتر است. آن را کوتاه کنید.",
    other: "نقش طولانی‌تر از {count} کاراکتر است. آن را کوتاه کنید.",
  },
  "error.marketplace.templateNoInstructions": "پیش از انتشار این عامل، دستورالعمل‌هایی به آن اضافه کنید.",
  "error.marketplace.templateInstructions": {
    one: "دستورالعمل‌ها طولانی‌تر از {count} کاراکتر هستند. آن‌ها را کوتاه کنید.",
    other: "دستورالعمل‌ها طولانی‌تر از {count} کاراکتر هستند. آن‌ها را کوتاه کنید.",
  },
  "error.marketplace.templateAvatar": "آواتار این عامل معتبر نیست. آن را دوباره در تنظیمات عامل انتخاب کنید.",
  "error.marketplace.templateSkills": {
    one: "هر عامل می‌تواند حداکثر {count} مهارت منتشر کند. برخی از آن‌ها را بردارید.",
    other: "هر عامل می‌تواند حداکثر {count} مهارت منتشر کند. برخی از آن‌ها را بردارید.",
  },
  "error.marketplace.templateLocalSkills": {
    one: "هر عامل می‌تواند حداکثر {count} مهارت محلی منتشر کند. برخی از آن‌ها را بردارید.",
    other: "هر عامل می‌تواند حداکثر {count} مهارت محلی منتشر کند. برخی از آن‌ها را بردارید.",
  },
  "error.marketplace.templateSkill": "انتشار مهارت «{name}» ممکن نیست. نام و فایل SKILL.md آن را بررسی کنید.",
  "error.marketplace.templateRoutines": {
    one: "هر عامل می‌تواند حداکثر {count} روتین منتشر کند. برخی از آن‌ها را بردارید.",
    other: "هر عامل می‌تواند حداکثر {count} روتین منتشر کند. برخی از آن‌ها را بردارید.",
  },
  "error.marketplace.templateRoutine": {
    one: "روتین «{name}» به نامی حداکثر تا {count} کاراکتر و یک دستورالعمل نیاز دارد.",
    other: "روتین «{name}» به نامی حداکثر تا {count} کاراکتر و یک دستورالعمل نیاز دارد.",
  },
  "error.marketplace.templateRoutineNoName": "بدون نام",
  "error.marketplace.templateTooLarge":
    "حجم این عامل برای انتشار زیاد است. دستورالعمل‌ها، مهارت‌ها یا روتین‌های آن را کوتاه کنید.",
  "error.marketplace.linkInvalid": "لینک عامل نامعتبر است.",
  "error.marketplace.changedSinceOpened":
    "این عامل پس از باز کردن شما تغییر کرده است. برای بررسی نسخه جدید، لینک را دوباره باز کنید.",
  "error.marketplace.avatarInvalid": "آواتار عامل نامعتبر است.",
  "error.marketplace.secretInName": "پیش از انتشار، اطلاعات محرمانه یا نشانی ایمیل را از نام بردارید.",
  "error.marketplace.secretInTitle": "پیش از انتشار، اطلاعات محرمانه یا نشانی ایمیل را از عنوان بردارید.",
  "error.marketplace.secretInInstructions": "پیش از انتشار، اطلاعات محرمانه یا نشانی ایمیل را از دستورالعمل‌ها بردارید.",
  "error.marketplace.secretInRoutine": "پیش از انتشار، اطلاعات محرمانه یا نشانی ایمیل را از روتین «{name}» بردارید.",
  "error.marketplace.secretInSkill": "پیش از انتشار، اطلاعات محرمانه یا نشانی ایمیل را از مهارت «{name}» بردارید.",
  "error.marketplace.savedSecretInName":
    "یک واژه در نام، برابر با یا شامل رمز عبور یا اطلاعات محرمانه دیگری است که OpenBot نگهداری می‌کند. آن واژه یا اطلاعات محرمانه را تغییر دهید و دوباره منتشر کنید.",
  "error.marketplace.savedSecretInTitle":
    "یک واژه در عنوان، برابر با یا شامل رمز عبور یا اطلاعات محرمانه دیگری است که OpenBot نگهداری می‌کند. آن واژه یا اطلاعات محرمانه را تغییر دهید و دوباره منتشر کنید.",
  "error.marketplace.savedSecretInInstructions":
    "یک واژه در دستورالعمل‌ها، برابر با یا شامل رمز عبور یا اطلاعات محرمانه دیگری است که OpenBot نگهداری می‌کند. آن واژه یا اطلاعات محرمانه را تغییر دهید و دوباره منتشر کنید.",
  "error.marketplace.savedSecretInRoutine":
    "یک واژه در روتین «{name}»، برابر با یا شامل رمز عبور یا اطلاعات محرمانه دیگری است که OpenBot نگهداری می‌کند. آن واژه یا اطلاعات محرمانه را تغییر دهید و دوباره منتشر کنید.",
  "error.marketplace.savedSecretInSkill":
    "یک واژه در مهارت «{name}»، برابر با یا شامل رمز عبور یا اطلاعات محرمانه دیگری است که OpenBot نگهداری می‌کند. آن واژه یا اطلاعات محرمانه را تغییر دهید و دوباره منتشر کنید.",
  "error.marketplace.catalogLoadFailed": "بارگذاری فروشگاه ممکن نشد. دوباره تلاش کنید.",
  "error.marketplace.templateUnreadable": "خواندن این عامل اشتراکی ممکن نشد. ممکن است مالک آن را برداشته باشد.",
} as const satisfies PartialTranslation<typeof source>;
