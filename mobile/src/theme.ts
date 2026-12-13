import { Sora_400Regular, Sora_500Medium, Sora_600SemiBold } from "@expo-google-fonts/sora";
import { useFonts } from "expo-font";

export const navy = "#0B1220";
export const pearl = "#F3F1EC";
export const mint = "#2EE6A6";
export const muted = "#8B95A7";
export const line = "#1E2A3D";
export const panel = "#121A2A";
export const ink = navy;
export const paper = pearl;
export const placeholder = "#6B7688";
export const warning = "#FF8B8B";

export const font = {
  display: "Sora_600SemiBold",
  displayItalic: "Sora_600SemiBold",
  body: "Sora_400Regular",
  medium: "Sora_500Medium",
  semibold: "Sora_600SemiBold",
} as const;

export const issuerFace: Record<string, string> = {
  Chase: "#1A4B8C",
  "American Express": "#2C2C2C",
  Citi: "#0A3D73",
  "Capital One": "#141414",
};

export function faceOf(issuer: string): string {
  return issuerFace[issuer] ?? "#1A2A44";
}

export function useLedgerFonts(): [boolean, Error | null] {
  return useFonts({
    Sora_400Regular,
    Sora_500Medium,
    Sora_600SemiBold,
  });
}
