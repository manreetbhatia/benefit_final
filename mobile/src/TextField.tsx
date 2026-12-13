import { useState } from "react";
import { Text, TextInput, type TextInputProps } from "react-native";

import { placeholder, styles } from "./styles";

type Props = TextInputProps & { label: string };

export function TextField({ label, style, onFocus, onBlur, ...props }: Props) {
  const [focused, setFocused] = useState(false);
  return (
    <>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={placeholder}
        {...props}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[styles.input, focused && styles.inputOn, style]}
      />
    </>
  );
}
