import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/mcp";

export const messages = {
  "error.mcp.managementFailed":
    "OpenBot نتوانست دسترسی MCP را به‌روزرسانی کند. نام اتصال، مجوزها و محدودیت‌ها را بررسی کنید و سپس دوباره تلاش کنید.",
  "error.mcp.publicAddressUnavailable": "نشانی عمومی HTTPS هنوز آماده نیست. یک دقیقه دیگر دوباره تلاش کنید.",
  "error.mcp.linkOwner": "پیوند دادن این سرورها ممکن نیست. بررسی کنید که هر دو در حساب مالک یکسانی منتشر شده باشند.",
  "error.mcp.linkCheckFailed": "OpenBot نتوانست حساب‌های سرور را بررسی کند. بعداً دوباره تلاش کنید.",
  "error.mcp.linkUnavailable":
    "این سرور نمی‌تواند با سرورهای دیگر پیوند برقرار کند. ابتدا آن را در حساب خود منتشر کنید.",
  "error.mcp.linkCallNotSent":
    "فراخوانی اجرا نشد، چون این سرور نتوانست به سرور پیوندداده‌شده متصل شود. تلاش دوباره بی‌خطر است. اگر این مشکل ادامه داشت، بررسی کنید که سرور دیگر آنلاین باشد و در بخش «پیوندهای سرور» همچنان به‌عنوان پیوندداده‌شده نمایش داده شود.",
  "error.mcp.linkCallUnconfirmed":
    "پاسخ سرور پیوندداده‌شده نرسید. ممکن است این اقدام کامل شده باشد. ابتدا نتیجه آن را بررسی کنید. اگر اجرا نشده است، فراخوانی را با همان requestId تکرار کنید.",
  "error.mcp.linkCallUnlinked":
    "فراخوانی اجرا نشد، چون سرور دیگر با این سرور پیوند ندارد. یکی از کاربران می‌تواند پیوند را دوباره در بخش «پیوندهای سرور» فعال کند.",
  "error.mcp.linkDataTooLarge":
    "درخواست یا پاسخ آن برای یک پیوند سرور بیش از حد بزرگ است. داده کمتری را در یک فراخوانی ارسال یا دریافت کنید. اگر این فراخوانی تغییری ایجاد می‌کند، ابتدا نتیجه آن را بررسی کنید.",
  "error.mcp.redirectByName": "این نشانی از طریق نام قابل دسترسی نیست.",
  "error.mcp.redirectNotSignIn": "این نشانی بخشی از یک ورود نیست.",
  "error.mcp.redirectRefused": "ورود رد شد. به OpenBot برگردید و دوباره تلاش کنید.",
  "error.mcp.redirectNoSignIn": "این ورود دیگر فعال نیست. به OpenBot برگردید و ورود را دوباره شروع کنید.",
  "error.mcp.redirectNotWaiting":
    "OpenBot روی این رایانه منتظر این ورود نیست. اگر آن را در برنامه وب OpenBot، برنامه تلفن یا رایانه دیگری شروع کرده‌اید، نشانی کامل این صفحه را از نوار نشانی کپی کنید و در پنجره ورود آن‌جا بچسبانید. اگر آن را در همین رایانه شروع کرده‌اید، به OpenBot برگردید و ورود را دوباره شروع کنید.",
  "error.mcp.redirectSignedIn": "OpenBot وارد شده است. می‌توانید این پنجره را ببندید.",
  "error.mcp.redirectNotSaved": "ورود کامل نشد. برای دیدن علت، به OpenBot برگردید.",
  "error.mcp.signInFileUnreadable": "فایل ورود MCP قابل خواندن نیست.",
  "error.mcp.signInFileTooLarge": "فایل ورود MCP بیش از حد بزرگ است.",
  "error.mcp.unsupported": "این سرور از سرورهای MCP پشتیبانی نمی‌کند.",
  "error.mcp.signInOnHost": "ورود به سرور MCP فقط در OpenBot روی رایانه میزبان کار می‌کند.",
  "error.mcp.signInPageOnServer": "این صفحه ورود فقط روی سرور باز می‌شود. از مالک یا مدیر سرور بخواهید وارد شود.",
  "error.mcp.signInPageOnServerSwitch":
    "این صفحه ورود فقط روی سرور باز می‌شود. به این سرور جابه‌جا شوید و سپس دوباره «ورود» را انتخاب کنید.",
  "error.mcp.signInAppUnsupported":
    "این سرور از برنامه‌های ورود پشتیبانی نمی‌کند. OpenBot را روی میزبان به‌روزرسانی کنید.",
  "error.mcp.redirectRelayed": "OpenBot اطلاعات ورود را به سرور فرستاد. می‌توانید این پنجره را ببندید.",
  "error.mcp.relayEnded": "این ورود به پایان رسید. آن را دوباره شروع کنید.",
  "error.mcp.signInLinkNotReady": "صفحه ورود هنوز باز نشده است. لحظاتی دیگر دوباره تلاش کنید.",
  "error.mcp.relayNoState":
    "صفحه ورود سرور از نشانی بازگشت خود محافظت نمی‌کند، بنابراین OpenBot آن را روی این رایانه باز نمی‌کند.",
  "error.mcp.relayAddressInvalid": "این نشانی پایانی این ورود نیست. نشانی کامل را از مرورگر کپی کنید.",
} as const satisfies PartialTranslation<typeof source>;
