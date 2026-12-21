import { Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { TextInput, View } from "react-native";

import { useTextScale } from "@/features/settings/model/text-size-store";
import type { SheetFormFieldProps } from "@/shared/components/sheet-form-field.types";
import { APP_FONT } from "@/shared/lib/app-font";
import { layoutDirection, textDirection } from "@/shared/lib/text-direction";

// React Native TextInput is used instead of SwiftUI TextField: SDK 55 @expo/ui has no
// submit, keyboard, or secure-entry props, and the SDK 58 TextInput needs iOS 16.4+.
export function SheetFormField({
  autoCapitalize,
  autoCorrect,
  autoFocus,
  editable,
  hint,
  error,
  trailing,
  inputMode,
  isRequired = false,
  label,
  maxLength,
  multiline = false,
  tall = false,
  appearance = "default",
  hideLabel = false,
  textAlign,
  onChangeText,
  onSubmitEditing,
  placeholder,
  returnKeyType,
  secureTextEntry,
  value,
}: SheetFormFieldProps) {
  const [foreground, muted, border, danger] = useThemeColor(["foreground", "muted", "border", "danger"]);
  const textScale = useTextScale();
  const lines = multiline ? (tall ? 14 : 4) : 1;
  const height = tall && multiline ? undefined : multiline ? 108 : 54;

  return (
    <View className="gap-2">
      {!hideLabel && (
        <Typography type="body-xs" className="px-4 text-grouped-secondary">
          {label}
          {isRequired ? " *" : ""}
        </Typography>
      )}
      <View
        className="bg-grouped"
        style={{
          borderColor: error ? danger : border,
          borderCurve: "continuous",
          borderRadius: 16,
          borderWidth: appearance === "soft" && !error ? 0 : 1,
          height,
          overflow: "hidden",
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <TextInput
          accessibilityLabel={label}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          autoFocus={autoFocus}
          editable={editable}
          inputMode={inputMode}
          maxLength={maxLength}
          multiline={multiline}
          numberOfLines={lines}
          placeholder={placeholder}
          placeholderTextColor={muted}
          returnKeyType={returnKeyType}
          secureTextEntry={secureTextEntry}
          selectionColor={foreground}
          textAlignVertical={multiline ? "top" : "center"}
          value={value}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmitEditing}
          style={{
            flex: 1,
            height,
            paddingHorizontal: 16,
            paddingVertical: height === undefined ? 12 : 0,
            textAlign: textAlign ?? (textDirection(value, layoutDirection()) === layoutDirection() ? "left" : "right"),
            color: String(foreground),
            fontFamily: APP_FONT,
            fontSize: 16 * textScale,
          }}
        />
        {trailing}
      </View>
      {error ? (
        <View className="px-4">
          <Typography.Paragraph type="body-xs" accessibilityRole="alert" className="text-danger-text">
            {error}
          </Typography.Paragraph>
        </View>
      ) : null}
      {hint ? (
        <View className="px-1">
          <Typography.Paragraph type="body-xs" className="text-text-secondary">
            {hint}
          </Typography.Paragraph>
        </View>
      ) : null}
    </View>
  );
}
