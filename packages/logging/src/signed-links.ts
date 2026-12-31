const LINK = /https?:(?:\\{0,8}\/){2}(?:(?!https?:)[^\s"'<>`])+/giu;
const SEPARATOR = String.raw`(?:[?&]|&amp;|\\u0026)`;
const SCOPE_SLASH = String.raw`(?:\\{0,8}\/|%2[Ff])`;
const KEY_ID = "(?:AKIA|ASIA)[A-Z0-9]{16}";

const SIGNED_LINKS = [
  {
    keyId: new RegExp(`${SEPARATOR}X-Amz-Credential=(?=${KEY_ID}${SCOPE_SLASH}[0-9]{8}${SCOPE_SLASH})`, "gu"),
    signature: new RegExp(`${SEPARATOR}X-Amz-Signature=[0-9a-f]{64}(?![0-9A-Za-z])`, "u"),
  },
  {
    keyId: new RegExp(`${SEPARATOR}AWSAccessKeyId=(?=${KEY_ID}(?![A-Za-z0-9._-]))`, "gu"),
    signature: new RegExp(`${SEPARATOR}Signature=[A-Za-z0-9%+/=]{8,}`, "u"),
  },
];

export function signedLinkKeyIds(text: string): ReadonlySet<number> {
  const starts = new Set<number>();
  if (!text.includes("Signature=")) return starts;
  for (const link of text.matchAll(LINK)) {
    for (const { keyId, signature } of SIGNED_LINKS) {
      if (!signature.test(link[0])) continue;
      for (const match of link[0].matchAll(keyId)) starts.add(link.index + match.index + match[0].length);
    }
  }
  return starts;
}
