import type { NativeStackNavigationProp } from "expo-router/native-stack";
import { type ParamListBase, useNavigation } from "expo-router/react-navigation";
import { useEffect, useRef } from "react";
import { Keyboard, type TextInputInstance } from "react-native";
import { isIOS } from "@/shared/lib/platform";

export interface OpenFocusTarget {
  input: TextInputInstance;
  caret: number | null;
}

function focusTarget(target: OpenFocusTarget): void {
  target.input.focus();
  if (target.caret !== null) target.input.setSelection(target.caret, target.caret);
}

export function useOpenFocus(field: () => OpenFocusTarget | null): void {
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
  const fieldRef = useRef(field);
  fieldRef.current = field;
  useEffect(() => {
    const first = fieldRef.current();
    if (first) focusTarget(first);
    let keyboardShown = Keyboard.isVisible();
    let opened = false;
    const shown = Keyboard.addListener(isIOS ? "keyboardWillShow" : "keyboardDidShow", () => {
      keyboardShown = true;
    });
    const stopListening = navigation.addListener("transitionEnd", (event) => {
      if (event.data.closing || opened) return;
      opened = true;
      const target = fieldRef.current();
      if (keyboardShown || !target) return;
      if (target.input.isFocused()) target.input.blur();
      focusTarget(target);
    });
    return () => {
      shown.remove();
      stopListening();
    };
  }, [navigation]);
}
