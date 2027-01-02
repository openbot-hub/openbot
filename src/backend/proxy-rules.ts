const CHROMIUM_PROXY_RULE = /^(PROXY|HTTPS)\s+(\S+)$/u;

export function proxyUrlFromRules(rules: string): string | null {
  for (const rule of rules.split(";").map((entry) => entry.trim())) {
    if (rule === "DIRECT") return null;
    const match = CHROMIUM_PROXY_RULE.exec(rule);
    const url = match ? `${match[1] === "HTTPS" ? "https" : "http"}://${match[2]}` : null;
    if (url && URL.canParse(url)) return url;
  }
  return null;
}
