import { useEffect, useRef, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, type StyleProp, type ViewStyle } from "react-native";

type Props = {
  motionKey: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** One ease-out entrance. Skipped when the phone asks for less motion. */
export function Reveal({ motionKey, children, style }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;
  const shift = useRef(new Animated.Value(14)).current;

  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (!alive) {
          return;
        }
        if (reduced) {
          opacity.setValue(1);
          shift.setValue(0);
          return;
        }
        opacity.setValue(0);
        shift.setValue(14);
        Animated.parallel([
          Animated.timing(opacity, {
            toValue: 1,
            duration: 320,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(shift, {
            toValue: 0,
            duration: 320,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start();
      })
      .catch(() => {
        opacity.setValue(1);
        shift.setValue(0);
      });
    return () => {
      alive = false;
    };
  }, [motionKey, opacity, shift]);

  return <Animated.View style={[{ opacity, transform: [{ translateY: shift }] }, style]}>{children}</Animated.View>;
}
