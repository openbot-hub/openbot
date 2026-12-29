import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/mobile/emailAccounts";

export const messages = {
  "mobile.emailAccounts.signIn.microsoft": "使用 Microsoft 登录",
  "mobile.emailAccounts.signIn.waiting": "请在浏览器的 Microsoft 页面上完成登录。",
  "mobile.emailAccounts.signIn.pasteRequired":
    "最后一个 Microsoft 页面不会加载，这是正常的。请复制它的完整地址并粘贴到此处。",
  "mobile.emailAccounts.signIn.failed": "Microsoft 登录未成功。请重试。",
  "mobile.emailAccounts.signIn.ended": "Microsoft 已结束此邮箱的登录。请重新登录以接收新邮件。",
} as const satisfies PartialTranslation<typeof source>;
