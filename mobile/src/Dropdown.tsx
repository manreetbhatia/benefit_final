import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { styles } from "./styles";

export type Option = {
  value: string;
  label: string;
};

type Props = {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  placeholder?: string;
  hideLabel?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Dropdown({ label, value, options, onChange, placeholder = "Choose", hideLabel = false, style }: Props) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);

  function choose(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <View style={[styles.dropdownWrap, style]}>
      {hideLabel ? null : <Text style={styles.fieldLabel}>{label}</Text>}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        aria-expanded={open}
        onPress={() => setOpen(true)}
        style={[styles.dropdown, open && styles.inputOn]}
      >
        <Text style={current ? styles.dropdownValue : styles.dropdownHint} numberOfLines={1}>
          {current?.label ?? placeholder}
        </Text>
        <Text style={styles.chevron}>{open ? "▴" : "▾"}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable accessibilityLabel={`Close ${label}`} style={styles.dismiss} onPress={() => setOpen(false)} />
          <View style={styles.menu}>
            <Text style={styles.menuTitle}>{label}</Text>
            <ScrollView>
              {options.map((option) => {
                const on = option.value === value;
                return (
                  <Pressable
                    key={option.value || option.label}
                    accessibilityRole="button"
                    aria-selected={on}
                    onPress={() => choose(option.value)}
                    style={[styles.option, on && styles.optionOn]}
                  >
                    <Text style={[styles.optionLabel, on && styles.optionLabelOn]}>{option.label}</Text>
                    {on ? <Text style={styles.chevron}>✓</Text> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
