import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/workflow";

export const messages = {
  "error.workflow.missing": "این گردش کار دیگر وجود ندارد.",
  "error.workflow.versionMissing": "این نسخه از گردش کار دیگر وجود ندارد.",
  "error.workflow.annotation": "متن، یادداشت‌ها و اشکال نمی‌توانند ارتباط داشته باشند.",
  "error.workflow.port": "یک مرحله نمی‌تواند این نوع ورودی را انجام دهد.",
  "error.workflow.unknownValue":
    "این OpenBot تنظیم یک مرحله را نمی شناسد. OpenBot را به‌روزرسانی کنید، سپس دوباره امتحان کنید.",
  "error.workflow.branch": "فقط یک شرط می تواند اتصالات بله و خیر داشته باشد.",
  "error.workflow.conditionBranch": "هر اتصال از یک شرط باید بله یا خیر باشد.",
  "error.workflow.duplicateEdge": "این دو مرحله قبلاً این ارتباط را دارند.",
  "error.workflow.serverTooOld":
    "این سرور از گردش کار پشتیبانی نمی‌کند. OpenBot را در رایانه ای که آن را اجرا می کند به‌روز کنید.",
  "error.workflow.newerSteps":
    "این گردش کار دارای مراحلی از یک OpenBot جدیدتر است. برای تغییر OpenBot آن را به‌روز کنید.",
  "error.workflow.nodeUnsupported": "این نسخه از OpenBot هنوز نمی‌تواند مراحل تصویر، فایل و پیام را اجرا کند.",
  "error.workflow.approvalAlone":
    "مرحله تایید نمی‌تواند به تنهایی اجرا شود. گردش کار را اجرا کنید یا از این مرحله اجرا کنید.",
  "error.workflow.interrupted": "در حین اجرای این مرحله، OpenBot متوقف شد. دوباره اجراش کن",
  "error.workflow.agentMissing": "یک عامل برای این مرحله انتخاب کنید.",
  "error.workflow.handoffFailed": "OpenBot نتوانست این مرحله را برای عامل خود ارسال کند.",
  "error.workflow.agentStepEnded": "پیام عامل برای این مرحله قبل از پاسخ حذف شد.",
  "error.workflow.agentStepStopped": "عامل قبل از پاسخ دادن به این مرحله متوقف شد. مرحله را دوباره اجرا کنید.",
  "error.workflow.conditionUnclear": "مدل جواب بله یا خیر نداد.",
  "error.workflow.answerInvalid":
    "پاسخ فیلدهایی را که این مرحله درخواست می کند نداشت: {fields}. مرحله را دوباره اجرا کنید.",
  "error.workflow.answerSetup":
    "فیلدهای پاسخ این گردش کار در اینجا مشکل دارند: {fields}. گردش کار را اصلاح کنید، سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.answerSourceEnded":
    "این فیلدها ارزشی ندارند، زیرا مرحله ای که به آنها می دهد تمام نشد: {fields}. ابتدا آن مرحله را دوباره اجرا کنید.",
  "error.workflow.runInputInvalid":
    "ورودی اجرا با فیلدهای پاسخ تریگر مطابقت ندارد: {fields}. یک شی JSON را با این فیلدها ارسال کنید.",
  "error.workflow.sourceNotDone":
    "یک قدم قبل از این که آخرین باری که اجرا شد شکست خورد یا متوقف شد. ابتدا آن مرحله را دوباره اجرا کنید.",
  "error.workflow.checkInvalid": "بررسی این مرحله معتبر نیست. آن را تصحیح کنید، سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.modelFailed": "مدل نتوانست جواب بدهد. مرحله را دوباره اجرا کنید.",
  "error.workflow.modelTimedOut":
    "مدل به موقع جواب نداد. تلاش کمتر یا مدل سریع‌تری را برای این مرحله انتخاب کنید، سپس آن را دوباره اجرا کنید.",
  "error.workflow.modelToolUse":
    "مدل سعی کرد از یک ابزار استفاده کند، اما این مرحله فقط می تواند با متن پاسخ دهد. مرحله را دوباره اجرا کنید یا مدل دیگری را برای آن انتخاب کنید.",
  "error.workflow.modelImageUnsupported":
    "مدل این مرحله نمی‌تواند تصاویر را بخواند. مدلی را انتخاب کنید که بتواند یا اتصال تصویر را حذف کند.",
  "error.workflow.modelImageType":
    "یک گام مدل فقط می تواند تصاویر PNG، JPEG، GIF و WebP را بخواند. تصویر یکی از این نوع را وصل کنید.",
  "error.workflow.modelUnavailable": "مدل این مرحله در دسترس نیست. مدل متفاوتی را برای این مرحله انتخاب کنید.",
  "error.workflow.providerBusy": "ارائه دهنده مشغول است. چند دقیقه صبر کنید، سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.providerOffline":
    "OpenBot نتوانست به ارائه دهنده دسترسی پیدا کند. اتصال اینترنت را بررسی کنید، سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.providerBilling":
    "حساب اعتباری ندارد یا طرح آن شامل این مدل نمی‌شود. طرح را بررسی کنید یا مدل دیگری را انتخاب کنید.",
  "error.workflow.modelRefused": "ارائه‌دهنده این مدل را برای این حساب مجاز نمی‌داند. مدل متفاوتی را انتخاب کنید.",
  "error.workflow.modelRefusedReason":
    'مدل متفاوتی را انتخاب کنید. ارائه‌دهنده این مدل را برای این حساب مجاز نمی‌داند: "{reason}"',
  "error.workflow.contentBlocked":
    "ارائه دهنده ورودی را مسدود کرده است. ورودی یا فرمان را تغییر دهید، سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.inputTooLong": "ورودی برای این مدل خیلی طولانی است. آن را کوتاهتر کنید یا مدل دیگری را انتخاب کنید.",
  "error.workflow.requestRefused": "ارائه دهنده این مرحله را نپذیرفت. مدل متفاوتی را انتخاب کنید.",
  "error.workflow.requestRefusedReason": 'مدل متفاوتی را انتخاب کنید. ارائه دهنده این مرحله را نپذیرفت: "{reason}"',
  "error.workflow.providerRefused":
    'مدل دیگری را انتخاب کنید یا مرحله را دوباره اجرا کنید. ارائه دهنده گفت: "{reason}"',
  "error.workflow.modelBusy": "درخواست مدل دیگری در حال اجرا است. به زودی مرحله را دوباره اجرا کنید.",
  "error.workflow.mediaFailed": "مدل نمی‌تواند تصویر یا ویدیو بسازد. مرحله را دوباره اجرا کنید.",
  "error.workflow.mediaNotMade": "مدل تصویر یا ویدیو را تهیه نکرده است. گفت: {answer}",
  "error.workflow.pictureMissing": "عکس دیگر روی سرور نیست. دوباره بفرست",
  "error.workflow.pictureType": "از یک عکس PNG، JPEG یا WebP استفاده کنید.",
  "error.workflow.assetType":
    "از یک تصویر PNG، JPEG یا WebP، یک ویدیوی MP4 یا MOV، یا یک فایل صوتی MP3، M4A، WAV، AAC، OGG یا FLAC استفاده کنید.",
  "error.workflow.mediaInputMissing": "تصویری از یک مرحله قبل از این تصویر موجود نیست. آن مرحله را دوباره اجرا کنید.",
  "error.workflow.mediaEmptyRequest": "توضیحی بنویسید یا مراحل قبل از این را اجرا کنید تا یک متن یا یک عکس وارد شود.",
  "error.workflow.mediaInputNotImage": "این مرحله فقط عکس می گیرد نه فیلم. اتصال را از ویدیو حذف کنید.",
  "error.workflow.mediaInputTooLarge":
    "یک تصویر برای این مرحله خیلی بزرگ است. از تصاویر 7 مگابایت یا کمتر هر کدام و 14 مگابایت یا کمتر با هم استفاده کنید.",
  "error.workflow.mediaInputType": "این مدل فقط تصاویر PNG، JPEG و WebP می گیرد. تصویر یکی از این نوع را وصل کنید.",
  "error.workflow.creditMediaPictureRequired":
    "این مدل نیاز به عکس دارد. یک مرحله تصویر را به این مرحله وصل کنید، سپس آن را دوباره اجرا کنید.",
  "error.workflow.creditMediaPromptRequired":
    "این مدل نیاز به توضیح دارد. در این مرحله یکی بنویسید یا یک مرحله متنی را به آن وصل کنید.",
  "error.workflow.mediaInputNotClip": "این ورودی فقط فیلم‌ها و فایل‌های صوتی را می گیرد. اتصال را از فایل حذف کنید.",
  "error.workflow.stepMissing": "این مرحله دیگر وجود ندارد.",
  "error.workflow.nodeMissing": "این مرحله در گردش کار نیست.",
  "error.workflow.runMissing": "این اجرا دیگر وجود ندارد.",
  "error.workflow.queuedMissing": "این رویداد در صف دیگر وجود ندارد.",
  "error.workflow.githubItemBusy":
    "اجرای این مشکل یا درخواست کشش هنوز باز است. این رویداد زمانی شروع می شود که اجرا به پایان برسد.",
  "error.workflow.notRetryable": "فقط یک مرحله که شکست خورده یا متوقف شده است می تواند دوباره اجرا شود.",
  "error.workflow.noDecision": "این مرحله منتظر تصمیم نیست.",
  "error.workflow.outputPlaceMissing": "یک مکان پیام رسانی برای این خروجی انتخاب کنید.",
  "error.workflow.outputChannelMissing": "یک کانال برای این خروجی انتخاب کنید.",
  "error.workflow.outputChannelFailed": "OpenBot نتوانست نتیجه را در کانال ارسال کند. مرحله را دوباره اجرا کنید.",
  "error.workflow.discordNoMessage":
    "این خروجی بر روی پیام Discord که اجرا را شروع کرده است عمل می کند. اجرا را از ذکر Discord شروع کنید یا پست در کانال را انتخاب کنید.",
  "error.workflow.slackNoMessage":
    "این خروجی بر روی پیام Slack که اجرا را شروع کرده است عمل می کند. اجرا را از ذکر Slack شروع کنید یا پست در کانال را انتخاب کنید.",
  "error.workflow.telegramNoMessage":
    "این خروجی بر روی پیام Telegram که اجرا را شروع کرده است عمل می کند. اجرا را از ذکر Telegram شروع کنید یا پست در چت را انتخاب کنید.",
  "error.workflow.emailNoMessage":
    "این خروجی به ایمیلی که اجرا را شروع کرده پاسخ می دهد. اجرا را از یک ایمیل جدید در این صندوق پستی شروع کنید یا ایمیل جدید را انتخاب کنید.",
  "error.workflow.emailNoRecipient": "یک آدرس در To اضافه کنید.",
  "error.workflow.emailNoSubject": "یک موضوع برای ایمیل اضافه کنید.",
  "error.workflow.emailMailboxGone": "صندوق پستی این خروجی حذف می شود. دوباره یک صندوق پستی را انتخاب کنید.",
  "error.workflow.emailOff":
    "OpenBot اکنون نمی‌تواند به صندوق پستی متصل شود. صندوق پست ایمیل را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.workflow.emailRefused": "سرور پست الکترونیکی ایمیل را رد کرد. آدرس‌ها و اندازه ایمیل را بررسی کنید.",
  "error.workflow.emailUncertain":
    "ایمیل در راه متوقف شد. قابل ارسال است. قبل از اینکه دوباره امتحان کنید به پوشه Sent نگاه کنید.",
  "error.workflow.emailDisabled": "ایمیل در این سرور خاموش است. مالک یا سرپرست می‌تواند آن را در تنظیمات سرور روشن کند.",
  "error.workflow.outputConnectionOff":
    "اتصال پیام رسانی این خروجی خاموش یا حذف شده است. دوباره یک مکان را انتخاب کنید.",
  "error.workflow.outputNotRunning": "اتصال پیام در حال حاضر اجرا نمی‌شود. وقتی اجرا شد دوباره امتحان کنید.",
  "error.workflow.outputRefused": "آن مکان این پست را رد کرد. مطمئن شوید که OpenBot می تواند در آنجا پست ارسال کند.",
  "error.workflow.outputUncertain":
    "پست در راه متوقف شد. بخشی از آن می تواند در محل باشد. قبل از اینکه دوباره تلاش کنید به آنجا نگاه کنید.",
  "error.workflow.tooLarge":
    "این گردش کار برای ذخیره بیش از حد بزرگ است. برخی از طرح‌ها یا متون طولانی را حذف کنید، سپس دوباره امتحان کنید.",
  "error.workflow.tooLargeToSend":
    "این گردش کار برای ارسال به رایانه دیگری بسیار بزرگ است. آن را روی رایانه ای که سرور را اجرا می کند باز کنید.",
  "error.workflow.webhookMissing": "این مرحله یک محرک وب هوک نیست. گردش کار را ذخیره کنید، سپس دوباره امتحان کنید.",
  "error.workflow.githubActionMissing": "انتخاب کنید که این خروجی در GitHub چه کاری انجام می دهد.",
  "error.workflow.githubRepositoryMissing": "یک مخزن برای این خروجی انتخاب کنید.",
  "error.workflow.githubItemMissing":
    "این خروجی مشکل یا درخواست کشش ندارد. اجرا را از یک رویداد GitHub شروع کنید یا عدد را در ورودی آن قرار دهید.",
  "error.workflow.githubPullRequestOnly": "این عمل فقط روی درخواست‌های کششی کار می کند.",
  "error.workflow.githubTextMissing": "این خروجی متنی برای ارسال ندارد. مرحله ای را که آن را می نویسد وصل کنید.",
  "error.workflow.githubEventText":
    "این خروجی نمی‌تواند رویداد خام تریگر را ارسال کند. یک عامل بین ماشه و این خروجی قرار دهید.",
  "error.workflow.githubChoiceMissing": "برچسب‌ها یا شخص را برای این خروجی انتخاب کنید.",
  "error.workflow.githubChoseNothing": "مدل هیچ برچسب یا شخصی از این مخزن را انتخاب نکرد.",
  "error.workflow.githubNotConnected": "GitHub را روی رایانه ای که این گردش کار را اجرا می کند وصل کنید.",
  "error.workflow.githubNoAccess":
    "برنامه OpenBot GitHub نمی‌تواند این مخزن یا مورد را ببیند. GitHub را باز کنید و به آن دسترسی دهید.",
  "error.workflow.githubNoWrite":
    "برنامه OpenBot GitHub نمی‌تواند این مخزن را تغییر دهد. GitHub را باز کنید و به آن دسترسی دهید.",
  "error.workflow.githubLocked": "این مکالمه در GitHub قفل شده است.",
  "error.workflow.githubRefused": "GitHub تغییر را رد کرد: {detail}",
  "error.workflow.githubUnreachable": "OpenBot نتوانست به GitHub برسد. مرحله را دوباره اجرا کنید.",
  "error.workflow.githubUncertain":
    "تغییر در راه متوقف شد. می تواند روی GitHub باشد. قبل از اجرای مجدد مرحله به آنجا نگاه کنید.",
  "error.workflow.githubNoEvent": "GitHub هیچ مشکلی یا درخواست کششی ندارد که این ماشه شروع به کار کند.",
  "error.workflow.sunraSignIn": "برای استفاده از مدل‌های Sunra، وارد برنامه Sunra شوید.",
  "error.workflow.sunraNoCredits":
    "حساب Sunra شما اعتبار کافی ندارد. اعتبارات را در sunra.ai/pricing اضافه کنید، سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.sunraNeedsPlan":
    "این مدل Sunra به پلان Sunra نیاز دارد. طرحی را در sunra.ai/pricing دریافت کنید یا مدل دیگری را انتخاب کنید.",
  "error.workflow.sunraTeamInputs":
    "Sunra از تصاویر ورودی فقط با یک حساب شخصی استفاده می کند. حساب شخصی خود را در Sunra انتخاب کنید یا اتصالات تصویر را حذف کنید.",
  "error.workflow.sunraFailed": "Sunra نتوانست فایل را بسازد: {reason}",
  "error.workflow.sunraTimeout":
    "Sunra فایل را به موقع تمام نکرد. قبل از اجرای مجدد مرحله، به پروژه OpenBot در sunra.ai نگاه کنید.",
  "error.workflow.higgsfieldSignIn": "برای استفاده از مدل‌های Higgsfield در Apps وارد Higgsfield شوید.",
  "error.workflow.higgsfieldNoCredits":
    "حساب Higgsfield شما اعتبار کافی ندارد. اعتبارات را در higgsfield.ai/pricing اضافه کنید، سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.higgsfieldNeedsPlan":
    "این مدل Higgsfield به پلان Higgsfield نیاز دارد. طرحی را در higgsfield.ai/pricing دریافت کنید یا مدل دیگری را انتخاب کنید.",
  "error.workflow.higgsfieldBlocked":
    "Higgsfield فایل را ایجاد نکرد زیرا بررسی محتوای آن باعث توقف آن شد. درخواست یا تصاویر ورودی را تغییر دهید، سپس مرحله را دوباره اجرا کنید.",
  "error.workflow.higgsfieldFailed": "Higgsfield نتوانست فایل را بسازد: {reason}",
  "error.workflow.higgsfieldTimeout":
    "Higgsfield فایل را به موقع تمام نکرد. قبل از اینکه مرحله را دوباره اجرا کنید، به تاریخچه خود در higgsfield.ai نگاه کنید.",
} as const satisfies PartialTranslation<typeof source>;
