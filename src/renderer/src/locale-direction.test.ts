import { localeDirection, RIGHT_TO_LEFT_LANGUAGES, resolveLocale } from "@openbot/i18n";
import { describe, expect, it } from "vitest";

describe("localeDirection", () => {
  it("returns rtl for every language in RIGHT_TO_LEFT_LANGUAGES and regional tags", () => {
    for (const language of RIGHT_TO_LEFT_LANGUAGES) {
      expect(localeDirection(language)).toBe("rtl");
      expect(localeDirection(`${language.toUpperCase()}-XX`)).toBe("rtl");
    }
    expect(localeDirection("ar")).toBe("rtl");
    expect(localeDirection("ar-EG")).toBe("rtl");
    expect(localeDirection("fa")).toBe("rtl");
    expect(localeDirection("fa-IR")).toBe("rtl");
    expect(localeDirection("fa_AF")).toBe("rtl");
    expect(localeDirection("he")).toBe("rtl");
    expect(localeDirection("he-IL")).toBe("rtl");
    expect(localeDirection("iw-IL")).toBe("rtl");
    expect(localeDirection("ur-PK")).toBe("rtl");
    expect(localeDirection("ps")).toBe("rtl");
    expect(localeDirection("ckb-IQ")).toBe("rtl");
    expect(localeDirection("sd")).toBe("rtl");
    expect(localeDirection("ug")).toBe("rtl");
    expect(localeDirection("yi")).toBe("rtl");
    expect(localeDirection("dv")).toBe("rtl");
  });

  it("returns ltr for left-to-right locales", () => {
    for (const locale of [
      "en",
      "en-US",
      "de",
      "es",
      "fr",
      "id",
      "it",
      "ja",
      "ko",
      "nl",
      "pl",
      "pt-BR",
      "ru",
      "th",
      "tr",
      "zh",
      "zh-Hant",
    ]) {
      expect(localeDirection(locale)).toBe("ltr");
    }
  });

  it("maps legacy iw system locale tags to Hebrew", () => {
    expect(resolveLocale("system", "iw-IL")).toBe("he");
    expect(resolveLocale("system", "iw_IL")).toBe("he");
  });
});
