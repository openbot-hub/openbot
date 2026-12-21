import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/mcp";

export const messages = {
  "error.mcp.managementFailed":
    "OpenBot نمی‌تواند دسترسی MCP را به‌روز کند. نام اتصال، مجوزها و محدودیت‌ها را بررسی کنید، سپس دوباره امتحان کنید.",
  "error.mcp.linkUnavailable":
    "این سرور نمی‌تواند با سرورهای دیگر پیوند برقرار کند. ابتدا آن را در حساب خود منتشر کنید.",
  "error.mcp.redirectByName": "این آدرس با نام قابل دسترسی نیست.",
  "error.mcp.redirectNotSignIn": "این آدرس بخشی از ورود به سیستم نیست.",
  "error.mcp.redirectRefused": "ورود به سیستم رد شد. به OpenBot برگردید و دوباره امتحان کنید.",
  "error.mcp.redirectNoSignIn":
    "این ورود به سیستم دیگر فعال نیست. به OpenBot برگردید و دوباره ورود به سیستم را شروع کنید.",
  "error.mcp.redirectNotWaiting":
    "OpenBot در این رایانه منتظر این ورود به سیستم نیست. اگر آن را در برنامه وب OpenBot، در برنامه تلفن یا رایانه دیگری راه‌اندازی کرده‌اید، آدرس کامل این صفحه را از نوار آدرس کپی کنید و آن را در پنجره ورود به سیستم در آنجا جای‌گذاری کنید. اگر آن را روی این رایانه راه‌اندازی کرده‌اید، به OpenBot برگردید و دوباره ورود به سیستم را شروع کنید.",
  "error.mcp.redirectSignedIn": "OpenBot وارد شده است. می توانید این پنجره را ببندید.",
  "error.mcp.redirectNotSaved": "ورود به سیستم تمام نشد. برای دیدن دلیل آن به OpenBot برگردید.",
  "error.mcp.signInFileUnreadable": "فایل ورود به سیستم MCP قابل خواندن نیست.",
  "error.mcp.signInFileTooLarge": "فایل ورود به سیستم MCP خیلی بزرگ است.",
  "error.mcp.unsupported": "سرورهای MCP توسط این سرور پشتیبانی نمی‌شوند.",
  "error.mcp.signInOnHost": "ورود به سرور MCP فقط در OpenBot در رایانه میزبان کار می کند.",
  "error.mcp.signInPageOnServer":
    "این صفحه ورود فقط در سرور باز می شود. از مالک یا سرپرست سرور بخواهید وارد سیستم شود.",
  "error.mcp.signInPageOnServerSwitch":
    "این صفحه ورود فقط در سرور باز می شود. به این سرور بروید، سپس دوباره ورود به سیستم را انتخاب کنید.",
  "error.mcp.signInAppUnsupported":
    "این سرور از برنامه‌های ورود به سیستم پشتیبانی نمی‌کند. OpenBot را در هاست به‌روز کنید.",
  "error.mcp.redirectRelayed": "OpenBot ورود به سیستم را به سرور ارسال کرد. می توانید این پنجره را ببندید.",
  "error.mcp.relayEnded": "این ورود به سیستم به پایان رسید. دوباره شروعش کن",
  "error.mcp.signInLinkNotReady": "صفحه ورود به سیستم هنوز باز نشده است. یک لحظه دیگر دوباره امتحان کنید.",
  "error.mcp.relayNoState":
    "صفحه ورود به سیستم سرور از آدرس برگشتی آن محافظت نمی‌کند، بنابراین OpenBot آن را در این رایانه باز نمی‌کند.",
  "error.mcp.relayAddressInvalid": "این آدرس در انتهای این ورود به سیستم نیست. آدرس کامل را از مرورگر کپی کنید.",
} as const satisfies PartialTranslation<typeof source>;
