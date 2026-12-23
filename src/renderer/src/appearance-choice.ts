import {
  type AppAppearancePreference,
  type AppFontFamily,
  type AppThemePalette,
  type ChatBackgroundColor,
  DEFAULT_APP_APPEARANCE,
  DEFAULT_TRANSPARENT_WINDOW,
  sameThemePalettes,
} from "@openbot/contracts/app-appearance";
import {
  type AppearanceSelectValue,
  appearanceChangeOfSelectValue,
  appearanceSelectValue,
} from "@openbot/ui/features/settings/AppearanceSelect";
import { createSignal, onSettled } from "solid-js";
import { appPort } from "./app-port";

function optimisticChoice<T extends string | boolean | null>(initial: T, save: (next: T) => Promise<T>) {
  const [value, setValue] = createSignal<T>(() => initial);
  let confirmed = initial;
  let latestRequest = 0;
  let pending = 0;

  function confirm(next: T): void {
    confirmed = next;
    if (pending === 0) setValue(() => next);
  }

  function change(next: T): void {
    const request = ++latestRequest;
    pending += 1;
    setValue(() => next);
    void save(next)
      .then((saved) => {
        confirmed = saved;
        if (request === latestRequest) setValue(() => saved);
      })
      .catch(() => {
        if (request === latestRequest) setValue(() => confirmed);
      })
      .finally(() => {
        pending -= 1;
      });
  }

  return { value, confirm, change };
}

function saveTheme(next: AppearanceSelectValue): Promise<AppearanceSelectValue> {
  return appPort().setAppAppearancePreference(appearanceChangeOfSelectValue(next)).then(appearanceSelectValue);
}

export function useAppearanceChoice() {
  const theme = optimisticChoice<AppearanceSelectValue>(DEFAULT_APP_APPEARANCE, saveTheme);
  const [palettes, setPalettes] = createSignal<AppThemePalette[]>([], { equals: sameThemePalettes });
  const transparentWindow = optimisticChoice<boolean>(DEFAULT_TRANSPARENT_WINDOW, (next) =>
    appPort()
      .setAppAppearancePreference({ transparentWindow: next })
      .then((preference) => preference.transparentWindow),
  );
  const chatBackgroundLight = optimisticChoice<ChatBackgroundColor | null>(null, (next) =>
    appPort()
      .setAppAppearancePreference({ chatBackgroundLight: next })
      .then((preference) => preference.chatBackgroundLight),
  );
  const chatBackgroundDark = optimisticChoice<ChatBackgroundColor | null>(null, (next) =>
    appPort()
      .setAppAppearancePreference({ chatBackgroundDark: next })
      .then((preference) => preference.chatBackgroundDark),
  );
  const interfaceFont = optimisticChoice<AppFontFamily | null>(null, (next) =>
    appPort()
      .setAppAppearancePreference({ interfaceFont: next })
      .then((preference) => preference.interfaceFont),
  );
  const codeFont = optimisticChoice<AppFontFamily | null>(null, (next) =>
    appPort()
      .setAppAppearancePreference({ codeFont: next })
      .then((preference) => preference.codeFont),
  );
  const confirm = (preference: AppAppearancePreference) => {
    setPalettes(() => preference.palettes);
    theme.confirm(appearanceSelectValue(preference));
    transparentWindow.confirm(preference.transparentWindow);
    chatBackgroundLight.confirm(preference.chatBackgroundLight);
    chatBackgroundDark.confirm(preference.chatBackgroundDark);
    interfaceFont.confirm(preference.interfaceFont);
    codeFont.confirm(preference.codeFont);
  };

  onSettled(() => {
    void appPort()
      .getAppAppearancePreference()
      .then(confirm)
      .catch(() => undefined);
    return appPort().onAppAppearancePreference(confirm);
  });

  return {
    theme: theme.value,
    changeTheme: theme.change,
    palettes,
    transparentWindow: transparentWindow.value,
    changeTransparentWindow: transparentWindow.change,
    chatBackgroundLight: chatBackgroundLight.value,
    changeChatBackgroundLight: chatBackgroundLight.change,
    chatBackgroundDark: chatBackgroundDark.value,
    changeChatBackgroundDark: chatBackgroundDark.change,
    interfaceFont: interfaceFont.value,
    changeInterfaceFont: interfaceFont.change,
    codeFont: codeFont.value,
    changeCodeFont: codeFont.change,
  };
}
