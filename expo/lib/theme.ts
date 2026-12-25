import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#0a0b09",
    foreground: "#f4f6ee",
    card: "#161813",
    cardForeground: "#f4f6ee",
    primary: "#c8f73a",
    primaryForeground: "#0a0b09",
    secondary: "#22251d",
    secondaryForeground: "#f4f6ee",
    muted: "#22251d",
    mutedForeground: "#a3a898",
    destructive: "#ff6254",
    destructiveForeground: "#0a0b09",
    border: "#2c2f26",
    input: "#1d2019",
  },
  dark: {
    background: "#0a0b09",
    foreground: "#f4f6ee",
    card: "#161813",
    cardForeground: "#f4f6ee",
    primary: "#c8f73a",
    primaryForeground: "#0a0b09",
    secondary: "#22251d",
    secondaryForeground: "#f4f6ee",
    muted: "#22251d",
    mutedForeground: "#a3a898",
    destructive: "#ff6254",
    destructiveForeground: "#0a0b09",
    border: "#2c2f26",
    input: "#1d2019",
  },
} as const;

// GymG idea: a lifting scoreboard in a dark room; lime marks only what is live or done.
export const fonts = { display: "BigShouldersDisplay_800ExtraBold", displayBold: "BigShouldersDisplay_700Bold" } as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
