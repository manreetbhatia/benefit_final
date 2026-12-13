import { Pressable, Text, View } from "react-native";

import { styles } from "./styles";
import { faceOf } from "./theme";

type Props = {
  issuer: string;
  cardName: string;
  on: boolean;
  onPress: () => void;
};

export function CardCheck({ issuer, cardName, on, onPress }: Props) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      aria-checked={on}
      onPress={onPress}
      style={[styles.walletCard, styles.plastic, !on && styles.plasticOut, { backgroundColor: faceOf(issuer) }]}
    >
      <View>
        <Text style={styles.plasticIssuer}>{issuer}</Text>
        <Text style={styles.plasticName}>{cardName}</Text>
      </View>
      <View style={styles.chips}>
        <View style={styles.chip}>
          <Text style={styles.chipText}>{on ? "In play" : "Left out"}</Text>
        </View>
      </View>
    </Pressable>
  );
}
