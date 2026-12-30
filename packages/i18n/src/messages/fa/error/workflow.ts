import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/workflow";

export const messages = {
  "error.workflow.missing": "این گردش کار دیگر وجود ندارد.",
  "error.workflow.versionMissing": "این نسخه از گردش کار دیگر وجود ندارد.",
  "error.workflow.annotation": "متن، یادداشت و شکل‌ها نمی‌توانند اتصال داشته باشند.",
  "error.workflow.port": "یک مرحله نمی‌تواند این نوع ورودی را بپذیرد.",
  "error.workflow.unknownValue":
    "این نسخه از OpenBot یکی از تنظیمات مرحله را نمی‌شناسد. OpenBot را به‌روزرسانی کنید و دوباره تلاش کنید.",
  "error.workflow.branch": "فقط یک شرط می‌تواند اتصال‌های «بله» و «خیر» داشته باشد.",
  "error.workflow.conditionBranch": "هر اتصال از یک شرط باید «بله» یا «خیر» باشد.",
  "error.workflow.duplicateEdge": "این دو مرحله از قبل این اتصال را دارند.",
  "error.workflow.serverTooOld":
    "این سرور از گردش کارها پشتیبانی نمی‌کند. OpenBot را روی رایانه‌ای که سرور را اجرا می‌کند به‌روزرسانی کنید.",
  "error.workflow.newerSteps":
    "این گردش کار مراحلی از نسخه جدیدتر OpenBot دارد. برای تغییر آن، OpenBot را به‌روزرسانی کنید.",
  "error.workflow.nodeUnsupported": "این نسخه از OpenBot هنوز نمی‌تواند مراحل تصویر، فایل و پیام را اجرا کند.",
  "error.workflow.approvalAlone":
    "مرحله تأیید به‌تنهایی اجرا نمی‌شود. گردش کار را اجرا کنید یا آن را از این مرحله شروع کنید.",
  "error.workflow.interrupted": "OpenBot هنگام اجرای این مرحله متوقف شد. دوباره آن را اجرا کنید.",
  "error.workflow.agentMissing": "یک عامل برای این مرحله انتخاب کنید.",
  "error.workflow.handoffFailed": "OpenBot نتوانست این مرحله را به عامل آن ارسال کند.",
  "error.workflow.agentStepEnded": "پیام عامل برای این مرحله پیش از پاسخ دادن آن حذف شد.",
  "error.workflow.agentStepStopped": "عامل پیش از پاسخ دادن به این مرحله متوقف شد. مرحله را دوباره اجرا کنید.",
  "error.workflow.conditionUnclear": "مدل پاسخ «بله» یا «خیر» نداد.",
  "error.workflow.answerInvalid":
    "پاسخ شامل فیلدهایی نبود که این مرحله درخواست می‌کند: {fields}. مرحله را دوباره اجرا کنید.",
  "error.workflow.answerSetup":
    "فیلدهای پاسخ این گردش کار در اینجا مشکل دارند: {fields}. گردش کار را اصلاح کنید و سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.answerSourceEnded":
    "این فیلدها مقداری ندارند، چون مرحله‌ای که آن‌ها را تولید می‌کند به پایان نرسیده است: {fields}. ابتدا آن مرحله را دوباره اجرا کنید.",
  "error.workflow.runInputInvalid":
    "ورودی اجرا با فیلدهای پاسخ آغازگر مطابقت ندارد: {fields}. یک شیء JSON شامل این فیلدها ارسال کنید.",
  "error.workflow.sourceNotDone":
    "یک مرحله پیش از این در آخرین اجرا ناموفق بوده یا متوقف شده است. ابتدا آن مرحله را دوباره اجرا کنید.",
  "error.workflow.checkInvalid":
    "بررسی تعریف‌شده برای این مرحله معتبر نیست. آن را اصلاح کنید و سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.modelFailed": "مدل نتوانست پاسخ دهد. مرحله را دوباره اجرا کنید.",
  "error.workflow.modelNoAnswer": "مدل پاسخ قابل استفاده‌ای نداد. مدل دیگری انتخاب کنید یا مرحله را دوباره اجرا کنید.",
  "error.workflow.modelStopped": "مدل پیش از پاسخ دادن متوقف شد. مرحله را دوباره اجرا کنید یا مدل دیگری انتخاب کنید.",
  "error.workflow.modelTimedOut":
    "مدل به‌موقع پاسخ نداد. تلاش کمتر یا مدل سریع‌تری برای این مرحله انتخاب کنید و سپس دوباره اجرا کنید.",
  "error.workflow.modelToolUse":
    "مدل تلاش کرد از یک ابزار استفاده کند، اما این مرحله فقط می‌تواند با متن پاسخ دهد. مرحله را دوباره اجرا کنید یا مدل دیگری برای آن انتخاب کنید.",
  "error.workflow.modelImageUnsupported":
    "مدل این مرحله نمی‌تواند تصاویر را بخواند. مدلی با این قابلیت انتخاب کنید یا اتصال تصویر را بردارید.",
  "error.workflow.modelImageType":
    "یک مرحله مدل فقط می‌تواند تصاویر PNG، JPEG، GIF و WebP را بخواند. تصویری با یکی از این قالب‌ها متصل کنید.",
  "error.workflow.modelUnavailable": "مدل این مرحله در دسترس نیست. مدل دیگری برای این مرحله انتخاب کنید.",
  "error.workflow.providerNoSteps":
    "{provider} نمی‌تواند مراحل گردش کار را اجرا کند. مدلی از یک ارائه‌دهنده دیگر برای این مرحله انتخاب کنید.",
  "error.workflow.providerBusy": "ارائه‌دهنده شلوغ است. چند دقیقه صبر کنید و سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.providerOffline":
    "OpenBot نتوانست به ارائه‌دهنده دسترسی پیدا کند. اتصال اینترنت را بررسی کنید و سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.providerBilling":
    "حساب اعتبار ندارد یا طرح آن شامل این مدل نیست. طرح را بررسی کنید یا مدل دیگری انتخاب کنید.",
  "error.workflow.modelRefused": "ارائه‌دهنده استفاده از این مدل را برای این حساب مجاز نمی‌داند. مدل دیگری انتخاب کنید.",
  "error.workflow.modelRefusedReason":
    "مدل دیگری انتخاب کنید. ارائه‌دهنده استفاده از این مدل را برای این حساب مجاز نمی‌داند: «{reason}»",
  "error.workflow.contentBlocked":
    "ارائه‌دهنده ورودی را مسدود کرد. ورودی یا پرامپت را تغییر دهید و سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.inputTooLong":
    "ورودی برای این مدل بیش از حد طولانی است. آن را کوتاه‌تر کنید یا مدل دیگری انتخاب کنید.",
  "error.workflow.requestRefused": "ارائه‌دهنده این مرحله را نپذیرفت. مدل دیگری انتخاب کنید.",
  "error.workflow.requestRefusedReason": "مدل دیگری انتخاب کنید. ارائه‌دهنده این مرحله را نپذیرفت: «{reason}»",
  "error.workflow.providerRefused": "مدل دیگری انتخاب کنید یا مرحله را دوباره اجرا کنید. پیام ارائه‌دهنده: «{reason}»",
  "error.workflow.modelBusy": "درخواست مدل دیگری در حال اجرا است. کمی بعد دوباره این مرحله را اجرا کنید.",
  "error.workflow.mediaFailed": "مدل نتوانست تصویر یا ویدیو را بسازد. مرحله را دوباره اجرا کنید.",
  "error.workflow.mediaNotMade": "مدل تصویر یا ویدیو را نساخت. پیام آن: {answer}",
  "error.workflow.pictureMissing": "تصویر دیگر روی سرور نیست. دوباره آن را ارسال کنید.",
  "error.workflow.pictureType": "از یک تصویر PNG، JPEG یا WebP استفاده کنید.",
  "error.workflow.assetType":
    "از یک تصویر PNG، JPEG یا WebP، ویدیوی MP4 یا MOV یا فایل صوتی MP3، M4A، WAV، AAC، OGG یا FLAC استفاده کنید.",
  "error.workflow.mediaInputMissing": "تصویری از مرحله قبلی در دسترس نیست. آن مرحله را دوباره اجرا کنید.",
  "error.workflow.mediaEmptyRequest": "توضیحی بنویسید یا مراحل قبلی را اجرا کنید تا یک متن یا تصویر وارد شود.",
  "error.workflow.mediaInputNotImage": "این مرحله فقط تصویر می‌پذیرد، نه ویدیو. اتصال ویدیو را بردارید.",
  "error.workflow.mediaInputTooLarge":
    "حجم یک تصویر برای این مرحله بیش از حد زیاد است. از تصاویری استفاده کنید که هرکدام حداکثر 7 MB و در مجموع حداکثر 14 MB باشند.",
  "error.workflow.mediaInputType":
    "این مدل فقط تصاویر PNG، JPEG و WebP را می‌پذیرد. تصویری با یکی از این قالب‌ها متصل کنید.",
  "error.workflow.creditMediaPictureRequired":
    "این مدل به یک تصویر نیاز دارد. یک مرحله تصویر به این مرحله متصل کنید و سپس دوباره اجرا کنید.",
  "error.workflow.creditMediaPromptRequired":
    "این مدل به یک توضیح نیاز دارد. توضیحی در این مرحله بنویسید یا یک مرحله متن به آن متصل کنید.",
  "error.workflow.mediaInputNotClip": "این ورودی فقط ویدیو و فایل صوتی می‌پذیرد. اتصال فایل را بردارید.",
  "error.workflow.stepMissing": "این مرحله دیگر وجود ندارد.",
  "error.workflow.nodeMissing": "این مرحله در گردش کار نیست.",
  "error.workflow.runMissing": "این اجرا دیگر وجود ندارد.",
  "error.workflow.queuedMissing": "این رویداد در صف دیگر وجود ندارد.",
  "error.workflow.githubItemBusy":
    "یک اجرا برای این issue یا pull request هنوز باز است. این رویداد پس از پایان آن اجرا شروع می‌شود.",
  "error.workflow.notRetryable": "فقط مرحله‌ای که ناموفق بوده یا متوقف شده است می‌تواند دوباره اجرا شود.",
  "error.workflow.noDecision": "این مرحله منتظر تصمیم نیست.",
  "error.workflow.outputPlaceMissing": "یک محل پیام‌رسانی برای این خروجی انتخاب کنید.",
  "error.workflow.outputChannelMissing": "یک کانال برای این خروجی انتخاب کنید.",
  "error.workflow.outputChannelFailed": "OpenBot نتوانست نتیجه را در کانال منتشر کند. مرحله را دوباره اجرا کنید.",
  "error.workflow.discordNoMessage":
    "این خروجی روی پیام Discord که اجرا را آغاز کرده عمل می‌کند. اجرا را از یک منشن Discord شروع کنید یا گزینه «ارسال در کانال» را انتخاب کنید.",
  "error.workflow.slackNoMessage":
    "این خروجی روی پیام Slack که اجرا را آغاز کرده عمل می‌کند. اجرا را از یک منشن Slack شروع کنید یا گزینه «ارسال در کانال» را انتخاب کنید.",
  "error.workflow.telegramNoMessage":
    "این خروجی روی پیام Telegram که اجرا را آغاز کرده عمل می‌کند. اجرا را از یک منشن Telegram شروع کنید یا گزینه «ارسال در چت» را انتخاب کنید.",
  "error.workflow.emailNoMessage":
    "این خروجی به ایمیلی که اجرا را آغاز کرده پاسخ می‌دهد. اجرا را از یک ایمیل جدید در این صندوق ایمیل شروع کنید یا گزینه «ایمیل جدید» را انتخاب کنید.",
  "error.workflow.emailNoRecipient": "یک آدرس در فیلد گیرنده اضافه کنید.",
  "error.workflow.emailNoSubject": "یک موضوع برای ایمیل اضافه کنید.",
  "error.workflow.emailMailboxGone": "صندوق ایمیل این خروجی برداشته شده است. دوباره یک صندوق ایمیل انتخاب کنید.",
  "error.workflow.emailOff":
    "OpenBot در حال حاضر نمی‌تواند به صندوق ایمیل متصل شود. صندوق ایمیل را در بخش ایمیل بررسی کنید و دوباره تلاش کنید.",
  "error.workflow.emailRefused": "سرور ایمیل این ایمیل را نپذیرفت. آدرس‌ها و حجم ایمیل را بررسی کنید.",
  "error.workflow.emailUncertain":
    "ارسال ایمیل در مسیر متوقف شد؛ ممکن است ارسال شده باشد. پیش از تلاش دوباره، پوشه ارسال‌شده‌ها را بررسی کنید.",
  "error.workflow.emailDisabled": "ایمیل روی این سرور خاموش است. مالک یا مدیر می‌تواند آن را در تنظیمات سرور روشن کند.",
  "error.workflow.outputConnectionOff":
    "اتصال پیام‌رسانی این خروجی خاموش یا برداشته شده است. دوباره یک محل انتخاب کنید.",
  "error.workflow.outputNotRunning": "اتصال پیام‌رسانی اکنون در حال اجرا نیست. وقتی اجرا شد دوباره تلاش کنید.",
  "error.workflow.outputRefused": "این محل اجازه ارسال پیام را نداد. مطمئن شوید OpenBot می‌تواند آنجا پیام بفرستد.",
  "error.workflow.outputUncertain":
    "ارسال پیام در مسیر متوقف شد؛ ممکن است بخشی از آن منتشر شده باشد. پیش از تلاش دوباره، آنجا را بررسی کنید.",
  "error.workflow.tooLarge":
    "این گردش کار برای ذخیره شدن بیش از حد بزرگ است. برخی طرح‌ها یا متن‌های طولانی را بردارید و دوباره تلاش کنید.",
  "error.workflow.tooLargeToSend":
    "این گردش کار برای ارسال به رایانه دیگر بیش از حد بزرگ است. آن را روی رایانه‌ای که سرور را اجرا می‌کند باز کنید.",
  "error.workflow.webhookMissing": "این مرحله آغازگر وب‌هوک نیست. گردش کار را ذخیره کنید و دوباره تلاش کنید.",
  "error.workflow.githubActionMissing": "انتخاب کنید این خروجی در GitHub چه کاری انجام دهد.",
  "error.workflow.githubRepositoryMissing": "یک مخزن برای این خروجی انتخاب کنید.",
  "error.workflow.githubItemMissing":
    "این خروجی هیچ issue یا pull request ندارد. اجرا را از یک رویداد GitHub شروع کنید یا شماره آن را در ورودی وارد کنید.",
  "error.workflow.githubItemOtherRepository":
    "رویداد GitHub از {eventRepository} است، اما این خروجی روی {repository} تنظیم شده است. مخزن آن را روی «همانند آغازگر» بگذارید یا شماره را در ورودی آن وارد کنید.",
  "error.workflow.githubPullRequestOnly": "این اقدام فقط روی pull request‌ها کار می‌کند.",
  "error.workflow.githubTextMissing": "این خروجی متنی برای ارسال ندارد. مرحله‌ای متصل کنید که آن را می‌نویسد.",
  "error.workflow.githubEventText":
    "این خروجی نمی‌تواند رویداد خام آغازگر را ارسال کند. یک عامل بین آغازگر و این خروجی قرار دهید.",
  "error.workflow.githubChoiceMissing": "برچسب‌ها یا فرد مورد نظر را برای این خروجی انتخاب کنید.",
  "error.workflow.githubChoseNothing": "مدل هیچ برچسب یا فردی از این مخزن را انتخاب نکرد.",
  "error.workflow.githubNotConnected": "GitHub را روی رایانه‌ای که این گردش کار را اجرا می‌کند متصل کنید.",
  "error.workflow.githubNoAccess":
    "OpenBot GitHub App نمی‌تواند این مخزن یا مورد را ببیند. GitHub را باز کنید و به آن دسترسی بدهید.",
  "error.workflow.githubNoWrite":
    "OpenBot GitHub App نمی‌تواند این مخزن را تغییر دهد. GitHub را باز کنید و به آن دسترسی بدهید.",
  "error.workflow.githubLocked": "این گفت‌وگو در GitHub قفل شده است.",
  "error.workflow.githubRefused": "GitHub تغییر را رد کرد: {detail}",
  "error.workflow.githubUnreachable": "OpenBot نتوانست به GitHub دسترسی پیدا کند. مرحله را دوباره اجرا کنید.",
  "error.workflow.githubUncertain":
    "اعمال تغییر در مسیر متوقف شد؛ ممکن است در GitHub ثبت شده باشد. پیش از اجرای دوباره مرحله، آنجا را بررسی کنید.",
  "error.workflow.githubNoEvent": "GitHub هیچ مورد issue یا pull request ندارد که این آغازگر با آن شروع شود.",
  "error.workflow.sunraSignIn": "برای استفاده از مدل‌های Sunra، در بخش برنامه‌ها به Sunra وارد شوید.",
  "error.workflow.sunraNoCredits":
    "حساب Sunra شما اعتبار کافی ندارد. در sunra.ai/pricing اعتبار بیفزایید و سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.sunraNeedsPlan":
    "این مدل Sunra به یک طرح Sunra نیاز دارد. در sunra.ai/pricing یک طرح تهیه کنید یا مدل دیگری انتخاب کنید.",
  "error.workflow.sunraTeamInputs":
    "Sunra فقط با حساب Personal از تصاویر ورودی استفاده می‌کند. در Sunra حساب Personal خود را انتخاب کنید یا اتصال‌های تصویر را بردارید.",
  "error.workflow.sunraFailed": "Sunra نتوانست فایل را بسازد: {reason}",
  "error.workflow.sunraTimeout":
    "Sunra فایل را به‌موقع آماده نکرد. پیش از اجرای دوباره مرحله، پروژه OpenBot در sunra.ai را بررسی کنید.",
  "error.workflow.higgsfieldSignIn": "برای استفاده از مدل‌های Higgsfield، در بخش برنامه‌ها به Higgsfield وارد شوید.",
  "error.workflow.higgsfieldNoCredits":
    "حساب Higgsfield شما اعتبار کافی ندارد. در higgsfield.ai/pricing اعتبار بیفزایید و سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.higgsfieldNeedsPlan":
    "این مدل Higgsfield به یک طرح Higgsfield نیاز دارد. در higgsfield.ai/pricing یک طرح تهیه کنید یا مدل دیگری انتخاب کنید.",
  "error.workflow.higgsfieldBlocked":
    "Higgsfield فایل را نساخت چون بررسی محتوای آن این درخواست را متوقف کرد. پرامپت یا تصاویر ورودی را تغییر دهید و سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.higgsfieldFramesWithReferences":
    "این مدل Higgsfield نمی‌تواند از فریم‌های شروع یا پایان همراه با رسانه مرجع استفاده کند. فریم‌ها یا مراجع را بردارید و سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.higgsfieldFailed": "Higgsfield نتوانست فایل را بسازد: {reason}",
  "error.workflow.higgsfieldTimeout":
    "Higgsfield فایل را به‌موقع آماده نکرد. پیش از اجرای دوباره مرحله، تاریخچه خود در higgsfield.ai را بررسی کنید.",
} as const satisfies PartialTranslation<typeof source>;
