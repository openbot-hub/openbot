import type { AppLanguage } from "@openbot/contracts/app-language";
import { formatLocale, preferredSystemLocale, resolveLocale, type TranslatedLocale } from "@openbot/i18n";
import { LanguageWheel } from "@openbot/ui/features/account/LanguageWheel";
import { createSignal } from "solid-js";
import { StaticI18nProvider } from "../../i18n-context";
import { SignInScene } from "../onboarding/SignInScene";

export function WebLanguageStep(props: {
  language: AppLanguage;
  onChangeLanguage: (language: AppLanguage) => void;
  onDone: () => void;
}) {
  const systemLocale = () => preferredSystemLocale(navigator.language, navigator.languages);
  const saved = () => resolveLocale(props.language, systemLocale());
  const [chosen, setChosen] = createSignal<TranslatedLocale | null>(null);
  const shown = () => chosen() ?? saved();
  function finish(): void {
    if (shown() !== saved()) props.onChangeLanguage(shown());
    props.onDone();
  }
  return (
    <StaticI18nProvider
      locale={shown()}
      formatLocale={formatLocale(shown() === saved() ? props.language : shown(), systemLocale())}
    >
      <LanguageWheel
        scene={() => <SignInScene />}
        systemLocale={systemLocale()}
        language={shown()}
        onChange={setChosen}
        onContinue={finish}
      />
    </StaticI18nProvider>
  );
}
