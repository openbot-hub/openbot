import { formatLocale, preferredSystemLocale, resolveLocale } from "@openbot/i18n";
import { render } from "@solidjs/web";
import { syncColorScheme } from "./color-scheme";
import { ServerSetupScreen } from "./features/server-setup/ServerSetupScreen";
import { StaticI18nProvider } from "./i18n-context";
import "./styles/shell.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Renderer root element was not found.");
}

syncColorScheme(() => "system");
const systemLocale = preferredSystemLocale(navigator.language, navigator.languages);
render(
  () => (
    <StaticI18nProvider
      locale={resolveLocale("system", systemLocale)}
      formatLocale={formatLocale("system", systemLocale)}
    >
      <ServerSetupScreen />
    </StaticI18nProvider>
  ),
  root,
);
