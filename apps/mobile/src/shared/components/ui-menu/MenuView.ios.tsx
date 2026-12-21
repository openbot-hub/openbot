// Vendored from @expo/ui@58.0.28 (community/menu), MIT licensed, Copyright 2025 650 Industries.
// @expo/ui 55 (Expo SDK 55, iOS 15.1) does not ship community/menu. Only the iOS path is used here;
// Android uses menu-view.android.tsx.

import { Button, ContextMenu, Host, Menu, RNHostView, Section, Toggle } from "@expo/ui/swift-ui";
import type { ModifierConfig } from "@expo/ui/swift-ui/modifiers";
import { buttonStyle, disabled as disabledModifier, tint as tintModifier } from "@expo/ui/swift-ui/modifiers";
import * as React from "react";
import type { MenuAction, MenuComponentProps, MenuComponentRef, NativeActionEvent } from "./types";

// OpenBot patch (SDK 55): @expo/ui 55 has no menuStyle/menuIndicator modifiers, so the trigger keeps the
// native menu indicator. buttonStyle('plain') still applies.
const triggerModifiers = [buttonStyle("plain")];

function actionId(action: MenuAction): string {
  return action.id ?? action.title;
}

function makeEvent(action: MenuAction): NativeActionEvent {
  return { nativeEvent: { event: actionId(action) } };
}

function renderAction(action: MenuAction, onPressAction: MenuComponentProps["onPressAction"]): React.ReactNode {
  if (action.attributes?.hidden) {
    return null;
  }

  const { subactions, displayInline, state, attributes, image, imageColor, title } = action;
  const key = actionId(action);
  const systemImage = typeof image === "string" ? image : undefined;
  // `tint` is what SwiftUI's system `Menu` honors for an item's leading SF
  // Symbol, for both `Toggle` and `Button` items.
  const tintMod = imageColor ? tintModifier(imageColor) : null;

  if (subactions && subactions.length > 0) {
    const children = subactions.map((sub) => renderAction(sub, onPressAction));
    if (displayInline) {
      return (
        <Section key={key} title={title}>
          {children}
        </Section>
      );
    }
    // SwiftUI's system menu UI ignores per-item color modifiers on submenu
    // headers, so we don't forward `imageColor` here. Leaf `Button`s below
    // tint via `.tint`, which does take effect.
    return (
      <Menu key={key} label={title} systemImage={systemImage}>
        {children}
      </Menu>
    );
  }

  const fire = () => onPressAction?.(makeEvent(action));

  const modifiers: ModifierConfig[] = [];
  if (attributes?.disabled) modifiers.push(disabledModifier(true));

  if (state === "on" || state === "off") {
    if (tintMod) modifiers.push(tintMod);
    return (
      <Toggle
        key={key}
        label={title}
        systemImage={systemImage}
        isOn={state === "on"}
        onIsOnChange={fire}
        modifiers={modifiers.length > 0 ? modifiers : undefined}
      />
    );
  }

  // Tint the leaf `Button`'s leading SF Symbol via `.tint`, the same modifier
  // the `Toggle` branch above uses. `.foregroundColor` is not applied by the
  // iOS system menu to a menu button's content, so it left action-item icons
  // untinted. Skip when the role is destructive so SwiftUI's red tint remains
  // in effect.
  if (tintMod && !attributes?.destructive) {
    modifiers.push(tintMod);
  }

  return (
    <Button
      key={key}
      label={title}
      systemImage={systemImage}
      role={attributes?.destructive ? "destructive" : undefined}
      modifiers={modifiers.length > 0 ? modifiers : undefined}
      onPress={fire}
    />
  );
}

let warnedShowNoop = false;

/**
 * A drop-in replacement for `@react-native-menu/menu` on iOS.
 * Uses SwiftUI `Menu` for tap triggers and `ContextMenu` for long-press triggers.
 */
export function MenuView(props: MenuComponentProps & { ref?: React.Ref<MenuComponentRef> }) {
  const { ref, actions, onPressAction, shouldOpenOnLongPress, title, style, children, testID } = props;

  // SwiftUI `Menu`/`ContextMenu` expose no programmatic open API, so `show()`
  // can't do anything on iOS. Surface that as a one-time dev warning instead of
  // silently no-opping.
  React.useImperativeHandle(
    ref,
    () => ({
      show: () => {
        if (__DEV__ && !warnedShowNoop) {
          warnedShowNoop = true;
          console.warn(
            "[@expo/ui] MenuView.show() is a no-op on iOS. SwiftUI Menu/ContextMenu have no programmatic open API.",
          );
        }
      },
    }),
    [],
  );

  const items = actions.map((action) => renderAction(action, onPressAction));
  const body = title ? <Section title={title}>{items}</Section> : items;

  // RNHostView requires a single ReactElement; wrap in a fragment so callers
  // can pass any `ReactNode` (string, array, etc.).
  const trigger = (
    <RNHostView matchContents boundedByHost>
      <>{children}</>
    </RNHostView>
  );

  // Sized by Yoga like a `View`, so the trigger can fill or wrap in the space it is given.
  return (
    <Host style={style} testID={testID} ignoreSafeArea="all">
      {shouldOpenOnLongPress ? (
        <ContextMenu>
          <ContextMenu.Trigger>{trigger}</ContextMenu.Trigger>
          <ContextMenu.Items>{body}</ContextMenu.Items>
        </ContextMenu>
      ) : (
        <Menu label={trigger} modifiers={triggerModifiers}>
          {body}
        </Menu>
      )}
    </Host>
  );
}
