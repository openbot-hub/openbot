import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/skill";

export const messages = {
  "error.skill.symlinks": "بسته‌های مهارت نمی‌توانند حاوی پیوندهای نمادین باشند.",
  "error.skill.expandedTooLarge": "حجم مهارت استخراج‌شده باید کمتر از {limit} MB باشد.",
  "error.skill.irregularEntry": "بسته‌های مهارت فقط می‌توانند شامل فایل‌ها و پوشه‌های معمولی باشند.",
  "error.skill.packageTooLarge": "حجم بسته مهارت باید کمتر از {limit} MB باشد.",
  "error.skill.missingSkillFile": "بسته مهارت باید در ریشه خود دارای فایل SKILL.md باشد.",
  "error.skill.frontmatterMissing": "فایل SKILL.md باید با frontmatter در قالب YAML شروع شود.",
  "error.skill.metadataInvalid": "فراداده SKILL.md نامعتبر است.",
  "error.skill.nameAndDescriptionRequired": "فایل SKILL.md به نام و توضیحات معتبر نیاز دارد.",
  "error.skill.zipInvalid": "فایل ZIP انتخاب‌شده نامعتبر است.",
  "error.skill.fileCountInvalid": "تعداد فایل‌های بسته مهارت نامعتبر است.",
  "error.skill.slugInvalid": "نام مهارت نمی‌تواند یک نامک (slug) معتبر بسازد.",
  "error.skill.tooManyFiles": "یک مهارت حداکثر می‌تواند {limit} فایل داشته باشد.",
  "error.skill.unsafeFile": "بسته مهارت حاوی یک فایل ناامن است: {name}",
  "error.skill.markdownTooLarge": "حجم فایل SKILL.md بیشتر از 256 KB است.",
  "error.skill.markdownUnreadable": "خواندن فایل SKILL.md ناموفق بود.",
  "error.skill.frontmatterInvalid": "بخش frontmatter در SKILL.md یک YAML معتبر نیست.",
  "error.skill.descriptionLength": "فایل SKILL.md به توضیحاتی با طول 1 تا {limit} نویسه نیاز دارد.",
  "error.skill.nameMismatch": "فایل SKILL.md باید دارای «name: {slug}» باشد، هم‌نام با پوشه خود.",
  "error.skill.localHasNoVersion": "مهارت محلی نسخه منتشرشده ندارد.",
  "error.skill.publishLocalFirst": "پیش از انتشار این عامل، مهارت‌های محلی را به‌صورت جداگانه منتشر کنید.",
  "error.skill.bundleMismatch": "مهارت دانلودشده با رکورد امضاشده کاتالوگ مطابقت نداشت.",
  "error.skill.metadataMismatch": "فراداده مهارت دانلودشده با کاتالوگ مطابقت ندارد.",
  "error.skill.folderTaken": "یک مهارت نصب‌شده دیگر از این نام پوشه استفاده می‌کند.",
  "error.skill.replaceModified": "این مهارت تغییرات محلی دارد. برای ادامه، جایگزینی را تأیید کنید.",
  "error.skill.removeModified": "این مهارت تغییرات محلی دارد. برای حذف آن تغییرات، برداشتن را تأیید کنید.",
  "error.skill.notFound": "مهارت یافت نشد.",
  "error.skill.folderSkillToggle":
    "OpenBot این مهارت را نصب نکرده است، بنابراین نمی‌تواند آن را روشن یا خاموش کند. آن را در {location} ویرایش کنید یا بردارید.",
  "error.skill.disableModified":
    "این مهارت تغییرات محلی دارد. پیش از غیرفعال کردن آن، هر دو نسخه ارائه‌دهنده را ذخیره یا هماهنگ کنید.",
  "error.skill.disableDifferentChanges":
    "این مهارت به دو شکل متفاوت تغییر کرده است. از عامل بخواهید فقط یک نسخه را نگه دارد، سپس دوباره مهارت را خاموش کنید.",
  "error.skill.disableNeedsRepair": "این مهارت پیش از غیرفعال شدن نیاز به تعمیر دارد.",
  "error.skill.enableNeedsRepair": "این مهارت پیش از فعال شدن نیاز به تعمیر دارد.",
  "error.skill.providerFolderOccupied":
    "پوشه ارائه‌دهنده این مهارت اشغال شده است. پیش از فعال کردن آن، فایل‌هایش را منتقل یا هماهنگ کنید.",
  "error.skill.chooseLocalAgent": "ابتدا یک عامل محلی انتخاب کنید.",
  "error.skill.localLibraryUnavailable": "کتابخانه مهارت محلی در دسترس نیست.",
  "error.skill.lockInvalid": "رکورد مهارت نصب‌شده نامعتبر است و بدون تغییر باقی ماند.",
  "error.skill.recordDamaged": "رکورد نصب این مهارت آسیب دیده است. مهارت را تعمیر کنید یا بردارید.",
  "error.skill.installPathSymlink": "مسیرهای نصب مهارت نمی‌توانند حاوی پیوندهای نمادین باشند.",
  "error.skill.duplicateSlug": "دو مهارت با نام «{slug}» وجود دارد. پیش از انتشار، نام یکی از آن‌ها را تغییر دهید.",
  "error.skill.publishNeedsRepair": "{name} تغییرات محلی دارد یا پیش از انتشار نیاز به تعمیر دارد.",
  "error.skill.publishUntracked":
    "{name} پیش از افزوده شدن ردیابی دقیق نسخه نصب شده است. پیش از انتشار، آن را به‌روزرسانی یا تعمیر کنید.",
  "error.skill.tooManySkills": "هر عامل می‌تواند حداکثر {limit} مهارت داشته باشد.",
  "error.skill.ownSkillExists":
    "این عامل از قبل مهارت خودش را با نام {slug} دارد. از عامل بخواهید نام آن را تغییر دهد یا آن را حذف کند، سپس این مهارت را دوباره اضافه کنید.",
  "error.skill.ownCopyOlder":
    "مهارت {slug} متعلق به خود این عامل نسخه قدیمی‌تری از این مهارت است. فایل‌های آن را با این بازبینی جایگزین کنید و سپس مهارت را دوباره اضافه کنید.",
  "error.skill.managedSlug":
    "OpenBot به هر عامل مهارت {slug} مخصوص خودش را می‌دهد. نام دیگری برای این مهارت انتخاب کنید.",
  "error.skill.templateMarkdownTooLarge": "{name}: حجم SKILL.md بیشتر از 64 KB است. پیش از انتشار آن را کوتاه کنید.",
  "error.skill.localNoRevisions": "مهارت محلی هیچ بازبینی منتشرشده‌ای ندارد.",
  "error.skill.localNotFound": "این مهارت محلی وجود ندارد. شناسه آن را در فهرست مهارت‌های محلی بررسی کنید.",
  "error.skill.localRevisionNotFound": "این مهارت محلی بازبینی {revision} ندارد. آخرین بازبینی آن {latest} است.",
  "error.skill.localRevisionDamaged":
    "بازبینی {revision} این مهارت آسیب دیده است. مهارت را دوباره از پوشه آن ذخیره کنید. اگر ناموفق بود، پوشه آن را کپی کنید، نصب مهارت را حذف کنید و سپس دوباره از روی کپی آن را بسازید.",
  "error.skill.localRevisionAhead":
    "بازبینی {revision} این مهارت هنوز وجود ندارد. آخرین بازبینی آن {latest} است. مقدار expectedRevision را روی {latest} تنظیم کنید.",
  "error.skill.localRevisionChanged":
    "این مهارت پس از بازبینی {revision} تغییر کرده است. آخرین بازبینی آن {latest} است. پیش از بازنگری، آن را بخوانید.",
  "error.skill.localNameTaken": "یک مهارت محلی با این نام از قبل وجود دارد. به‌جای آن، آن را بازنگری کنید.",
  "error.skill.localNameClash":
    "این نام و مهارت محلی «{name}» هر دو به «{slug}» تبدیل می‌شوند. برای تغییر آن مهارت، آن را بازنگری کنید. برای افزودن مهارت جدید، حروف لاتین یا ارقام این نام را تغییر دهید.",
  "error.skill.localKeepName": "هنگام بازنگری مهارت، نام آن را بدون تغییر نگه دارید.",
  "error.skill.localRelativeFolder": "از یک پوشه مهارت نسبی درون فضای کار فعلی عامل استفاده کنید.",
  "error.skill.localSourceOutside": "منبع مهارت باید درون فضای کار عامل باشد.",
  "error.skill.localSourceNotFolder": "منبع مهارت باید یک پوشه باشد.",
  "error.skill.localMissingSkillFile": "پوشه مهارت باید در ریشه خود دارای فایل SKILL.md باشد.",
  "error.skill.pathSymlink": "مسیرهای مهارت نمی‌توانند حاوی پیوندهای نمادین باشند.",
  "error.skill.folderNotRead": "{provider} پوشه {folder} را نمی‌خواند. این پوشه را در {target} کپی کنید.",
  "error.skill.githubLinkInvalid": "لینک یک مخزن یا پوشه GitHub را بچسبانید.",
  "error.skill.githubNotFound": "OpenBot نمی‌تواند {repository} را باز کند. مخزن خصوصی است یا وجود ندارد.",
  "error.skill.githubNoSkills": "هیچ فایل SKILL.md در {folder} وجود ندارد.",
  "error.skill.githubUnavailable": "OpenBot اکنون نمی‌تواند GitHub را بخواند. بعداً دوباره تلاش کنید.",
  "error.skill.githubRateLimited":
    "GitHub تعداد دفعاتی را که OpenBot می‌تواند بدون حساب به آن دسترسی داشته باشد محدود می‌کند. یک ساعت دیگر دوباره تلاش کنید.",
  "error.skill.githubTooLarge": "OpenBot نمی‌تواند همه فایل‌های {repository} را بخواند. مخزن بیش از حد بزرگ است.",
  "error.skill.githubHostTooOld": "برای افزودن مهارت از GitHub، این سرور را به‌روزرسانی کنید.",
  "error.skill.publishGithub": "{name} از GitHub آمده است. فقط می‌توانید مهارت‌هایی را منتشر کنید که خودتان ساخته‌اید.",
} as const satisfies PartialTranslation<typeof source>;
