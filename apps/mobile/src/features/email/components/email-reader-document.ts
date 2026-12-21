import { EMAIL_READER_SCRIPT } from "./email-reader-script.generated";

export function emailReaderDocument(source: string, title: string) {
  const data = JSON.stringify({ source, title }).replaceAll("<", "\\u003c");
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="referrer" content="no-referrer">',
    "<style>body{margin:0;overflow:hidden}iframe{position:fixed;top:0;left:0;width:100%;height:1px;border:0;transform-origin:top left}</style>",
    "</head><body>",
    `<script type="application/json" id="message">${data}</script>`,
    `<script>${EMAIL_READER_SCRIPT}</script>`,
    "</body></html>",
  ].join("");
}
